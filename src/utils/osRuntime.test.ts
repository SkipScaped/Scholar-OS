import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyDownload,
  formatBytesCompact,
  inspectWindowsExecutable,
  isDownloadableUrl,
  mapExtToVfsExt,
  quickCheckRustSyntax,
  sanitizeDownloadFilename,
} from './osRuntime';
import { detectCodeLanguage, executeTerminalCommand } from './scholarCodeLogic';
import { DEFAULT_ACADEMIC_PROFILE } from './academicProfile';
import { DEFAULT_HEALTH_GOALS } from './utilityAppHelpers';

function buildSyntheticPe64(): Uint8Array {
  const buf = new Uint8Array(256);
  // DOS MZ signature
  buf[0] = 0x4d;
  buf[1] = 0x5a;
  // e_lfanew = 0x80
  buf[0x3c] = 0x80;
  // PE\0\0 signature at 0x80
  buf[0x80] = 0x50;
  buf[0x81] = 0x45;
  buf[0x82] = 0x00;
  buf[0x83] = 0x00;
  // Machine = 0x8664 (x86-64)
  buf[0x84] = 0x64;
  buf[0x85] = 0x86;
  // NumberOfSections = 1
  buf[0x86] = 0x01;
  buf[0x87] = 0x00;
  // SizeOfOptionalHeader = 0x70
  buf[0x94] = 0x70;
  buf[0x95] = 0x00;
  // Optional Header Magic = 0x020B (PE32+)
  buf[0x98] = 0x0b;
  buf[0x99] = 0x02;
  // Subsystem = 2 (Windows GUI) at optOff + 68 = 0x98 + 0x44 = 0xDC
  buf[0xdc] = 0x02;
  // Section table starts at 0x98 + 0x70 = 0x108 -> use smaller opt header size 0x48 to stay in 256 bytes
  const optSize = 0x48;
  buf[0x94] = optSize;
  const secOff = 0x98 + optSize; // 0xE0
  const name = '.text';
  for (let i = 0; i < name.length; i++) buf[secOff + i] = name.charCodeAt(i);
  return buf;
}

test('osRuntime: inspectWindowsExecutable accurately parses PE32+ headers without execution', () => {
  const pe = buildSyntheticPe64();
  const info = inspectWindowsExecutable(pe, 'sample_app.exe');
  assert.equal(info.isValidPe, true);
  assert.equal(info.format, 'PE32+ (64-bit Windows)');
  assert.equal(info.architecture, 'x86-64 (AMD64)');
  assert.equal(info.subsystem, 'Windows GUI');
  assert.deepEqual(info.sections, ['.text']);
  assert.equal(info.wineCommand, 'wine ~/Downloads/sample_app.exe');

  const notPe = inspectWindowsExecutable(new TextEncoder().encode('hello world'), 'bad.exe');
  assert.equal(notPe.isValidPe, false);
});

test('osRuntime: classifies downloads and maps safe VFS extensions', () => {
  assert.equal(isDownloadableUrl('https://example.com/releases/tool.exe?v=1'), true);
  assert.equal(isDownloadableUrl('https://example.com/paper.pdf'), true);
  assert.equal(isDownloadableUrl('https://example.com/article'), false);
  assert.equal(classifyDownload('installer.exe'), 'exe');
  assert.equal(classifyDownload('app.AppImage'), 'linux');
  assert.equal(classifyDownload('main.rs'), 'code');
  assert.equal(mapExtToVfsExt('main.rs'), 'code');
  assert.equal(mapExtToVfsExt('installer.exe'), 'bin');
  assert.equal(sanitizeDownloadFilename('../evil/app:1.exe'), '_evil_app_1.exe');
  assert.equal(formatBytesCompact(1536), '1.5 KB');
});

test('osRuntime: quickCheckRustSyntax catches unmatched delimiters', () => {
  assert.equal(quickCheckRustSyntax('fn main() { println!("ok"); }').ok, true);
  const bad = quickCheckRustSyntax('fn main() { println!("unclosed");');
  assert.equal(bad.ok, false);
  assert.match(bad.issues[0], /closing brace/);
});

test('scholarCodeLogic: detects Rust/Shell and runs Linux/Rust/Downloads/EXE commands', () => {
  assert.equal(detectCodeLanguage('main.rs'), 'rust');
  assert.equal(detectCodeLanguage('setup.sh'), 'shell');

  const baseCtx = {
    cwd: '',
    files: [],
    notes: [],
    profile: DEFAULT_ACADEMIC_PROFILE,
    displayName: 'Tester',
    aiEngine: 'auto',
    localHfModelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    localVisionModelId: 'onnx-community/Florence-2-base-ft',
    localHfDevice: 'auto',
    offlineOnlyMode: false,
    isOnline: true,
    loadedModelStatus: 'idle',
    loadedModelId: '',
    loadedDevice: null,
    cachedModelIds: [],
    signedInEmail: null,
    pendingSyncKeys: [],
    healthGoals: DEFAULT_HEALTH_GOALS,
    downloads: [
      { id: 'dl-1', name: 'tool.exe', sizeBytes: 4096, content: '', mimeType: 'application/octet-stream', ext: 'bin' },
    ],
  };

  assert.match(executeTerminalCommand('uname -a', baseCtx).lines[0].text, /Linux-Compat/);
  assert.equal(executeTerminalCommand('whoami', baseCtx).lines[0].text, 'scholar');
  assert.equal(executeTerminalCommand('wget https://example.com/file.zip', baseCtx).asyncDownloadUrl, 'https://example.com/file.zip');
  assert.equal(executeTerminalCommand('wine tool.exe', baseCtx).inspectExeId, 'dl-1');
  assert.equal(executeTerminalCommand('vscode', baseCtx).openVscodePanel, true);

  const scaffold = executeTerminalCommand('cargo new my_crate', baseCtx);
  assert.equal(scaffold.nextFiles?.some((f) => f.path === 'my_crate/src/main.rs'), true);
});
