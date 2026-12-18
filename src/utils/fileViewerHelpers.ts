export type VfsFileKind =
  | 'pdf'
  | 'docx'
  | 'doc'
  | 'pptx'
  | 'ppt'
  | 'xlsx'
  | 'csv'
  | 'image'
  | 'svg'
  | 'video'
  | 'audio'
  | 'zip'
  | 'md'
  | 'html'
  | 'json'
  | 'code'
  | 'ss'
  | 'rtf'
  | 'url'
  | 'txt'
  | 'bin';

const CODE_EXTENSIONS = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'py', 'pseudo', 'psc', 'css', 'scss',
  'less', 'xml', 'yaml', 'yml', 'toml', 'ini', 'sql', 'sh', 'bash', 'c', 'h',
  'cpp', 'hpp', 'java', 'kt', 'rs', 'go', 'rb', 'php', 'swift', 'env', 'gitignore',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'ico', 'avif']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogg', 'mov', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'oga', 'opus']);
const ARCHIVE_EXTENSIONS = new Set(['zip', 'jar', 'epub', 'odt', 'ods', 'odp', 'cbz']);
const TEXT_EXTENSIONS = new Set(['txt', 'log', 'tex', 'cfg', 'conf', 'srt', 'vtt']);

export function getExtension(filename: string): string {
  const clean = filename.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1) : '';
}

export function detectVfsFileKind(filename: string, mimeType = '', savedExt = ''): VfsFileKind {
  const ext = getExtension(filename) || savedExt.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === 'docx' || mime.includes('wordprocessingml')) return 'docx';
  if (ext === 'doc' || mime === 'application/msword') return 'doc';
  if (ext === 'pptx' || mime.includes('presentationml')) return 'pptx';
  if (ext === 'ppt' || mime === 'application/vnd.ms-powerpoint') return 'ppt';
  if (ext === 'xlsx' || ext === 'xls' || mime.includes('spreadsheetml') || mime.includes('ms-excel')) return 'xlsx';
  if (ext === 'csv' || ext === 'tsv' || mime === 'text/csv') return 'csv';
  if (ext === 'svg' || mime === 'image/svg+xml') return 'svg';
  if (ext === 'image' || IMAGE_EXTENSIONS.has(ext) || mime.startsWith('image/')) return 'image';
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) return 'video';
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith('audio/')) return 'audio';
  if (ARCHIVE_EXTENSIONS.has(ext) || mime === 'application/zip' || mime === 'application/x-zip-compressed') return 'zip';
  if (ext === 'ss') return 'ss';
  if (ext === 'md' || ext === 'markdown' || mime === 'text/markdown') return 'md';
  if (ext === 'html' || ext === 'htm' || mime === 'text/html') return 'html';
  if (ext === 'json' || mime === 'application/json') return 'json';
  if (ext === 'rtf' || mime === 'application/rtf') return 'rtf';
  if (ext === 'url') return 'url';
  if (CODE_EXTENSIONS.has(ext)) return 'code';
  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) return 'txt';
  return 'bin';
}

export function isTextEditableKind(kind: VfsFileKind): boolean {
  return kind === 'md' || kind === 'txt' || kind === 'json' || kind === 'code' || kind === 'ss' || kind === 'html' || kind === 'csv' || kind === 'url' || kind === 'svg' || kind === 'rtf';
}

export function formatFileKindLabel(kind: VfsFileKind): string {
  switch (kind) {
    case 'pdf': return 'PDF Document';
    case 'docx': return 'Word Document (.docx)';
    case 'doc': return 'Legacy Word (.doc)';
    case 'pptx': return 'PowerPoint (.pptx)';
    case 'ppt': return 'Legacy PowerPoint (.ppt)';
    case 'xlsx': return 'Spreadsheet';
    case 'csv': return 'CSV / Table';
    case 'image': return 'Image';
    case 'svg': return 'SVG Vector';
    case 'video': return 'Video';
    case 'audio': return 'Audio';
    case 'zip': return 'ZIP Archive';
    case 'md': return 'Markdown';
    case 'html': return 'HTML Page';
    case 'json': return 'JSON Data';
    case 'ss': return 'ScholarScript (.ss)';
    case 'code': return 'Source Code';
    case 'rtf': return 'Rich Text (.rtf)';
    case 'url': return 'Web Bookmark';
    case 'txt': return 'Plain Text';
    default: return 'Binary File';
  }
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) return null;
  const meta = dataUrl.slice(0, idx);
  const body = dataUrl.slice(idx + 1);
  try {
    if (meta.includes(';base64')) {
      const binary = atob(body);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    const decoded = decodeURIComponent(body);
    return new TextEncoder().encode(decoded);
  } catch {
    return null;
  }
}

/**
 * RFC-4180-aware lightweight CSV/TSV parser returning up to maxRows x maxCols.
 */
export function parseCsvRows(text: string, delimiter?: string, maxRows = 300, maxCols = 40): string[][] {
  const sample = text.slice(0, 2000);
  const sep = delimiter ?? (sample.includes('\t') && !sample.includes(',') ? '\t' : ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      if (row.length < maxCols) row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      if (row.length < maxCols) row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      if (rows.length >= maxRows) break;
    } else {
      field += ch;
    }
  }
  if (rows.length < maxRows && (field.length > 0 || row.length > 0)) {
    if (row.length < maxCols) row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

/**
 * Strip basic RTF control words into readable plain text.
 */
export function stripRtfToText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\([a-zA-Z]+)(-?\d+)?[ ]?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Best-effort readable ASCII/UTF-16LE text extraction for legacy binary .doc / .ppt files.
 */
export function extractLegacyBinaryStrings(bytes: Uint8Array, maxChars = 12_000): string {
  const chunks: string[] = [];
  let total = 0;
  let current = '';
  for (let i = 0; i < bytes.length && total < maxChars; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
      current += String.fromCharCode(b);
    } else {
      const trimmed = current.trim();
      if (trimmed.length >= 6 && /[A-Za-z0-9]{3,}/.test(trimmed)) {
        chunks.push(trimmed);
        total += trimmed.length + 1;
      }
      current = '';
    }
  }
  if (current.trim().length >= 6 && total < maxChars) chunks.push(current.trim());
  // Also scan UTF-16LE runs (common in OLE .doc/.ppt)
  let u16 = '';
  for (let i = 0; i + 1 < bytes.length && total < maxChars; i += 2) {
    const lo = bytes[i];
    const hi = bytes[i + 1];
    if (hi === 0 && ((lo >= 32 && lo <= 126) || lo === 10 || lo === 13)) {
      u16 += String.fromCharCode(lo);
    } else {
      const trimmed = u16.trim();
      if (trimmed.length >= 10 && /[A-Za-z ]{6,}/.test(trimmed) && !chunks.includes(trimmed)) {
        chunks.push(trimmed);
        total += trimmed.length + 1;
      }
      u16 = '';
    }
  }
  return chunks
    .filter((c) => !/^(Root Entry|WordDocument|PowerPoint Document|SummaryInformation|DocumentSummaryInformation|Microsoft|Normal|Times New Roman|Calibri|Arial|ObjInfo|CompObj|Current User|Pictures)$/i.test(c))
    .join('\n')
    .slice(0, maxChars);
}

/**
 * Format a compact hex + ASCII preview for arbitrary binary files (first maxBytes).
 */
export function formatHexDump(bytes: Uint8Array, maxBytes = 1024): string {
  const limit = Math.min(bytes.length, maxBytes);
  const lines: string[] = [];
  for (let offset = 0; offset < limit; offset += 16) {
    const addr = offset.toString(16).padStart(8, '0');
    const hexParts: string[] = [];
    let ascii = '';
    for (let j = 0; j < 16; j++) {
      if (offset + j < limit) {
        const b = bytes[offset + j];
        hexParts.push(b.toString(16).padStart(2, '0'));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
        ascii += ' ';
      }
      if (j === 7) hexParts.push('');
    }
    lines.push(`${addr}  ${hexParts.join(' ')}  |${ascii}|`);
  }
  if (bytes.length > limit) {
    lines.push(`... (${(bytes.length - limit).toLocaleString()} more bytes — click Download for full file)`);
  }
  return lines.join('\n');
}
