import JSZip from 'jszip';
import mammoth from 'mammoth';
import readXlsxFile from 'read-excel-file/browser';
import type { GlobalWorkerOptions as PdfWorkerOptionsType } from 'pdfjs-dist';

export type ParsedDocKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'image' | 'text';

export interface ParsedImageAsset {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  base64: string;
  thumbnailDataUrl: string;
  pageNumber?: number;
}

export interface ParsedPdfPage {
  pageNumber: number;
  text: string;
  isScanned: boolean;
  imageDataUrl?: string;
}

export interface ParsedDocumentResult {
  fileName: string;
  kind: ParsedDocKind;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  pageCount: number;
  scannedPageCount: number;
  pages: ParsedPdfPage[];
  images: ParsedImageAsset[];
  rawPdfBase64?: string;
  warnings: string[];
}

export interface ParseDocumentOptions {
  renderAllPdfPages?: boolean;
  maxPdfTextPages?: number;
  maxRenderedPages?: number;
  maxImageEdge?: number;
}

let pdfWorkerConfigured = false;

export async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfWorkerConfigured) {
    const gwo = pdfjs.GlobalWorkerOptions as typeof PdfWorkerOptionsType;
    gwo.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    pdfWorkerConfigured = true;
  }
  return pdfjs;
}

function splitBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : '';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function renderCanvasToAsset(
  sourceCanvas: HTMLCanvasElement,
  name: string,
  maxEdge: number,
  preferredMime: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg',
  pageNumber?: number,
): ParsedImageAsset {
  const sw = sourceCanvas.width || 1;
  const sh = sourceCanvas.height || 1;
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  let targetCanvas = sourceCanvas;
  if (scale < 0.99) {
    targetCanvas = document.createElement('canvas');
    targetCanvas.width = dw;
    targetCanvas.height = dh;
    const ctx = targetCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dw, dh);
      ctx.drawImage(sourceCanvas, 0, 0, dw, dh);
    }
  }

  const outMime: 'image/jpeg' | 'image/png' | 'image/webp' =
    preferredMime === 'image/png' && dw * dh <= 600_000 ? 'image/png' : 'image/jpeg';
  const dataUrl = targetCanvas.toDataURL(outMime, 0.82);

  // Compact thumbnail for UI previews & optional lightweight metadata
  const thumbScale = Math.min(1, 140 / Math.max(dw, dh));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(dw * thumbScale));
  thumbCanvas.height = Math.max(1, Math.round(dh * thumbScale));
  const tCtx = thumbCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = '#ffffff';
    tCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    tCtx.drawImage(targetCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.6);

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    mimeType: outMime,
    dataUrl,
    base64: splitBase64(dataUrl),
    thumbnailDataUrl,
    pageNumber,
  };
}

export function resizeImageFile(
  file: File,
  maxEdge = 1280,
): Promise<ParsedImageAsset> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 1;
        canvas.height = img.naturalHeight || img.height || 1;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const pref =
          file.type === 'image/png'
            ? 'image/png'
            : file.type === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg';
        resolve(renderCanvasToAsset(canvas, file.name, maxEdge, pref));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to process image.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function detectKind(file: File): { kind: ParsedDocKind; mimeType: string } {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    return { kind: 'pdf', mimeType: 'application/pdf' };
  }
  if (lower.endsWith('.docx')) {
    return {
      kind: 'docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }
  if (lower.endsWith('.xlsx')) {
    return {
      kind: 'xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }
  if (lower.endsWith('.pptx')) {
    return {
      kind: 'pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
  }
  if (
    file.type.startsWith('image/') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  ) {
    return {
      kind: 'image',
      mimeType: file.type || (lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg'),
    };
  }
  return { kind: 'text', mimeType: file.type || 'text/plain' };
}

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
}

async function parsePptx(buffer: ArrayBuffer): Promise<{ text: string; slideCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  const parser = new DOMParser();
  const blocks: string[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const xml = await zip.files[slideEntries[i]].async('string');
    const doc = parser.parseFromString(xml, 'application/xml');
    const textNodes = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => el.localName === 't' && el.textContent && el.textContent.trim().length > 0,
    );
    const slideText = textNodes.map((n) => n.textContent!.trim()).join(' ').trim();
    if (slideText) {
      blocks.push(`## Slide ${i + 1}\n${slideText}`);
    }
  }

  return { text: blocks.join('\n\n'), slideCount: slideEntries.length };
}

export async function parseStudyDocument(
  file: File,
  opts: ParseDocumentOptions = {},
): Promise<ParsedDocumentResult> {
  const { kind, mimeType } = detectKind(file);
  const warnings: string[] = [];
  const maxPdfTextPages = opts.maxPdfTextPages ?? 20;
  const maxRenderedPages = opts.maxRenderedPages ?? 6;
  const maxImageEdge = opts.maxImageEdge ?? 1152;

  if (kind === 'image') {
    const asset = await resizeImageFile(file, maxImageEdge);
    return {
      fileName: file.name,
      kind,
      mimeType: asset.mimeType,
      sizeBytes: file.size,
      extractedText: '',
      pageCount: 1,
      scannedPageCount: 1,
      pages: [{ pageNumber: 1, text: '', isScanned: true, imageDataUrl: asset.dataUrl }],
      images: [asset],
      warnings,
    };
  }

  if (kind === 'text') {
    const text = (await file.text()).slice(0, 60_000);
    return {
      fileName: file.name,
      kind,
      mimeType,
      sizeBytes: file.size,
      extractedText: text,
      pageCount: 1,
      scannedPageCount: 0,
      pages: [{ pageNumber: 1, text, isScanned: false }],
      images: [],
      warnings,
    };
  }

  const buffer = await file.arrayBuffer();

  if (kind === 'docx') {
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const text = (result.value || '').trim().slice(0, 60_000);
    return {
      fileName: file.name,
      kind,
      mimeType,
      sizeBytes: file.size,
      extractedText: text,
      pageCount: 1,
      scannedPageCount: 0,
      pages: [{ pageNumber: 1, text, isScanned: false }],
      images: [],
      warnings: text ? warnings : ['No selectable text found inside this .docx file.'],
    };
  }

  if (kind === 'xlsx') {
    const sheets = await readXlsxFile(file);
    const sections: string[] = [];
    for (const s of sheets.slice(0, 10)) {
      const rows = (s.data || []).slice(0, 120);
      if (rows.length === 0) continue;
      const lines = rows.map((row) => `| ${row.map(formatCell).join(' | ')} |`);
      if (lines.length >= 1) {
        const colCount = Math.max(1, rows[0].length);
        const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
        lines.splice(1, 0, sep);
      }
      sections.push(`## Sheet: ${s.sheet}\n${lines.join('\n')}`);
    }
    const text = sections.join('\n\n').slice(0, 60_000);
    return {
      fileName: file.name,
      kind,
      mimeType,
      sizeBytes: file.size,
      extractedText: text,
      pageCount: sheets.length || 1,
      scannedPageCount: 0,
      pages: [{ pageNumber: 1, text, isScanned: false }],
      images: [],
      warnings,
    };
  }

  if (kind === 'pptx') {
    const { text, slideCount } = await parsePptx(buffer);
    return {
      fileName: file.name,
      kind,
      mimeType,
      sizeBytes: file.size,
      extractedText: text.slice(0, 60_000),
      pageCount: slideCount || 1,
      scannedPageCount: 0,
      pages: [{ pageNumber: 1, text: text.slice(0, 60_000), isScanned: false }],
      images: [],
      warnings: text ? warnings : ['Slides contained no selectable text (they may be embedded images).'],
    };
  }

  // PDF: extract text page-by-page first; automatically render scanned pages (< 40 chars) or when renderAllPdfPages is set
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const scanLimit = Math.min(totalPages, maxPdfTextPages);

  if (totalPages > maxPdfTextPages) {
    warnings.push(`Showing first ${maxPdfTextPages} of ${totalPages} pages to keep browser memory fast.`);
  }

  const pages: ParsedPdfPage[] = [];
  const images: ParsedImageAsset[] = [];
  const textParts: string[] = [];
  let scannedPageCount = 0;

  for (let p = 1; p <= scanLimit; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const pageText = (content.items as Array<{ str?: string }>)
      .map((item) => item.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const isScanned = pageText.length < 40;
    if (isScanned) scannedPageCount += 1;

    let imageDataUrl: string | undefined;
    const shouldRender = (isScanned || opts.renderAllPdfPages) && images.length < maxRenderedPages;
    if (shouldRender) {
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const targetScale = Math.min(1.4, maxImageEdge / Math.max(baseViewport.width, baseViewport.height, 1));
        const viewport = page.getViewport({ scale: Math.max(0.6, targetScale) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const asset = renderCanvasToAsset(
            canvas,
            `${file.name} (p.${p})`,
            maxImageEdge,
            'image/jpeg',
            p,
          );
          images.push(asset);
          imageDataUrl = asset.dataUrl;
        }
      } catch {
        warnings.push(`Could not render page ${p} to an image.`);
      }
    }

    pages.push({ pageNumber: p, text: pageText, isScanned, imageDataUrl });
    if (pageText) {
      textParts.push(`--- Page ${p} ---\n${pageText}`);
    } else {
      textParts.push(`--- Page ${p} (scanned / image page) ---`);
    }
  }

  if ((scannedPageCount > maxRenderedPages || (opts.renderAllPdfPages && scanLimit > maxRenderedPages))) {
    warnings.push(`Rendered first ${maxRenderedPages} visual page previews for vision/OCR analysis.`);
  }

  // Keep raw PDF base64 only when small enough (<= 5 MB) for native Gemini/Claude document blocks if desired
  const rawPdfBase64 = buffer.byteLength <= 5 * 1024 * 1024 ? arrayBufferToBase64(buffer) : undefined;

  try {
    await loadingTask.destroy();
  } catch {
    // ignore cleanup error
  }

  return {
    fileName: file.name,
    kind: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: file.size,
    extractedText: textParts.join('\n\n').slice(0, 60_000),
    pageCount: totalPages,
    scannedPageCount,
    pages,
    images,
    rawPdfBase64,
    warnings,
  };
}

export interface PptxSlideData {
  index: number;
  title: string;
  paragraphs: string[];
  notes: string;
  imageCount: number;
}

export async function parsePptxSlides(buffer: ArrayBuffer): Promise<PptxSlideData[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  const parser = new DOMParser();
  const slides: PptxSlideData[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const entryName = slideEntries[i];
    const slideNum = Number(entryName.match(/slide(\d+)\.xml/i)?.[1] ?? i + 1);
    const xml = await zip.files[entryName].async('string');
    const doc = parser.parseFromString(xml, 'application/xml');

    const pNodes = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'p');
    const lines: string[] = [];
    for (const p of pNodes) {
      const runs = Array.from(p.getElementsByTagName('*'))
        .filter((el) => el.localName === 't' && el.textContent)
        .map((el) => el.textContent || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (runs) lines.push(runs);
    }

    const blipCount = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'blip').length;

    let notes = '';
    const notesKey = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    if (zip.files[notesKey]) {
      try {
        const nXml = await zip.files[notesKey].async('string');
        const nDoc = parser.parseFromString(nXml, 'application/xml');
        const nRuns = Array.from(nDoc.getElementsByTagName('*'))
          .filter((el) => el.localName === 't' && el.textContent && el.textContent.trim().length > 0)
          .map((el) => el.textContent!.trim());
        notes = nRuns.join(' ').trim();
      } catch {
        notes = '';
      }
    }

    const title = lines[0] || `Slide ${i + 1}`;
    const paragraphs = lines.length > 1 ? lines.slice(1) : [];
    slides.push({ index: i + 1, title, paragraphs, notes, imageCount: blipCount });
  }

  return slides;
}

export type DocxBlock =
  | { kind: 'h1' | 'h2' | 'h3' | 'p' | 'li'; text: string }
  | { kind: 'table'; rows: string[][] };

export async function parseDocxBlocks(buffer: ArrayBuffer): Promise<DocxBlock[]> {
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
  const html = result.value || '';
  if (!html.trim()) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks: DocxBlock[] = [];

  const walk = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'li') {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ kind: tag, text });
      return;
    }
    if (tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ kind: 'h3', text });
      return;
    }
    if (tag === 'table') {
      const rows: string[][] = [];
      node.querySelectorAll('tr').forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
          (c.textContent || '').replace(/\s+/g, ' ').trim(),
        );
        if (cells.length > 0) rows.push(cells);
      });
      if (rows.length > 0) blocks.push({ kind: 'table', rows });
      return;
    }
    Array.from(node.children).forEach(walk);
  };

  Array.from(doc.body.children).forEach(walk);
  return blocks;
}

export interface SpreadsheetSheet {
  name: string;
  rows: string[][];
}

export async function parseXlsxSheets(buffer: ArrayBuffer): Promise<SpreadsheetSheet[]> {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const sheets = await readXlsxFile(blob);
  return sheets.slice(0, 12).map((s) => ({
    name: s.sheet || 'Sheet',
    rows: (s.data || []).slice(0, 250).map((row) =>
      row.slice(0, 40).map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (cell instanceof Date) return cell.toISOString().slice(0, 10);
        return String(cell).trim();
      }),
    ),
  }));
}

export interface ZipEntryInfo {
  name: string;
  dir: boolean;
  size: number;
  compressedSize: number;
}

export async function listZipEntries(buffer: ArrayBuffer): Promise<ZipEntryInfo[]> {
  const zip = await JSZip.loadAsync(buffer);
  return Object.values(zip.files)
    .slice(0, 300)
    .map((entry) => {
      const meta = entry as unknown as {
        _data?: { uncompressedSize?: number; compressedSize?: number };
      };
      return {
        name: entry.name,
        dir: entry.dir,
        size: meta._data?.uncompressedSize ?? 0,
        compressedSize: meta._data?.compressedSize ?? 0,
      };
    })
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}
