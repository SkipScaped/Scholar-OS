/**
 * Pure TypeScript runtime mirror of `rust/scholar-os-core/src/lib.rs`.
 *
 * Provides:
 * - Real PE32 / PE32+ Windows `.exe` / `.dll` binary header inspection (zero execution)
 * - Download URL / extension classification for keeping downloads strictly inside Scholar OS
 * - Basic Rust syntax validation for `.rs` files in Scholar Code
 */

export interface PeHeaderInfo {
  isValidPe: boolean;
  format: string;
  architecture: string;
  subsystem: string;
  sections: string[];
  timestampUnix: number;
  wineCommand: string;
  notes: string;
}

export type DownloadCategory = 'exe' | 'linux' | 'code' | 'doc' | 'archive' | 'media' | 'file';

export const DOWNLOADABLE_EXTENSIONS = new Set([
  'exe', 'msi', 'dll', 'bat', 'cmd',
  'appimage', 'deb', 'rpm', 'sh', 'tar', 'gz', 'bz2', 'xz', 'tgz',
  'zip', '7z', 'rar',
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'rtf', 'txt', 'md',
  'rs', 'py', 'js', 'ts', 'tsx', 'jsx', 'c', 'cpp', 'h', 'go', 'java', 'json', 'toml', 'yaml', 'yml', 'html', 'css', 'sql', 'ss', 'qnt',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'mp3', 'wav', 'mp4', 'webm',
]);

export function extractFileExtension(filenameOrUrl: string): string {
  const clean = filenameOrUrl.split('?')[0].split('#')[0];
  const lastSegment = clean.split('/').pop() || clean;
  const dot = lastSegment.lastIndexOf('.');
  if (dot <= 0 || dot === lastSegment.length - 1) return '';
  return lastSegment.slice(dot + 1).toLowerCase();
}

export function isDownloadableUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const ext = extractFileExtension(u.pathname);
    return DOWNLOADABLE_EXTENSIONS.has(ext);
  } catch {
    return false;
  }
}

export function classifyDownload(filename: string): DownloadCategory {
  const ext = extractFileExtension(filename);
  if (['exe', 'msi', 'dll', 'bat', 'cmd'].includes(ext)) return 'exe';
  if (['appimage', 'deb', 'rpm', 'sh', 'elf'].includes(ext)) return 'linux';
  if (['rs', 'py', 'js', 'ts', 'tsx', 'jsx', 'c', 'cpp', 'h', 'go', 'java', 'json', 'toml', 'yaml', 'yml', 'html', 'css', 'sql', 'ss', 'qnt'].includes(ext)) {
    return 'code';
  }
  if (['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'rtf', 'txt', 'md'].includes(ext)) return 'doc';
  if (['zip', '7z', 'rar', 'tar', 'gz', 'bz2', 'xz', 'tgz'].includes(ext)) return 'archive';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'mp3', 'wav', 'mp4', 'webm'].includes(ext)) return 'media';
  return 'file';
}

export function mapExtToVfsExt(filename: string):
  | 'md' | 'txt' | 'pseudo' | 'html' | 'url' | 'image' | 'pdf' | 'docx' | 'doc'
  | 'pptx' | 'ppt' | 'xlsx' | 'csv' | 'json' | 'ss' | 'code' | 'svg' | 'audio'
  | 'video' | 'zip' | 'rtf' | 'bin' {
  const ext = extractFileExtension(filename);
  if (ext === 'md' || ext === 'markdown') return 'md';
  if (ext === 'txt' || ext === 'log' || ext === 'sh' || ext === 'toml' || ext === 'yaml' || ext === 'yml') return 'txt';
  if (ext === 'pseudo') return 'pseudo';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'doc') return 'doc';
  if (ext === 'pptx') return 'pptx';
  if (ext === 'ppt') return 'ppt';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'csv') return 'csv';
  if (ext === 'json') return 'json';
  if (ext === 'ss') return 'ss';
  if (['rs', 'py', 'js', 'ts', 'tsx', 'jsx', 'c', 'cpp', 'h', 'go', 'java', 'css', 'sql', 'qnt'].includes(ext)) return 'code';
  if (ext === 'svg') return 'svg';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov'].includes(ext)) return 'video';
  if (['zip', 'tar', 'gz', 'tgz', '7z', 'rar'].includes(ext)) return 'zip';
  if (ext === 'rtf') return 'rtf';
  return 'bin';
}

export function sanitizeDownloadFilename(rawName: string, fallbackUrl = ''): string {
  let candidate = rawName.trim();
  if (!candidate && fallbackUrl) {
    try {
      const u = new URL(fallbackUrl);
      candidate = decodeURIComponent(u.pathname.split('/').pop() || '');
    } catch {
      candidate = 'download.bin';
    }
  }
  const safe = candidate
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 96);
  return safe || `download_${Date.now()}.bin`;
}

function readU16LE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 2 > bytes.length) return null;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) return null;
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>> 0
  );
}

/**
 * Inspects real Windows PE32 / PE32+ executable headers strictly read-only.
 * Never executes arbitrary machine code inside the browser sandbox.
 */
export function inspectWindowsExecutable(bytes: Uint8Array, filename = 'app.exe'): PeHeaderInfo {
  const wineCommand = `wine ~/Downloads/${sanitizeDownloadFilename(filename)}`;
  if (bytes.length < 64 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) {
    return {
      isValidPe: false,
      format: 'Not a Windows PE binary (missing MZ header)',
      architecture: 'Unknown',
      subsystem: 'Unknown',
      sections: [],
      timestampUnix: 0,
      wineCommand,
      notes: 'File does not begin with a valid DOS/PE executable signature (0x4D 0x5A).',
    };
  }

  const peOffset = readU32LE(bytes, 0x3c);
  if (
    peOffset === null ||
    peOffset + 24 > bytes.length ||
    bytes[peOffset] !== 0x50 ||
    bytes[peOffset + 1] !== 0x45 ||
    bytes[peOffset + 2] !== 0x00 ||
    bytes[peOffset + 3] !== 0x00
  ) {
    return {
      isValidPe: false,
      format: 'Legacy DOS MZ executable (no PE header)',
      architecture: '16-bit x86',
      subsystem: 'DOS',
      sections: [],
      timestampUnix: 0,
      wineCommand,
      notes: 'Legacy DOS binary. Run natively via DOSBox on Linux.',
    };
  }

  const coffOffset = peOffset + 4;
  const machine = readU16LE(bytes, coffOffset) ?? 0;
  const numSections = readU16LE(bytes, coffOffset + 2) ?? 0;
  const timestampUnix = readU32LE(bytes, coffOffset + 4) ?? 0;
  const optionalHeaderSize = readU16LE(bytes, coffOffset + 16) ?? 0;

  const optOffset = coffOffset + 20;
  const optMagic = readU16LE(bytes, optOffset) ?? 0;
  const format =
    optMagic === 0x10b
      ? 'PE32 (32-bit Windows)'
      : optMagic === 0x20b
      ? 'PE32+ (64-bit Windows)'
      : `PE (header 0x${optMagic.toString(16)})`;

  const architecture =
    machine === 0x014c
      ? 'x86 (i386)'
      : machine === 0x8664
      ? 'x86-64 (AMD64)'
      : machine === 0xaa64
      ? 'ARM64 (AArch64)'
      : machine === 0x01c0 || machine === 0x01c4
      ? 'ARM'
      : `Unknown (0x${machine.toString(16)})`;

  const subRaw = readU16LE(bytes, optOffset + 68) ?? 0;
  const subsystem =
    subRaw === 2
      ? 'Windows GUI'
      : subRaw === 3
      ? 'Windows Console (CLI)'
      : subRaw === 10
      ? 'EFI Application'
      : 'Other';

  const sections: string[] = [];
  const secTable = optOffset + optionalHeaderSize;
  const decoder = new TextDecoder('ascii', { fatal: false });
  for (let i = 0; i < Math.min(numSections, 16); i++) {
    const entry = secTable + i * 40;
    if (entry + 8 > bytes.length) break;
    const rawName = decoder.decode(bytes.subarray(entry, entry + 8)).replace(/\0+$/g, '').trim();
    if (rawName) sections.push(rawName);
  }

  return {
    isValidPe: true,
    format,
    architecture,
    subsystem,
    sections,
    timestampUnix,
    wineCommand,
    notes:
      'Browser sandboxes cannot execute raw Windows x86/ARM machine code natively. Keep this file saved inside OS /Downloads, export it, and launch on Linux with Wine, Bottles, or Proton.',
  };
}

/** Lightweight brace/paren/semicolon checker for Rust `.rs` source files in Scholar Code. */
export function quickCheckRustSyntax(source: string): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let inString = false;
  let inLineComment = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets--;

    if (braces < 0) issues.push('Unmatched closing brace "}"');
    if (parens < 0) issues.push('Unmatched closing parenthesis ")"');
    if (brackets < 0) issues.push('Unmatched closing bracket "]"');
  }
  if (inString) issues.push('Unterminated string literal');
  if (braces > 0) issues.push(`Missing ${braces} closing brace(s) "}"`);
  if (parens > 0) issues.push(`Missing ${parens} closing parenthesis(es) ")"`);
  if (brackets > 0) issues.push(`Missing ${brackets} closing bracket(s) "]"`);

  return { ok: issues.length === 0, issues: Array.from(new Set(issues)).slice(0, 6) };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
