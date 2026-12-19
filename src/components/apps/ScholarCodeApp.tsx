import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  FileText,
  PanelLeft,
  Play,
  Store,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import type { ScholarState, VfsFile } from '../../utils/storage';
import {
  decodeBase64ToBytes,
  formatBytesCompact,
  inspectWindowsExecutable,
  mapExtToVfsExt,
  quickCheckRustSyntax,
  type PeHeaderInfo,
} from '../../utils/osRuntime';
import {
  basenameOf,
  createDefaultCodeFiles,
  detectCodeLanguage,
  executeTerminalCommand,
  formatLanguageLabel,
  sanitizeWorkspacePath,
  TERMINAL_COMMANDS,
  tokenizeLine,
  type CodeFileLanguage,
  type CodeWorkspaceFile,
  type TokenKind,
} from '../../utils/scholarCodeLogic';
import {
  checkQuanta,
  createStarterQuanta,
  QUANTA_STARTER_TEMPLATES,
  runQuanta,
} from '../../utils/quantaLang';
import { checkScholarScript, createStarterScholarScript, type SsSavedNoteRequest } from '../../utils/scholarScript';
import {
  getCachedLocalModelIds,
  getLocalModelSnapshot,
  runUnifiedText,
  subscribeLocalModel,
  type LocalModelSnapshot,
} from '../../utils/localLlm';
import { getAcademicProfileSummary } from '../../utils/academicProfile';
import { QuantaRunnerPanel } from '../QuantaRunnerPanel';
import { ScholarScriptRunner } from '../ScholarScriptRunner';
import { Button } from '../ui/button';

interface ScholarCodeAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  userEmail: string | null;
  isOnline: boolean;
  pendingSyncKeys: string[];
  onSaveSsNote: (note: SsSavedNoteRequest) => void;
  onPublishDraftToStore?: (draft: { name: string; source: string }) => void;
  initialOpenPath?: string | null;
}

const TOKEN_CLS: Record<TokenKind, string> = {
  plain: 'text-slate-100',
  keyword: 'text-sky-400',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  comment: 'text-slate-500 italic',
  heading: 'text-violet-300 font-semibold',
  key: 'text-sky-300',
  type: 'text-cyan-300',
  operator: 'text-rose-300',
};

const HighlightLayer = React.memo<{ code: string; language: CodeFileLanguage }>(({ code, language }) => {
  const lines = useMemo(() => code.split('\n'), [code]);
  return (
    <pre
      aria-hidden="true"
      className="pointer-events-none m-0 min-h-full w-full p-4 pl-14 font-mono text-[13px] leading-6 whitespace-pre break-normal"
    >
      {lines.map((line, i) => {
        const tokens = tokenizeLine(line, language);
        return (
          <div key={i} className="relative min-h-[24px]">
            <span className="absolute -left-11 w-8 select-none text-right text-[11px] text-slate-600 tabular-nums">
              {i + 1}
            </span>
            {tokens.length === 0
              ? ' '
              : tokens.map((t, ti) => (
                  <span key={ti} className={TOKEN_CLS[t.kind]}>
                    {t.text}
                  </span>
                ))}
          </div>
        );
      })}
    </pre>
  );
});
HighlightLayer.displayName = 'HighlightLayer';

interface TermLine {
  id: string;
  text: string;
  tone?: 'normal' | 'muted' | 'accent' | 'success' | 'error';
}

export const ScholarCodeApp: React.FC<ScholarCodeAppProps> = ({
  state,
  updateState,
  userEmail,
  isOnline,
  pendingSyncKeys,
  onSaveSsNote,
  onPublishDraftToStore,
  initialOpenPath,
}) => {
  const files = state.codeFiles.length > 0 ? state.codeFiles : createDefaultCodeFiles();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const starter = files.find((f) => f.path.endsWith('hello_app.ss')) || files[0];
    return starter ? [starter.path] : [];
  });
  const [activePath, setActivePath] = useState<string>(() => {
    const starter = files.find((f) => f.path.endsWith('hello_app.ss')) || files[0];
    return starter?.path || '';
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [checkBanner, setCheckBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [vscodeOpen, setVscodeOpen] = useState(false);
  const [inspectedExe, setInspectedExe] = useState<{ file: VfsFile; info: PeHeaderInfo } | null>(null);

  const downloadsFiles = useMemo(
    () => state.vfsFiles.filter((f) => f.folderId === 'folder-downloads' && !f.trashed),
    [state.vfsFiles],
  );

  const [cwd, setCwd] = useState('');
  const [termInput, setTermInput] = useState('');
  const [termHistory, setTermHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [termBusy, setTermBusy] = useState(false);
  const [termLines, setTermLines] = useState<TermLine[]>([
    {
      id: 'welcome-1',
      text: 'Scholar Code Terminal · offline workspace (/workspace)',
      tone: 'accent',
    },
    {
      id: 'welcome-2',
      text: 'Try: ls, ss check hello_app.ss, ss run hello_app.ss, models, sync-status, help',
      tone: 'muted',
    },
  ]);

  const [modelSnap, setModelSnap] = useState<LocalModelSnapshot>(() => getLocalModelSnapshot());
  const [cachedModelIds, setCachedModelIds] = useState<string[]>([]);

  const editorScrollRef = useRef<HTMLDivElement | null>(null);
  const termEndRef = useRef<HTMLDivElement | null>(null);
  const flushTimerRef = useRef<number | null>(null);

  useEffect(() => subscribeLocalModel(setModelSnap), []);
  useEffect(() => {
    void getCachedLocalModelIds().then(setCachedModelIds);
  }, [modelSnap.status]);

  useEffect(() => {
    if (!initialOpenPath) return;
    if (files.some((f) => f.path === initialOpenPath)) {
      setOpenTabs((prev) => (prev.includes(initialOpenPath) ? prev : [...prev, initialOpenPath]));
      setActivePath(initialOpenPath);
      if (initialOpenPath.endsWith('.ss')) {
        setPreviewPath(initialOpenPath);
      }
    }
  }, [initialOpenPath, files]);

  const flushDrafts = useCallback(() => {
    const pending = draftsRef.current;
    const keys = Object.keys(pending);
    if (keys.length === 0) return;
    updateState((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.map((f) =>
        Object.prototype.hasOwnProperty.call(pending, f.path)
          ? { ...f, content: pending[f.path], updatedAt: new Date().toISOString() }
          : f,
      ),
      updatedAt: new Date().toISOString(),
    }));
    setDrafts({});
  }, [updateState]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
      flushDrafts();
    };
  }, [flushDrafts]);

  const getFileContent = useCallback(
    (path: string): string => {
      if (Object.prototype.hasOwnProperty.call(drafts, path)) return drafts[path];
      if (path.startsWith('note:')) {
        const noteId = path.slice(5);
        const note = state.notes.find((n) => n.id === noteId);
        return note ? `# ${note.title}\nSubject: ${note.subject} · ${note.topic}\n\n${note.content}` : '';
      }
      return files.find((f) => f.path === path)?.content ?? '';
    },
    [drafts, files, state.notes],
  );

  const isReadOnlyTab = activePath.startsWith('note:');
  const activeFile = useMemo(
    () => (isReadOnlyTab ? null : files.find((f) => f.path === activePath) || null),
    [files, activePath, isReadOnlyTab],
  );
  const activeCode = activePath ? getFileContent(activePath) : '';
  const activeLang: CodeFileLanguage = isReadOnlyTab
    ? 'markdown'
    : activeFile?.language ?? detectCodeLanguage(activePath);
  const isSsFile = Boolean(activeFile && (activeFile.path.endsWith('.ss') || activeFile.language === 'scholarscript'));
  const isQntFile = Boolean(activeFile && (activeFile.path.endsWith('.qnt') || activeFile.language === 'quanta'));
  const isRsFile = Boolean(activeFile && (activeFile.path.endsWith('.rs') || activeFile.language === 'rust'));

  const handleCodeChange = (next: string) => {
    if (!activeFile) return;
    setDrafts((prev) => ({ ...prev, [activeFile.path]: next }));
    setCheckBanner(null);
    if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    flushTimerRef.current = window.setTimeout(() => {
      flushTimerRef.current = null;
      flushDrafts();
    }, 400);
  };

  const openFile = (path: string) => {
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActivePath(path);
    setCheckBanner(null);
  };

  const closeTab = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    flushDrafts();
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      if (activePath === path) {
        setActivePath(next[next.length - 1] || '');
      }
      return next;
    });
  };

  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeWorkspacePath(newFileName.trim());
    if (!cleaned) return;
    if (files.some((f) => f.path === cleaned)) {
      openFile(cleaned);
      setNewFileName('');
      setNewFileOpen(false);
      return;
    }
    const lang = detectCodeLanguage(cleaned);
    const title = basenameOf(cleaned).replace(/\.(ss|qnt)$/i, '');
    const initial =
      lang === 'scholarscript'
        ? createStarterScholarScript(title || 'My Scholar App')
        : lang === 'quanta'
        ? createStarterQuanta(title || 'quanta_script')
        : `// ${cleaned}\n`;
    const created: CodeWorkspaceFile = {
      id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      path: cleaned,
      name: basenameOf(cleaned),
      language: lang,
      content: initial,
      updatedAt: new Date().toISOString(),
    };
    updateState((prev) => ({
      ...prev,
      codeFiles: [...prev.codeFiles, created],
      updatedAt: new Date().toISOString(),
    }));
    openFile(cleaned);
    setNewFileName('');
    setNewFileOpen(false);
  };

  const handleDeleteFile = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    updateState((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.filter((f) => f.path !== path),
      updatedAt: new Date().toISOString(),
    }));
    setOpenTabs((prev) => prev.filter((p) => p !== path));
    if (activePath === path) setActivePath('');
    if (previewPath === path) setPreviewPath(null);
  };

  const handleCheckSs = () => {
    if (!activeFile) return;
    const diag = checkScholarScript(activeCode);
    if (diag.ok) {
      setCheckBanner({ ok: true, text: `${basenameOf(activeFile.path)}: syntax OK (${diag.statements} statements)` });
    } else {
      setCheckBanner({
        ok: false,
        text: `Line ${diag.error.line}:${diag.error.col} — ${diag.error.message}`,
      });
    }
  };

  const handleRunSs = () => {
    if (!activeFile) return;
    flushDrafts();
    const diag = checkScholarScript(activeCode);
    if (!diag.ok) {
      setCheckBanner({ ok: false, text: `Line ${diag.error.line}:${diag.error.col} — ${diag.error.message}` });
      return;
    }
    setCheckBanner({ ok: true, text: `Running ${basenameOf(activeFile.path)}` });
    setPreviewPath(activeFile.path);
    setPreviewRevision((r) => r + 1);
  };

  const handleCheckQnt = () => {
    if (!activeFile) return;
    const diag = checkQuanta(activeCode);
    if (diag.ok) {
      setCheckBanner({ ok: true, text: `${basenameOf(activeFile.path)}: Quanta syntax OK (${diag.statements} statements)` });
    } else if (diag.error) {
      setCheckBanner({
        ok: false,
        text: `Line ${diag.error.line}:${diag.error.col} — ${diag.error.message}`,
      });
    }
  };

  const handleCheckRs = () => {
    if (!activeFile) return;
    const check = quickCheckRustSyntax(activeCode);
    if (check.ok) {
      setCheckBanner({
        ok: true,
        text: `${basenameOf(activeFile.path)}: braces/strings OK (run local rustc/cargo for full borrow-check)`,
      });
    } else {
      setCheckBanner({ ok: false, text: check.issues.join(' · ') });
    }
  };

  const inspectDownloadAsExe = useCallback((file: VfsFile) => {
    let info: PeHeaderInfo;
    if (file.dataUrl && file.dataUrl.includes(',')) {
      const b64 = file.dataUrl.split(',')[1] || '';
      info = inspectWindowsExecutable(decodeBase64ToBytes(b64), file.name);
    } else {
      // Fallback: parse metadata note saved with larger executables
      info = {
        isValidPe: /\.exe$/i.test(file.name),
        format: 'Stored in OS /Downloads',
        architecture: 'Saved metadata only (>1.5 MB binary)',
        subsystem: 'Windows Executable',
        sections: [],
        timestampUnix: 0,
        wineCommand: `wine ~/Downloads/${file.name}`,
        notes:
          file.content ||
          'Binary exceeds inline PE storage cap. Keep it in /Downloads or export to Linux and launch via Wine/Bottles.',
      };
    }
    setInspectedExe({ file, info });
    setVscodeOpen(false);
    setPreviewPath(null);
  }, []);

  const handleOpenQuantaTemplate = (filename: string, code: string) => {
    const cleaned = sanitizeWorkspacePath(filename);
    if (!cleaned) return;
    const existing = files.find((f) => f.path === cleaned);
    if (existing) {
      openFile(existing.path);
      return;
    }
    const created: CodeWorkspaceFile = {
      id: `code-qnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      path: cleaned,
      name: basenameOf(cleaned),
      language: 'quanta',
      content: code,
      updatedAt: new Date().toISOString(),
    };
    updateState((prev) => ({
      ...prev,
      codeFiles: [created, ...prev.codeFiles],
      updatedAt: new Date().toISOString(),
    }));
    openFile(cleaned);
  };

  const appendLines = useCallback((entries: Array<{ text: string; tone?: TermLine['tone'] }>) => {
    const base = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTermLines((prev) => [
      ...prev.slice(-180),
      ...entries.map((e, i) => ({ id: `${base}-${i}`, text: e.text, tone: e.tone })),
    ]);
  }, []);

  const handleRunQnt = () => {
    if (!activeFile) return;
    flushDrafts();
    const res = runQuanta(activeCode);
    setTerminalOpen(true);
    const label = basenameOf(activeFile.path);
    if (!res.ok && res.error) {
      setCheckBanner({ ok: false, text: `Line ${res.error.line}:${res.error.col} — ${res.error.message}` });
      appendLines([
        { text: `quanta run ${label}`, tone: 'accent' },
        ...res.output.map((line) => ({ text: line })),
        { text: `Error at line ${res.error.line}:${res.error.col}: ${res.error.message}`, tone: 'error' },
      ]);
      return;
    }
    setCheckBanner({
      ok: true,
      text: `Quanta finished ${label} · ${res.steps.toLocaleString()} steps · ${res.elapsedMs.toFixed(1)} ms${
        res.plots.length > 0 ? ` · ${res.plots.length} plot${res.plots.length === 1 ? '' : 's'}` : ''
      }`,
    });
    appendLines([
      { text: `quanta run ${label}`, tone: 'accent' },
      ...(res.output.length > 0 ? res.output.map((line) => ({ text: line })) : [{ text: '(no output)' }]),
      { text: `✓ Completed in ${res.elapsedMs.toFixed(1)} ms (${res.steps.toLocaleString()} steps)`, tone: 'success' },
    ]);
    setPreviewPath(activeFile.path);
    setPreviewRevision((r) => r + 1);
  };

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ block: 'end' });
  }, [termLines, terminalOpen]);

  const handleRunTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = termInput.trim();
    if (!raw || termBusy) return;
    setTermInput('');
    setHistoryIdx(-1);
    setTermHistory((prev) => [raw, ...prev.filter((h) => h !== raw)].slice(0, 50));

    const promptPrefix = cwd ? `/workspace/${cwd}` : '/workspace';
    appendLines([{ text: `$ ${promptPrefix} > ${raw}`, tone: 'accent' }]);

    // Merge pending drafts so terminal reads latest edits
    const effectiveFiles = files.map((f) =>
      Object.prototype.hasOwnProperty.call(draftsRef.current, f.path)
        ? { ...f, content: draftsRef.current[f.path] }
        : f,
    );
    const todayKey = new Date().toISOString().slice(0, 10);

    const res = executeTerminalCommand(raw, {
      cwd,
      files: effectiveFiles,
      notes: state.notes,
      profile: state.academicProfile,
      displayName: state.lockSecurity.displayName || 'Scholar',
      aiEngine: state.aiEngine,
      localHfModelId: state.localHfModelId,
      localVisionModelId: state.localVisionModelId,
      localHfDevice: state.localHfDevice,
      offlineOnlyMode: state.offlineOnlyMode,
      isOnline,
      loadedModelStatus: modelSnap.status,
      loadedModelId: modelSnap.modelId,
      loadedDevice: modelSnap.device,
      cachedModelIds,
      signedInEmail: userEmail,
      pendingSyncKeys,
      todayHealthLog: state.healthLogs[todayKey],
      healthGoals: state.healthGoals,
      downloads: downloadsFiles.map((f) => ({
        id: f.id,
        name: f.name,
        sizeBytes: f.sizeBytes,
        content: f.content,
        mimeType: f.mimeType,
        ext: f.ext,
        dataUrl: f.dataUrl,
      })),
    });

    if (res.clear) {
      setTermLines([]);
    }
    if (res.lines.length > 0) {
      appendLines(res.lines);
    }
    if (typeof res.nextCwd === 'string') {
      setCwd(res.nextCwd);
    }
    if (res.nextFiles) {
      updateState((prev) => ({
        ...prev,
        codeFiles: res.nextFiles!,
        updatedAt: new Date().toISOString(),
      }));
      setDrafts({});
    }
    if (res.openFilePath) {
      openFile(res.openFilePath);
    }
    if (res.runSsPath) {
      openFile(res.runSsPath);
      setPreviewPath(res.runSsPath);
      setPreviewRevision((r) => r + 1);
    }
    if (res.openVscodePanel) {
      setVscodeOpen(true);
      setInspectedExe(null);
      setPreviewPath(null);
    }
    if (res.inspectExeId) {
      const target = downloadsFiles.find((d) => d.id === res.inspectExeId);
      if (target) {
        inspectDownloadAsExe(target);
      }
    }

    if (res.asyncDownloadUrl) {
      setTermBusy(true);
      try {
        const dlRes = await fetch('/api/browser/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: res.asyncDownloadUrl }),
        });
        const data = (await dlRes.json()) as {
          url?: string;
          filename?: string;
          mimeType?: string;
          sizeBytes?: number;
          sha256?: string;
          isText?: boolean;
          textContent?: string | null;
          base64?: string | null;
          peHeader?: {
            isValidPe: boolean;
            format: string;
            architecture: string;
            subsystem: string;
            sections: string[];
          } | null;
          error?: string;
        };
        if (!dlRes.ok || !data.filename) {
          throw new Error(data.error || 'Download failed');
        }
        const newFile: VfsFile = {
          id: `vfs-dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          folderId: 'folder-downloads',
          name: data.filename,
          ext: mapExtToVfsExt(data.filename),
          mimeType: data.mimeType || 'application/octet-stream',
          content: data.isText
            ? data.textContent || ''
            : data.peHeader
            ? `PE Executable: ${data.peHeader.format} · ${data.peHeader.architecture} · ${data.peHeader.subsystem}\nSections: ${data.peHeader.sections.join(', ') || 'none'}\nSHA-256: ${data.sha256}\nSource: ${data.url}\nWine launch: wine ~/Downloads/${data.filename}`
            : `Downloaded inside Scholar OS /Downloads\nSource: ${data.url}\nSize: ${formatBytesCompact(data.sizeBytes || 0)}\nSHA-256: ${data.sha256}`,
          dataUrl: data.base64 ? `data:${data.mimeType || 'application/octet-stream'};base64,${data.base64}` : undefined,
          sizeBytes: data.sizeBytes || 0,
          trashed: false,
          updatedAt: new Date().toISOString(),
        };
        updateState((prev) => ({
          ...prev,
          vfsFiles: [newFile, ...prev.vfsFiles],
          updatedAt: new Date().toISOString(),
        }));
        appendLines([
          { text: `✓ Saved to /Downloads/${data.filename} (${formatBytesCompact(data.sizeBytes || 0)})`, tone: 'success' },
          { text: `  SHA-256: ${(data.sha256 || '').slice(0, 24)}…`, tone: 'muted' },
        ]);
        if (data.peHeader?.isValidPe) {
          appendLines([
            { text: `  PE Header: ${data.peHeader.format} · ${data.peHeader.architecture} · ${data.peHeader.subsystem}`, tone: 'accent' },
            { text: `  Linux launch: wine ~/Downloads/${data.filename}`, tone: 'muted' },
          ]);
        }
      } catch (err) {
        appendLines([
          { text: err instanceof Error ? err.message : 'Download failed.', tone: 'error' },
        ]);
      } finally {
        setTermBusy(false);
      }
    }

    if (res.asyncAiPrompt) {
      setTermBusy(true);
      appendLines([{ text: 'Running AI request...', tone: 'muted' }]);
      try {
        const prof = getAcademicProfileSummary(state.academicProfile);
        const out = await runUnifiedText({
          state,
          prompt: res.asyncAiPrompt,
          profileSummary: prof.compactLabel,
          maxNewTokens: 220,
        });
        appendLines([
          { text: `[${out.engine}]`, tone: 'success' },
          ...out.text.split('\n').map((line) => ({ text: line, tone: 'normal' as const })),
        ]);
      } catch (err) {
        appendLines([
          { text: err instanceof Error ? err.message : 'AI command failed.', tone: 'error' },
        ]);
      } finally {
        setTermBusy(false);
      }
    }
  };

  const handleTermKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (termHistory.length === 0) return;
      const nextIdx = Math.min(termHistory.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setTermInput(termHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setTermInput('');
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setTermInput(termHistory[nextIdx]);
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const first = termInput.trim().toLowerCase();
      if (!first) return;
      const match = TERMINAL_COMMANDS.find((c) => c.startsWith(first));
      if (match) setTermInput(`${match} `);
    }
  };

  const previewSource = previewPath ? getFileContent(previewPath) : '';

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070b13] text-slate-100">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle explorer sidebar"
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-semibold text-white">Scholar Code</span>
          {activeFile && (
            <span className="text-[11px] text-slate-400">
              · {formatLanguageLabel(activeLang)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isSsFile && activeFile && (
            <>
              <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={handleCheckSs}>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Check .ss
              </Button>
              <Button size="sm" variant="default" className="h-7 gap-1 px-2.5 text-xs" onClick={handleRunSs}>
                <Play className="h-3 w-3" />
                Run .ss
              </Button>
              {onPublishDraftToStore && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => {
                    flushDrafts();
                    onPublishDraftToStore({
                      name: basenameOf(activeFile.path).replace(/\.ss$/i, ''),
                      source: activeCode,
                    });
                  }}
                >
                  <Store className="h-3 w-3" />
                  Publish
                </Button>
              )}
            </>
          )}
          {isQntFile && activeFile && (
            <>
              <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={handleCheckQnt}>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Check .qnt
              </Button>
              <Button size="sm" variant="default" className="h-7 gap-1 px-2.5 text-xs" onClick={handleRunQnt}>
                <Play className="h-3 w-3" />
                Run .qnt
              </Button>
              {onPublishDraftToStore && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => {
                    flushDrafts();
                    onPublishDraftToStore({
                      name: basenameOf(activeFile.path),
                      source: activeCode,
                    });
                  }}
                >
                  <Store className="h-3 w-3" />
                  Publish
                </Button>
              )}
            </>
          )}
          {isRsFile && activeFile && (
            <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={handleCheckRs}>
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" />
              Check .rs
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => {
              setVscodeOpen((v) => !v);
              setInspectedExe(null);
            }}
            title="Open VS Code Web launcher"
          >
            <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
            VS Code
          </Button>
          <select
            aria-label="Open Quanta template"
            defaultValue=""
            onChange={(e) => {
              const tpl = QUANTA_STARTER_TEMPLATES.find((t) => t.filename === e.target.value);
              if (tpl) handleOpenQuantaTemplate(tpl.filename, tpl.code);
              e.target.value = '';
            }}
            className="h-7 rounded-lg border border-white/15 bg-slate-900/80 px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
          >
            <option value="">+ Quanta (.qnt)</option>
            {QUANTA_STARTER_TEMPLATES.map((tpl) => (
              <option key={tpl.filename} value={tpl.filename}>
                {tpl.title}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant={terminalOpen ? 'secondary' : 'ghost'}
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => setTerminalOpen((v) => !v)}
          >
            <TerminalIcon className="h-3.5 w-3.5" />
            Terminal
          </Button>
        </div>
      </div>

      {/* Main Split */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <aside className="flex w-52 shrink-0 flex-col border-r border-white/10 bg-slate-950/55">
            <div className="flex items-center justify-between px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <span>Explorer</span>
              <button
                type="button"
                onClick={() => setNewFileOpen((v) => !v)}
                className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="New file"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
            </div>
            {newFileOpen && (
              <form onSubmit={handleCreateFile} className="px-2 pb-2">
                <input
                  autoFocus
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="app.ss or main.py"
                  className="w-full rounded border border-sky-400/50 bg-slate-900 px-2 py-1 text-xs text-white focus:outline-none"
                />
              </form>
            )}
            <div className="flex-1 overflow-y-auto px-1.5 pb-3 space-y-0.5">
              {files.map((f) => {
                const active = f.path === activePath;
                return (
                  <div
                    key={f.id}
                    onClick={() => openFile(f.path)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && openFile(f.path)}
                    className={`group flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-xs ${
                      active ? 'bg-sky-500/20 text-white font-medium' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <FileCode2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          f.path.endsWith('.ss') ? 'text-amber-400' : 'text-sky-400'
                        }`}
                      />
                      <span className="truncate">{f.path}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteFile(f.path, e)}
                      className="hidden rounded p-0.5 text-slate-500 hover:text-rose-400 group-hover:block"
                      aria-label={`Delete ${f.path}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              {downloadsFiles.length > 0 && (
                <div className="pt-3">
                  <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-sky-400 flex items-center gap-1">
                    <Download className="h-3 w-3" />
                    OS /Downloads ({downloadsFiles.length})
                  </div>
                  {downloadsFiles.slice(0, 12).map((dl) => {
                    const isExe = /\.(exe|msi|dll)$/i.test(dl.name);
                    return (
                      <button
                        key={dl.id}
                        type="button"
                        onClick={() => {
                          if (isExe) {
                            inspectDownloadAsExe(dl);
                          } else {
                            // Import text/code download into workspace tab for editing
                            const rel = sanitizeWorkspacePath(`downloads/${dl.name}`);
                            const existing = files.find((f) => f.path === rel);
                            if (!existing) {
                              const nextFile: CodeWorkspaceFile = {
                                id: `code-dl-${dl.id}`,
                                path: rel,
                                name: dl.name,
                                language: detectCodeLanguage(dl.name),
                                content: dl.content || '',
                                updatedAt: dl.updatedAt,
                              };
                              updateState((prev) => ({
                                ...prev,
                                codeFiles: [nextFile, ...prev.codeFiles],
                              }));
                            }
                            openFile(rel);
                          }
                        }}
                        className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-slate-300 hover:bg-white/10"
                      >
                        {isExe ? (
                          <Cpu className="h-3 w-3 shrink-0 text-amber-400" />
                        ) : (
                          <Download className="h-3 w-3 shrink-0 text-sky-400" />
                        )}
                        <span className="truncate flex-1">{dl.name}</span>
                        <span className="text-[9px] text-slate-500 shrink-0">
                          {isExe ? 'EXE' : formatBytesCompact(dl.sizeBytes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {state.notes.length > 0 && (
                <div className="pt-3">
                  <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    Notes Vault (read-only)
                  </div>
                  {state.notes.slice(0, 12).map((n) => {
                    const key = `note:${n.id}`;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => openFile(key)}
                        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs ${
                          activePath === key ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                        }`}
                      >
                        <FileText className="h-3 w-3 shrink-0 text-slate-500" />
                        <span className="truncate">{n.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Editor + Optional Live Preview */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Tabs */}
          <div className="flex items-center overflow-x-auto border-b border-white/10 bg-slate-950/60 no-scrollbar">
            {openTabs.map((p) => {
              const label = p.startsWith('note:')
                ? state.notes.find((n) => n.id === p.slice(5))?.title || 'Note'
                : basenameOf(p);
              const dirty = Object.prototype.hasOwnProperty.call(drafts, p);
              const active = p === activePath;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    flushDrafts();
                    setActivePath(p);
                    setCheckBanner(null);
                  }}
                  className={`flex shrink-0 items-center gap-2 border-r border-white/10 px-3 py-1.5 text-xs ${
                    active ? 'bg-[#070b13] text-white font-medium' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  <span className="max-w-[140px] truncate">
                    {label}
                    {dirty ? ' •' : ''}
                  </span>
                  <span
                    role="button"
                    aria-label={`Close ${label}`}
                    onClick={(e) => closeTab(p, e)}
                    className="rounded p-0.5 hover:bg-white/10"
                  >
                    <X className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>

          {checkBanner && (
            <div
              className={`border-b px-3 py-1 text-xs ${
                checkBanner.ok
                  ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-400/25 bg-rose-500/10 text-rose-200'
              }`}
            >
              {checkBanner.text}
            </div>
          )}

          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Code pane */}
            <div ref={editorScrollRef} className="relative min-w-0 flex-1 overflow-auto bg-[#070b13]">
              {!activePath ? (
                <div className="p-8 text-sm text-slate-500">
                  Select a file from the Explorer or create a new <code className="font-mono">.ss</code> script.
                </div>
              ) : (
                <div className="relative min-h-full min-w-max">
                  <HighlightLayer code={activeCode} language={activeLang} />
                  <textarea
                    value={activeCode}
                    readOnly={isReadOnlyTab}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    aria-label={`Code editor for ${activePath}`}
                    className="absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent p-4 pl-14 font-mono text-[13px] leading-6 text-transparent caret-sky-400 selection:bg-sky-500/30 focus:outline-none whitespace-pre"
                  />
                </div>
              )}
            </div>

            {/* EXE PE32/PE32+ Inspector Drawer */}
            {inspectedExe && (
              <div className="flex w-[340px] shrink-0 flex-col border-l border-white/10 bg-slate-950/85 p-3.5 text-xs overflow-y-auto space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-semibold text-amber-300 flex items-center gap-1.5 truncate">
                    <Cpu className="h-4 w-4 shrink-0" />
                    EXE Inspector
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectedExe(null)}
                    className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                    aria-label="Close EXE inspector"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  <p className="font-mono font-bold text-white break-all">{inspectedExe.file.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {formatBytesCompact(inspectedExe.file.sizeBytes)} · Stored inside OS /Downloads
                  </p>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/80 p-2.5 space-y-1 font-mono text-[11px]">
                  <p><span className="text-slate-400">Valid PE:</span> {inspectedExe.info.isValidPe ? 'Yes' : 'No'}</p>
                  <p><span className="text-slate-400">Format:</span> {inspectedExe.info.format}</p>
                  <p><span className="text-slate-400">Arch:</span> {inspectedExe.info.architecture}</p>
                  <p><span className="text-slate-400">Subsystem:</span> {inspectedExe.info.subsystem}</p>
                  {inspectedExe.info.sections.length > 0 && (
                    <p><span className="text-slate-400">Sections:</span> {inspectedExe.info.sections.join(', ')}</p>
                  )}
                </div>
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 space-y-1">
                  <p className="font-semibold text-sky-300 text-[11px]">Linux / Wine Launch Command</p>
                  <code className="block font-mono text-[11px] text-white break-all">
                    {inspectedExe.info.wineCommand}
                  </code>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {inspectedExe.info.notes}
                </p>
              </div>
            )}

            {/* VS Code Web Launcher Drawer */}
            {vscodeOpen && (
              <div className="flex w-[340px] shrink-0 flex-col border-l border-white/10 bg-slate-950/85 p-3.5 text-xs overflow-y-auto space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-semibold text-sky-300">VS Code Integration</span>
                  <button
                    type="button"
                    onClick={() => setVscodeOpen(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                    aria-label="Close VS Code panel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Scholar Code runs locally with tabs, syntax highlighting (TypeScript, Python, Rust, Shell, Quanta, ScholarScript), and the integrated Linux-style terminal — zero internet needed.
                </p>
                <div className="space-y-2">
                  <a
                    href="https://vscode.dev/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 font-medium text-white hover:bg-sky-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Launch VS Code for Web (vscode.dev)
                  </a>
                  <a
                    href="https://github.dev/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2 font-medium text-slate-200 hover:bg-white/10"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open GitHub.dev
                  </a>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2.5 text-[11px] text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-200">Note on embedded VS Code</p>
                  <p>
                    Microsoft blocks embedding <code className="font-mono">vscode.dev</code> inside third-party iframes. Use the button above to open the full editor, or keep coding offline right here in Scholar Code.
                  </p>
                </div>
              </div>
            )}

            {/* Split Live ScholarScript Runner */}
            {previewPath && (
              <div className="flex w-[340px] shrink-0 flex-col border-l border-white/10 bg-slate-950/60">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[11px] text-slate-300">
                  <span className="truncate font-medium">Live Preview · {basenameOf(previewPath)}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewPath(null)}
                    className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                    aria-label="Close preview"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-hidden">
                  {previewPath.toLowerCase().endsWith('.qnt') ? (
                    <QuantaRunnerPanel
                      key={`${previewPath}-${previewRevision}`}
                      source={previewSource}
                      title={basenameOf(previewPath)}
                    />
                  ) : (
                    <ScholarScriptRunner
                      key={`${previewPath}-${previewRevision}`}
                      source={previewSource}
                      title={basenameOf(previewPath)}
                      compact
                      onSaveNote={onSaveSsNote}
                      notesPreview={state.notes.map((n) => ({ title: n.title, subject: n.subject, topic: n.topic }))}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Terminal */}
          {terminalOpen && (
            <div className="flex h-44 shrink-0 flex-col border-t border-white/10 bg-slate-950/90">
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-1 text-[11px] text-slate-400">
                <span className="font-mono">
                  terminal · {cwd ? `/workspace/${cwd}` : '/workspace'}
                  {state.offlineOnlyMode ? ' · offline-only' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setTermLines([])}
                  className="text-[10px] hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed">
                {termLines.map((l) => (
                  <div
                    key={l.id}
                    className={
                      l.tone === 'error'
                        ? 'text-rose-300'
                        : l.tone === 'success'
                        ? 'text-emerald-300'
                        : l.tone === 'accent'
                        ? 'text-sky-300'
                        : l.tone === 'muted'
                        ? 'text-slate-500'
                        : 'text-slate-200'
                    }
                  >
                    {l.text || ' '}
                  </div>
                ))}
                <div ref={termEndRef} />
              </div>
              <form onSubmit={handleRunTerminal} className="flex items-center gap-2 border-t border-white/10 px-3 py-1.5">
                <span className="font-mono text-xs text-sky-400">$</span>
                <input
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  onKeyDown={handleTermKeyDown}
                  disabled={termBusy}
                  placeholder="Type a command (help, ls, ss run hello_app.ss, ai <prompt>)..."
                  aria-label="Scholar Code terminal input"
                  className="flex-1 bg-transparent font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
