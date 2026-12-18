import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VfsFile } from '../utils/storage';
import {
  dataUrlToUint8Array,
  detectVfsFileKind,
  extractLegacyBinaryStrings,
  formatFileKindLabel,
  formatHexDump,
  isTextEditableKind,
  parseCsvRows,
  stripRtfToText,
} from '../utils/fileViewerHelpers';
import {
  listZipEntries,
  loadPdfJs,
  parseDocxBlocks,
  parsePptxSlides,
  parseXlsxSheets,
  type DocxBlock,
  type PptxSlideData,
  type SpreadsheetSheet,
  type ZipEntryInfo,
} from '../utils/documentParser';
import { detectCodeLanguage, tokenizeLine, type TokenKind } from '../utils/scholarCodeLogic';
import { isSafeHttpUrl } from '../utils/securityHelpers';
import { Button } from './ui/button';

interface UniversalFileViewerProps {
  file: VfsFile;
  onUpdateContent?: (fileId: string, nextContent: string) => void;
  onOpenInScholarCode?: (file: VfsFile) => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-100',
  keyword: 'text-sky-400 font-medium',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  comment: 'text-slate-500 italic',
  heading: 'text-violet-300 font-semibold',
  key: 'text-sky-300',
  type: 'text-cyan-300',
  operator: 'text-rose-300',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderSafeMarkdown(text: string): React.ReactNode[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      nodes.push(
        <pre
          key={`code-${i}`}
          className="my-2 overflow-x-auto rounded-lg border border-white/10 bg-slate-950/80 p-3 font-mono text-xs text-slate-100"
        >
          {codeLines.join('\n')}
        </pre>,
      );
      continue;
    }
    if (line.startsWith('### ')) {
      nodes.push(<h3 key={i} className="mt-4 mb-1 text-sm font-semibold text-white">{line.slice(4)}</h3>);
    } else if (line.startsWith('## ')) {
      nodes.push(<h2 key={i} className="mt-4 mb-1.5 text-base font-semibold text-white">{line.slice(3)}</h2>);
    } else if (line.startsWith('# ')) {
      nodes.push(<h1 key={i} className="mt-2 mb-2 text-lg font-bold text-white">{line.slice(2)}</h1>);
    } else if (line.startsWith('> ')) {
      nodes.push(
        <blockquote key={i} className="my-2 border-l border-sky-400/50 pl-3 text-sm text-slate-300 italic">
          {line.slice(2)}
        </blockquote>,
      );
    } else if (/^\s*[-*]\s+/.test(line)) {
      nodes.push(
        <li key={i} className="ml-5 list-disc text-sm leading-relaxed text-slate-200">
          {line.replace(/^\s*[-*]\s+/, '')}
        </li>,
      );
    } else if (/^\s*\d+\.\s+/.test(line)) {
      nodes.push(
        <li key={i} className="ml-5 list-decimal text-sm leading-relaxed text-slate-200">
          {line.replace(/^\s*\d+\.\s+/, '')}
        </li>,
      );
    } else if (line.trim() === '---' || line.trim() === '***') {
      nodes.push(<hr key={i} className="my-3 border-white/10" />);
    } else if (line.trim() === '') {
      nodes.push(<div key={i} className="h-2" />);
    } else {
      nodes.push(<p key={i} className="text-sm leading-relaxed text-slate-200">{line}</p>);
    }
    i += 1;
  }
  return nodes;
}

const PdfCanvasPane: React.FC<{ dataUrl?: string; name: string }> = ({ dataUrl, name }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [zoom, setZoom] = useState(1.1);
  const [mode, setMode] = useState<'pages' | 'text'>('pages');
  const [pageText, setPageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pdfDocRef = useRef<{
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (opts: {
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
        canvas: HTMLCanvasElement;
      }) => { promise: Promise<void>; cancel?: () => void };
      getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
    }>;
    destroy?: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPageNum(1);
    setPageCount(0);
    setPageText('');

    const load = async () => {
      if (!dataUrl) {
        setError('PDF binary payload is not available locally (re-upload to preview pages).');
        setLoading(false);
        return;
      }
      const bytes = dataUrlToUint8Array(dataUrl);
      if (!bytes || bytes.length === 0) {
        setError('Could not decode PDF data.');
        setLoading(false);
        return;
      }
      try {
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({ data: bytes.slice() });
        const doc = await task.promise;
        if (cancelled) {
          const destroyable = doc as unknown as { destroy?: () => Promise<void> };
          await destroyable.destroy?.();
          return;
        }
        pdfDocRef.current = doc as unknown as typeof pdfDocRef.current;
        setPageCount(doc.numPages);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to parse PDF document.');
          setLoading(false);
        }
      }
    };
    void load();

    return () => {
      cancelled = true;
      const prev = pdfDocRef.current;
      pdfDocRef.current = null;
      void prev?.destroy?.();
    };
  }, [dataUrl]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!doc || pageCount === 0) return;
    let cancelled = false;
    let activeTask: { cancel?: () => void } | null = null;

    const render = async () => {
      try {
        const page = await doc.getPage(Math.min(pageCount, Math.max(1, pageNum)));
        if (cancelled) return;
        const content = await page.getTextContent();
        if (!cancelled) {
          setPageText(
            content.items
              .map((it) => it.str || '')
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim(),
          );
        }
        if (mode !== 'pages') return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const viewport = page.getViewport({ scale: zoom * dpr });
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        canvas.style.width = `${Math.max(1, Math.round(viewport.width / dpr))}px`;
        canvas.style.height = `${Math.max(1, Math.round(viewport.height / dpr))}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        activeTask = page.render({ canvasContext: ctx, viewport, canvas });
        await (activeTask as { promise: Promise<void> }).promise;
      } catch (err) {
        if (!cancelled && !(err instanceof Error && err.name === 'RenderingCancelledException')) {
          setError(err instanceof Error ? err.message : 'Failed to render PDF page.');
        }
      }
    };
    void render();

    return () => {
      cancelled = true;
      try {
        activeTask?.cancel?.();
      } catch {
        // ignore cancel errors
      }
    };
  }, [pageCount, pageNum, zoom, mode]);

  if (loading) {
    return <div className="p-6 text-sm text-slate-400">Rendering PDF {name}...</div>;
  }
  if (error) {
    return (
      <div className="m-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200">
        {error}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/40 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[82px] text-center tabular-nums text-slate-200">
            Page {pageNum} / {pageCount}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            disabled={pageNum >= pageCount}
            onClick={() => setPageNum((p) => Math.min(pageCount, p + 1))}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          {mode === 'pages' && (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="w-11 text-center tabular-nums text-slate-300">{Math.round(zoom * 100)}%</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant={mode === 'pages' ? 'secondary' : 'ghost'}
            className="h-7 px-2 text-xs"
            onClick={() => setMode('pages')}
          >
            Pages
          </Button>
          <Button
            size="sm"
            variant={mode === 'text' ? 'secondary' : 'ghost'}
            className="h-7 px-2 text-xs"
            onClick={() => setMode('text')}
          >
            Text
          </Button>
        </div>
      </div>

      {mode === 'pages' ? (
        <div className="flex-1 overflow-auto bg-slate-950/70 p-4">
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="max-w-none rounded shadow-xl ring-1 ring-white/10"
              aria-label={`${name} page ${pageNum}`}
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-5 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">
          {pageText || 'No selectable text detected on this page (it may be a scanned image).'}
        </div>
      )}
    </div>
  );
};

export const UniversalFileViewer: React.FC<UniversalFileViewerProps> = ({
  file,
  onUpdateContent,
  onOpenInScholarCode,
  expanded = false,
  onToggleExpand,
}) => {
  const kind = useMemo(() => detectVfsFileKind(file.name, file.mimeType, file.ext), [file.name, file.mimeType, file.ext]);
  const editable = isTextEditableKind(kind);

  const [viewMode, setViewMode] = useState<'preview' | 'edit' | 'source' | 'hex'>('preview');
  const [imgZoom, setImgZoom] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [docxBlocks, setDocxBlocks] = useState<DocxBlock[]>([]);
  const [pptxSlides, setPptxSlides] = useState<PptxSlideData[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [zipEntries, setZipEntries] = useState<ZipEntryInfo[]>([]);
  const [legacyText, setLegacyText] = useState('');
  const [hexDump, setHexDump] = useState('');

  useEffect(() => {
    setViewMode('preview');
    setImgZoom(1);
    setError(null);
    setActiveSlideIdx(0);
    setActiveSheetIdx(0);
    setDocxBlocks([]);
    setPptxSlides([]);
    setSheets([]);
    setZipEntries([]);
    setLegacyText('');
    setHexDump('');

    if (kind === 'docx' || kind === 'pptx' || kind === 'xlsx' || kind === 'zip' || kind === 'doc' || kind === 'ppt' || kind === 'bin') {
      const bytes = file.dataUrl ? dataUrlToUint8Array(file.dataUrl) : null;
      if (!bytes) {
        setError('Binary file data is unavailable in this copy. Re-upload the file to inspect it.');
        return;
      }
      setHexDump(formatHexDump(bytes, 1536));
      if (kind === 'bin') return;
      if (kind === 'doc' || kind === 'ppt') {
        setLegacyText(extractLegacyBinaryStrings(bytes, 16_000));
        return;
      }

      let cancelled = false;
      setLoading(true);
      const buffer: ArrayBuffer = new Uint8Array(bytes).buffer;
      const run = async () => {
        try {
          if (kind === 'docx') {
            const blocks = await parseDocxBlocks(buffer);
            if (!cancelled) setDocxBlocks(blocks);
          } else if (kind === 'pptx') {
            const slides = await parsePptxSlides(buffer);
            if (!cancelled) setPptxSlides(slides);
          } else if (kind === 'xlsx') {
            const parsedSheets = await parseXlsxSheets(buffer);
            if (!cancelled) setSheets(parsedSheets);
          } else if (kind === 'zip') {
            const entries = await listZipEntries(buffer);
            if (!cancelled) setZipEntries(entries);
          }
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : `Failed to read ${formatFileKindLabel(kind)}.`);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      };
      void run();
      return () => {
        cancelled = true;
      };
    }
  }, [file.id, file.dataUrl, kind]);

  const textBody = useMemo(() => {
    if (file.content) return file.content;
    if (file.dataUrl && file.dataUrl.startsWith('data:')) {
      const bytes = dataUrlToUint8Array(file.dataUrl);
      if (bytes) {
        try {
          return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        } catch {
          return '';
        }
      }
    }
    return '';
  }, [file.content, file.dataUrl]);

  const svgSrc = useMemo(() => {
    if (kind !== 'svg') return '';
    if (file.dataUrl && file.dataUrl.startsWith('data:image/svg+xml')) return file.dataUrl;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(textBody)}`;
  }, [kind, file.dataUrl, textBody]);

  const csvRows = useMemo(() => {
    if (kind !== 'csv') return [];
    const delim = file.name.toLowerCase().endsWith('.tsv') ? '\t' : undefined;
    return parseCsvRows(textBody, delim, 300, 40);
  }, [kind, textBody, file.name]);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.download = file.name;
    if (file.dataUrl) {
      a.href = file.dataUrl;
      a.click();
      return;
    }
    const blob = new Blob([textBody], { type: file.mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const canOpenInCode = onOpenInScholarCode && (kind === 'ss' || kind === 'code' || kind === 'json' || kind === 'md' || kind === 'html' || kind === 'txt');
  const activeSlide = pptxSlides[activeSlideIdx];
  const activeSheet = sheets[activeSheetIdx];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-900/55">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/50 px-3.5 py-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-white" title={file.name}>
            {file.name}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {formatFileKindLabel(kind)} · {formatBytes(file.sizeBytes)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {canOpenInCode && (
            <Button
              size="sm"
              variant="secondary"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => onOpenInScholarCode(file)}
            >
              {kind === 'ss' ? <Play className="h-3 w-3" /> : <Code2 className="h-3 w-3" />}
              {kind === 'ss' ? 'Run in Code' : 'Open in Code'}
            </Button>
          )}
          {(kind === 'md' || kind === 'html' || kind === 'csv' || kind === 'ss' || kind === 'code' || kind === 'json' || kind === 'txt') && editable && (
            <Button
              size="sm"
              variant={viewMode === 'edit' ? 'default' : 'ghost'}
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setViewMode((m) => (m === 'edit' ? 'preview' : 'edit'))}
            >
              {viewMode === 'edit' ? <Eye className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
              {viewMode === 'edit' ? 'Preview' : 'Edit'}
            </Button>
          )}
          {kind === 'svg' && (
            <Button
              size="sm"
              variant={viewMode === 'source' ? 'default' : 'ghost'}
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setViewMode((m) => (m === 'source' ? 'preview' : 'source'))}
            >
              <Code2 className="h-3 w-3" />
              {viewMode === 'source' ? 'Render' : 'Source'}
            </Button>
          )}
          {(kind === 'doc' || kind === 'ppt') && (
            <Button
              size="sm"
              variant={viewMode === 'hex' ? 'default' : 'ghost'}
              className="h-7 px-2 text-xs"
              onClick={() => setViewMode((m) => (m === 'hex' ? 'preview' : 'hex'))}
            >
              {viewMode === 'hex' ? 'Text' : 'Hex'}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={handleDownload}>
            <Download className="h-3 w-3" />
            Download
          </Button>
          {onToggleExpand && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              onClick={onToggleExpand}
              aria-label={expanded ? 'Collapse preview' : 'Expand preview'}
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-auto">
        {viewMode === 'edit' && editable ? (
          <textarea
            value={textBody}
            onChange={(e) => onUpdateContent?.(file.id, e.target.value)}
            spellCheck={false}
            aria-label={`Edit ${file.name}`}
            className="h-full min-h-[320px] w-full resize-none bg-slate-950/75 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none"
          />
        ) : kind === 'pdf' ? (
          <PdfCanvasPane dataUrl={file.dataUrl} name={file.name} />
        ) : loading ? (
          <div className="p-6 text-sm text-slate-400">Opening {formatFileKindLabel(kind)}...</div>
        ) : error ? (
          <div className="m-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            <p>{error}</p>
            {hexDump && (
              <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950/80 p-3 font-mono text-[11px] text-slate-300">
                {hexDump}
              </pre>
            )}
          </div>
        ) : kind === 'docx' ? (
          <div className="mx-auto max-w-2xl bg-slate-950/40 p-6 sm:p-8">
            {docxBlocks.length === 0 ? (
              <p className="text-sm text-slate-400">No readable text blocks found in this Word document.</p>
            ) : (
              <article className="space-y-2.5">
                {docxBlocks.map((b, idx) => {
                  if (b.kind === 'h1') return <h1 key={idx} className="text-xl font-bold text-white mt-3">{b.text}</h1>;
                  if (b.kind === 'h2') return <h2 key={idx} className="text-lg font-semibold text-white mt-3">{b.text}</h2>;
                  if (b.kind === 'h3') return <h3 key={idx} className="text-base font-semibold text-slate-100 mt-2">{b.text}</h3>;
                  if (b.kind === 'li') return <li key={idx} className="ml-5 list-disc text-sm leading-relaxed text-slate-200">{b.text}</li>;
                  if (b.kind === 'table') {
                    return (
                      <div key={idx} className="my-3 overflow-x-auto rounded-lg border border-white/10">
                        <table className="w-full border-collapse text-left text-xs text-slate-200">
                          <tbody>
                            {b.rows.map((row, ri) => (
                              <tr key={ri} className={ri === 0 ? 'bg-white/10 font-medium text-white' : 'border-t border-white/10'}>
                                {row.map((cell, ci) => (
                                  <td key={ci} className="px-2.5 py-1.5 border-r border-white/10 last:border-r-0">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }
                  return <p key={idx} className="text-sm leading-relaxed text-slate-200">{b.text}</p>;
                })}
              </article>
            )}
          </div>
        ) : kind === 'pptx' ? (
          <div className="flex h-full flex-col">
            {pptxSlides.length === 0 ? (
              <p className="p-6 text-sm text-slate-400">No slides found in this PowerPoint deck.</p>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/40 px-3 py-1.5 text-xs">
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      disabled={activeSlideIdx <= 0}
                      onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="min-w-[82px] text-center tabular-nums text-slate-200">
                      Slide {activeSlideIdx + 1} / {pptxSlides.length}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      disabled={activeSlideIdx >= pptxSlides.length - 1}
                      onClick={() => setActiveSlideIdx((i) => Math.min(pptxSlides.length - 1, i + 1))}
                      aria-label="Next slide"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                  {activeSlide && activeSlide.imageCount > 0 && (
                    <span className="text-[11px] text-slate-400">
                      {activeSlide.imageCount} embedded graphic{activeSlide.imageCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                <div className="flex-1 overflow-auto p-4 sm:p-6">
                  {activeSlide && (
                    <div className="mx-auto flex aspect-[16/9] max-w-2xl flex-col justify-between rounded-xl border border-white/15 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 p-6 sm:p-8 shadow-2xl">
                      <div>
                        <div className="mb-3 text-[11px] uppercase tracking-wider text-sky-400 tabular-nums">
                          Slide {activeSlide.index}
                        </div>
                        <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white">
                          {activeSlide.title}
                        </h2>
                        {activeSlide.paragraphs.length > 0 && (
                          <ul className="mt-4 space-y-2 text-sm sm:text-base text-slate-200">
                            {activeSlide.paragraphs.map((p, pi) => (
                              <li key={pi} className="leading-relaxed">
                                {p}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-400">
                        <span className="truncate">{file.name}</span>
                        <span className="tabular-nums">{activeSlide.index} / {pptxSlides.length}</span>
                      </div>
                    </div>
                  )}

                  {activeSlide?.notes && (
                    <div className="mx-auto mt-4 max-w-2xl rounded-lg border border-white/10 bg-slate-950/60 p-3 text-xs text-slate-300">
                      <div className="mb-1 font-medium text-slate-200">Speaker notes</div>
                      <p className="leading-relaxed whitespace-pre-wrap">{activeSlide.notes}</p>
                    </div>
                  )}

                  {pptxSlides.length > 1 && (
                    <div className="mx-auto mt-4 flex max-w-2xl gap-2 overflow-x-auto pb-1">
                      {pptxSlides.map((s, idx) => (
                        <button
                          key={s.index}
                          type="button"
                          onClick={() => setActiveSlideIdx(idx)}
                          className={`w-28 shrink-0 rounded-lg border p-2 text-left transition ${
                            idx === activeSlideIdx
                              ? 'border-sky-400 bg-sky-500/15 text-white'
                              : 'border-white/10 bg-slate-950/40 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <div className="text-[10px] text-slate-400 tabular-nums">#{s.index}</div>
                          <div className="mt-0.5 truncate text-[11px] font-medium">{s.title}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : kind === 'xlsx' ? (
          <div className="flex h-full flex-col">
            {sheets.length > 1 && (
              <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-slate-950/40 px-2 py-1.5">
                {sheets.map((s, idx) => (
                  <button
                    key={`${s.name}-${idx}`}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs ${
                      idx === activeSheetIdx ? 'bg-sky-500/20 text-sky-200 font-medium' : 'text-slate-400 hover:bg-white/5'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <div className="flex-1 overflow-auto p-3">
              {!activeSheet || activeSheet.rows.length === 0 ? (
                <p className="p-3 text-sm text-slate-400">This spreadsheet sheet is empty.</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs text-slate-200">
                  <tbody>
                    {activeSheet.rows.map((row, ri) => (
                      <tr key={ri} className={ri === 0 ? 'bg-white/10 font-medium text-white' : 'border-t border-white/10 hover:bg-white/5'}>
                        <td className="w-8 select-none border-r border-white/10 px-2 py-1 text-right font-mono text-[10px] text-slate-500 tabular-nums">
                          {ri + 1}
                        </td>
                        {row.map((cell, ci) => (
                          <td key={ci} className="max-w-[260px] truncate border-r border-white/10 px-2.5 py-1 last:border-r-0">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : kind === 'csv' ? (
          <div className="p-3 overflow-auto">
            {csvRows.length === 0 ? (
              <p className="p-3 text-sm text-slate-400">Empty CSV file.</p>
            ) : (
              <table className="w-full border-collapse text-left text-xs text-slate-200">
                <tbody>
                  {csvRows.map((row, ri) => (
                    <tr key={ri} className={ri === 0 ? 'bg-white/10 font-medium text-white' : 'border-t border-white/10 hover:bg-white/5'}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="border-r border-white/10 px-2.5 py-1.5 last:border-r-0">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : kind === 'image' ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-end gap-1 border-b border-white/10 bg-slate-950/40 px-3 py-1 text-xs">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setImgZoom((z) => Math.max(0.25, z - 0.25))}>
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="w-11 text-center tabular-nums text-slate-300">{Math.round(imgZoom * 100)}%</span>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setImgZoom((z) => Math.min(3, z + 0.25))}>
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-950/75 p-4">
              {file.dataUrl ? (
                <img
                  src={file.dataUrl}
                  alt={file.name}
                  style={{ transform: `scale(${imgZoom})`, transformOrigin: 'center center' }}
                  className="max-h-full max-w-full rounded object-contain shadow-lg"
                />
              ) : (
                <p className="text-sm text-slate-400">Image data unavailable.</p>
              )}
            </div>
          </div>
        ) : kind === 'svg' ? (
          viewMode === 'source' ? (
            <pre className="p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">{textBody}</pre>
          ) : (
            <div className="flex h-full items-center justify-center bg-slate-950/75 p-6">
              <img src={svgSrc} alt={file.name} className="max-h-full max-w-full object-contain" />
            </div>
          )
        ) : kind === 'audio' ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
            <FileText className="h-10 w-10 text-sky-400" />
            <div className="text-sm font-medium text-white">{file.name}</div>
            {file.dataUrl ? (
              <audio controls src={file.dataUrl} className="w-full max-w-md" />
            ) : (
              <p className="text-xs text-slate-400">Audio payload unavailable.</p>
            )}
          </div>
        ) : kind === 'video' ? (
          <div className="flex h-full items-center justify-center bg-black p-3">
            {file.dataUrl ? (
              <video controls playsInline src={file.dataUrl} className="max-h-full max-w-full rounded" />
            ) : (
              <p className="text-xs text-slate-400">Video payload unavailable.</p>
            )}
          </div>
        ) : kind === 'zip' ? (
          <div className="p-3">
            <div className="mb-2 text-xs text-slate-400">{zipEntries.length} items inside archive</div>
            <table className="w-full border-collapse text-left text-xs text-slate-200">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-slate-400">
                  <th className="py-1.5 pr-3 font-medium">Entry</th>
                  <th className="py-1.5 text-right font-medium">Size</th>
                </tr>
              </thead>
              <tbody>
                {zipEntries.map((entry) => (
                  <tr key={entry.name} className="border-b border-white/5 hover:bg-white/5">
                    <td className="flex items-center gap-2 py-1.5 pr-3 font-mono text-[11px]">
                      {entry.dir ? <Folder className="h-3.5 w-3.5 text-amber-400" /> : <FileText className="h-3.5 w-3.5 text-slate-400" />}
                      <span className="truncate">{entry.name}</span>
                    </td>
                    <td className="py-1.5 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                      {entry.dir ? '—' : formatBytes(entry.size)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : kind === 'html' ? (
          <iframe
            title={`Sandboxed preview of ${file.name}`}
            sandbox=""
            srcDoc={textBody}
            className="h-full min-h-[360px] w-full bg-white"
          />
        ) : kind === 'md' ? (
          <div className="mx-auto max-w-2xl p-6">{renderSafeMarkdown(textBody)}</div>
        ) : kind === 'rtf' ? (
          <div className="mx-auto max-w-2xl p-6 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">
            {stripRtfToText(textBody) || 'No plain text extracted from RTF.'}
          </div>
        ) : kind === 'url' ? (
          <div className="p-6 space-y-3">
            <div className="text-xs text-slate-400">Saved web shortcut</div>
            <div className="rounded-lg border border-white/10 bg-slate-950/60 p-3 font-mono text-xs text-sky-300 break-all">
              {textBody.trim()}
            </div>
            {isSafeHttpUrl(textBody.trim()) && (
              <a
                href={textBody.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-400"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open external link
              </a>
            )}
          </div>
        ) : kind === 'ss' || kind === 'code' || kind === 'json' ? (
          <div className="bg-slate-950/75 p-4 font-mono text-xs leading-relaxed overflow-auto">
            {textBody.split('\n').slice(0, 1000).map((line, idx) => {
              const lang = kind === 'ss' ? 'scholarscript' : kind === 'json' ? 'json' : detectCodeLanguage(file.name);
              const tokens = tokenizeLine(line, lang);
              return (
                <div key={idx} className="flex">
                  <span className="mr-4 w-8 shrink-0 select-none text-right text-slate-600 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="whitespace-pre">
                    {tokens.length === 0 ? ' ' : tokens.map((t, ti) => (
                      <span key={ti} className={TOKEN_CLASSES[t.kind]}>
                        {t.text}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        ) : kind === 'doc' || kind === 'ppt' ? (
          viewMode === 'hex' ? (
            <pre className="p-4 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre overflow-auto">{hexDump}</pre>
          ) : (
            <div className="p-5 space-y-3">
              <div className="text-xs text-amber-300/90">
                Legacy binary {kind.toUpperCase()} preview — showing extracted readable strings. Save as .{kind}x for rich formatting, or click Download.
              </div>
              <pre className="rounded-lg border border-white/10 bg-slate-950/60 p-4 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                {legacyText || 'No readable text strings detected. Switch to Hex to inspect bytes.'}
              </pre>
            </div>
          )
        ) : kind === 'txt' ? (
          <pre className="p-5 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
            {textBody || '(Empty file)'}
          </pre>
        ) : (
          <div className="p-5 space-y-3">
            <div className="text-xs text-slate-400">
              Binary file inspector — showing first {Math.min(file.sizeBytes, 1536)} bytes in hex/ASCII.
            </div>
            <pre className="rounded-lg border border-white/10 bg-slate-950/75 p-4 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre overflow-auto">
              {hexDump || 'No binary bytes available.'}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
