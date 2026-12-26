import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Blocks,
  CheckCircle2,
  Command,
  Cpu,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FolderOpen,
  GitBranch,
  Monitor,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Store,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import type { ScholarState, VfsFile } from '../../utils/storage';
import {
  CODE_RUNTIMES,
  findRuntimeByFilename,
  getMonacoLanguageForPath,
  stripBasicTypeScript,
  type CodeRuntimeSpec,
} from '../../utils/codeRunnerCatalog';
import {
  formatBytesCompact,
  inspectWindowsExecutable,
  quickCheckRustSyntax,
  type PeHeaderInfo,
} from '../../utils/osRuntime';
import {
  basenameOf,
  createDefaultCodeFiles,
  detectCodeLanguage,
  executeTerminalCommand,
  sanitizeWorkspacePath,
  TERMINAL_COMMANDS,
  type CodeWorkspaceFile,
} from '../../utils/scholarCodeLogic';
import {
  getCachedLocalModelIds,
  getLocalModelSnapshot,
  runUnifiedText,
  subscribeLocalModel,
  type LocalModelSnapshot,
} from '../../utils/localLlm';
import { checkQuanta, QUANTA_STARTER_TEMPLATES } from '../../utils/quantaLang';
import { checkScholarScript, createStarterScholarScript, type SsSavedNoteRequest } from '../../utils/scholarScript';
import { getAcademicProfileSummary } from '../../utils/academicProfile';
import { QuantaRunnerPanel } from '../QuantaRunnerPanel';
import { ScholarScriptRunner } from '../ScholarScriptRunner';

interface ScholarCodeAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  userEmail: string | null;
  isOnline: boolean;
  pendingSyncKeys: string[];
  onSaveSsNote: (note: SsSavedNoteRequest) => void;
  onPublishDraftToStore?: (draft: { name: string; source: string }) => void;
  initialOpenPath?: string | null;
  desktopOnlyBlocked?: boolean;
  onSwitchMode?: (mode: 'desktop' | 'os') => void;
}

type ActivityPane = 'explorer' | 'search' | 'runtimes' | 'ai';
type BottomTab = 'output' | 'terminal' | 'problems' | 'stdin' | 'preview';

interface TermLine {
  id: string;
  text: string;
  tone?: 'normal' | 'muted' | 'accent' | 'success' | 'error';
}

interface OutputLine {
  text: string;
  tone: 'stdout' | 'stderr' | 'info' | 'success' | 'error';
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
  desktopOnlyBlocked = false,
  onSwitchMode,
}) => {
  const files = state.codeFiles.length > 0 ? state.codeFiles : createDefaultCodeFiles();
  const [activity, setActivity] = useState<ActivityPane>('explorer');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<BottomTab>('output');
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'hc-black' | 'light'>('vs-dark');
  const [fontSize, setFontSize] = useState(13);
  const [minimapOn, setMinimapOn] = useState(true);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const starter = files.find((f) => f.path.endsWith('.py')) || files[0];
    return starter ? [starter.path] : [];
  });
  const [activePath, setActivePath] = useState<string>(() => {
    const starter = files.find((f) => f.path.endsWith('.py')) || files[0];
    return starter?.path || '';
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [stdinText, setStdinText] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [lastExitCode, setLastExitCode] = useState<number | null>(null);
  const [lastExecMs, setLastExecMs] = useState<number | null>(null);
  const [outputLines, setOutputLines] = useState<OutputLine[]>([
    { text: 'VS Code Web (Scholar Code) ready — 30+ languages via sandbox & offline JS/HTML/TS/.ss/.qnt.', tone: 'info' },
    { text: 'Click ▶ Run (or press Ctrl+Enter / F5) to execute the active file.', tone: 'info' },
  ]);
  const [problems, setProblems] = useState<Array<{ file: string; line: number; message: string }>>([]);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewRevision, setPreviewRevision] = useState(0);
  const [inspectedExe, setInspectedExe] = useState<{ file: VfsFile; info: PeHeaderInfo } | null>(null);

  // AI Code Assistant sidebar state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Terminal state
  const [cwd, setCwd] = useState('');
  const [termInput, setTermInput] = useState('');
  const [termHistory, setTermHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [termBusy, setTermBusy] = useState(false);
  const [termLines, setTermLines] = useState<TermLine[]>([
    { id: 'w1', text: 'Scholar Code Integrated Terminal (/workspace)', tone: 'accent' },
    { id: 'w2', text: 'Try: ls, run main.py, ss run hello_app.ss, models, help', tone: 'muted' },
  ]);

  const [modelSnap, setModelSnap] = useState<LocalModelSnapshot>(() => getLocalModelSnapshot());
  const [cachedModelIds, setCachedModelIds] = useState<string[]>([]);
  const termEndRef = useRef<HTMLDivElement | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => subscribeLocalModel(setModelSnap), []);
  useEffect(() => {
    void getCachedLocalModelIds().then(setCachedModelIds);
  }, [modelSnap.status]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.__scholarCodeSandbox === true) {
        const level = ev.data.level === 'error' ? 'stderr' : 'stdout';
        setOutputLines((prev) => [...prev, { text: String(ev.data.text ?? ''), tone: level }]);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    if (!initialOpenPath) return;
    if (files.some((f) => f.path === initialOpenPath)) {
      setOpenTabs((prev) => (prev.includes(initialOpenPath) ? prev : [...prev, initialOpenPath]));
      setActivePath(initialOpenPath);
    }
  }, [initialOpenPath, files]);

  // Global keyboard shortcuts inside VS Code clone (Ctrl+Shift+P palette, Ctrl+Enter / F5 run)
  useEffect(() => {
    if (desktopOnlyBlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandOpen, desktopOnlyBlocked]);

  const flushDrafts = useCallback(() => {
    const pending = draftsRef.current;
    if (Object.keys(pending).length === 0) return;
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
        const note = state.notes.find((n) => n.id === path.slice(5));
        return note ? `# ${note.title}\n\n${note.content}` : '';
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
  const activeRuntime = useMemo(
    () => (activeFile ? findRuntimeByFilename(activeFile.path) : undefined),
    [activeFile],
  );
  const monacoLanguage = useMemo(
    () => (isReadOnlyTab ? 'markdown' : getMonacoLanguageForPath(activePath)),
    [activePath, isReadOnlyTab],
  );

  const downloadsFiles = useMemo(
    () => state.vfsFiles.filter((f) => f.folderId === 'folder-downloads' && !f.trashed),
    [state.vfsFiles],
  );

  // Desktop-Only gate
  if (desktopOnlyBlocked) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[#1e1e1e] text-slate-100 p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#007acc]/20 border border-[#007acc]/40 flex items-center justify-center">
          <Monitor className="w-7 h-7 text-[#3794ff]" />
        </div>
        <div className="max-w-sm space-y-1.5">
          <h2 className="text-lg font-bold">Desktop Only — VS Code Web</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Scholar Code (VS Code for Web IDE with 30+ live language runners) is available exclusively in{' '}
            <strong className="text-white">Desktop App Mode</strong> and{' '}
            <strong className="text-white">Full OS Mode</strong>.
          </p>
        </div>
        {onSwitchMode && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSwitchMode('desktop')}
              className="rounded-lg bg-[#007acc] hover:bg-[#0062a3] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Switch to Desktop App
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('os')}
              className="rounded-lg border border-white/20 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Switch to Full OS
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleCodeChange = (next: string | undefined) => {
    if (!activeFile || next === undefined) return;
    setDrafts((prev) => ({ ...prev, [activeFile.path]: next }));
    if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    flushTimerRef.current = window.setTimeout(() => {
      flushTimerRef.current = null;
      flushDrafts();
    }, 350);
  };

  const openFile = (path: string) => {
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActivePath(path);
  };

  const closeTab = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    flushDrafts();
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      if (activePath === path) setActivePath(next[next.length - 1] || '');
      return next;
    });
  };

  const createFileWithTemplate = (filename: string, content: string) => {
    const rel = sanitizeWorkspacePath(filename);
    if (!rel) return;
    const existing = files.find((f) => f.path === rel);
    if (existing) {
      openFile(rel);
      return;
    }
    const created: CodeWorkspaceFile = {
      id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      path: rel,
      name: basenameOf(rel),
      language: detectCodeLanguage(rel),
      content,
      updatedAt: new Date().toISOString(),
    };
    updateState((prev) => ({ ...prev, codeFiles: [...prev.codeFiles, created] }));
    openFile(rel);
  };

  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newFileName.trim();
    if (!raw) return;
    const rt = findRuntimeByFilename(raw);
    const content = rt
      ? rt.starterCode
      : raw.endsWith('.ss')
      ? createStarterScholarScript(raw.replace(/\.ss$/i, ''))
      : '';
    createFileWithTemplate(raw, content);
    setNewFileName('');
    setNewFileOpen(false);
  };

  const handleDeleteFile = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    updateState((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.filter((f) => f.path !== path),
    }));
    setOpenTabs((prev) => prev.filter((p) => p !== path));
    if (activePath === path) setActivePath('');
  };

  const runActiveFile = async (overridePath?: string) => {
    const targetPath = overridePath || activePath;
    if (!targetPath || targetPath.startsWith('note:')) return;
    flushDrafts();
    const code = getFileContent(targetPath);
    const runtime = findRuntimeByFilename(targetPath);
    setPanelOpen(true);
    setProblems([]);
    setLastExitCode(null);
    setLastExecMs(null);

    if (!runtime) {
      setBottomTab('output');
      setOutputLines([{ text: `No runner attached for "${targetPath}". Rename to .py, .js, .ts, .cpp, .c, .rs, .go, .java, .html, .ss, .qnt, etc.`, tone: 'stderr' }]);
      return;
    }

    // 1. Offline HTML/CSS/JS Live Preview
    if (runtime.backend === 'browser-html') {
      setBottomTab('preview');
      setPreviewHtml(code);
      setPreviewRevision((v) => v + 1);
      setLastExitCode(0);
      setOutputLines([{ text: `Live preview updated for ${targetPath}`, tone: 'success' }]);
      return;
    }

    // 2. Offline Markdown Preview
    if (runtime.backend === 'browser-md') {
      setBottomTab('preview');
      const safe = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/^### (.*)$/gm, '<h3>$1</h3>')
        .replace(/^## (.*)$/gm, '<h2>$1</h2>')
        .replace(/^# (.*)$/gm, '<h1>$1</h1>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/`(.*?)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br/>');
      setPreviewHtml(`<!doctype html><html><body style="font-family:system-ui;background:#1e1e1e;color:#e5e7eb;padding:20px;line-height:1.6">${safe}</body></html>`);
      setPreviewRevision((v) => v + 1);
      setLastExitCode(0);
      return;
    }

    // 3. Offline JSON Validator
    if (runtime.backend === 'browser-json') {
      setBottomTab('output');
      try {
        const parsed = JSON.parse(code);
        setLastExitCode(0);
        setOutputLines([
          { text: `✓ Valid JSON (${targetPath})`, tone: 'success' },
          { text: JSON.stringify(parsed, null, 2), tone: 'stdout' },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid JSON';
        setLastExitCode(1);
        setProblems([{ file: targetPath, line: 1, message: msg }]);
        setOutputLines([{ text: `JSON Syntax Error: ${msg}`, tone: 'stderr' }]);
      }
      return;
    }

    // 4. Offline ScholarScript (.ss) or Quanta (.qnt)
    if (runtime.backend === 'scholarscript') {
      const check = checkScholarScript(code);
      if (!check.ok) {
        setBottomTab('problems');
        setProblems([{ file: targetPath, line: check.error.line, message: check.error.message }]);
        setLastExitCode(1);
        return;
      }
      setBottomTab('preview');
      setPreviewRevision((v) => v + 1);
      setLastExitCode(0);
      return;
    }

    if (runtime.backend === 'quanta') {
      const check = checkQuanta(code);
      if (!check.ok) {
        setBottomTab('problems');
        setProblems([
          {
            file: targetPath,
            line: check.error?.line ?? 1,
            message: check.error?.message ?? 'Quanta syntax error.',
          },
        ]);
        setLastExitCode(1);
        return;
      }
      setBottomTab('preview');
      setPreviewRevision((v) => v + 1);
      setLastExitCode(0);
      return;
    }

    // 5. Offline Sandboxed JavaScript / TypeScript
    if (runtime.backend === 'browser-js') {
      setBottomTab('output');
      const start = performance.now();
      const jsSource = targetPath.endsWith('.ts') || targetPath.endsWith('.tsx')
        ? stripBasicTypeScript(code)
        : code;
      setOutputLines([{ text: `Running ${targetPath} in local offline sandbox...`, tone: 'info' }]);
      const escaped = jsSource.replace(/<\/script>/gi, '<\\/script>');
      const runnerDoc = `<!doctype html><html><body><script>
        const _send = (level, args) => parent.postMessage({ __scholarCodeSandbox: true, level, text: args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ') }, '*');
        console.log = (...a) => _send('log', a);
        console.info = (...a) => _send('log', a);
        console.warn = (...a) => _send('error', a);
        console.error = (...a) => _send('error', a);
        try {
          ${escaped}
        } catch (err) {
          _send('error', [err && err.stack ? err.stack : String(err)]);
        }
      <\/script></body></html>`;
      setPreviewHtml(runnerDoc);
      setPreviewRevision((v) => v + 1);
      setLastExecMs(Math.round(performance.now() - start));
      setLastExitCode(0);
      return;
    }

    // 6. Remote Sandboxed Execution via /api/code/run (Compiler Explorer)
    if (runtime.backend === 'godbolt' && runtime.godboltCompilerId) {
      setBottomTab('output');
      setIsRunning(true);
      setOutputLines([{ text: `Compiling & running ${targetPath} with ${runtime.label}...`, tone: 'info' }]);
      try {
        const res = await fetch('/api/code/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            compilerId: runtime.godboltCompilerId,
            source: code,
            stdin: stdinText,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          stdout?: string;
          stderr?: string;
          compileError?: string;
          exitCode?: number;
          execTimeMs?: number;
          timedOut?: boolean;
        };
        if (!res.ok || !data.ok) {
          setLastExitCode(1);
          setOutputLines([{ text: data.error || 'Execution failed.', tone: 'error' }]);
          setProblems([{ file: targetPath, line: 1, message: data.error || 'Execution failed.' }]);
          return;
        }
        const lines: OutputLine[] = [];
        if (data.compileError) {
          lines.push({ text: '── Compile Errors ──', tone: 'stderr' });
          lines.push({ text: data.compileError, tone: 'stderr' });
          setProblems([{ file: targetPath, line: 1, message: data.compileError.slice(0, 260) }]);
        }
        if (data.stdout) lines.push({ text: data.stdout, tone: 'stdout' });
        if (data.stderr) lines.push({ text: data.stderr, tone: 'stderr' });
        if (!data.stdout && !data.stderr && !data.compileError) {
          lines.push({ text: '(Program finished with no output)', tone: 'info' });
        }
        lines.push({
          text: `── Exited with code ${data.exitCode ?? 0} in ${data.execTimeMs ?? 0} ms${data.timedOut ? ' (TIMED OUT)' : ''} ──`,
          tone: (data.exitCode ?? 0) === 0 ? 'success' : 'error',
        });
        setOutputLines(lines);
        setLastExitCode(data.exitCode ?? 0);
        setLastExecMs(data.execTimeMs ?? 0);
      } catch (err) {
        setLastExitCode(1);
        setOutputLines([
          {
            text: err instanceof Error ? err.message : 'Network error reaching code runner.',
            tone: 'error',
          },
        ]);
      } finally {
        setIsRunning(false);
      }
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    setAiAnswer('');
    try {
      const prof = getAcademicProfileSummary(state.academicProfile);
      const out = await runUnifiedText({
        state,
        prompt: `File: ${activePath} (${monacoLanguage})\n\`\`\`\n${activeCode.slice(0, 4000)}\n\`\`\`\n\nRequest: ${aiPrompt.trim()}`,
        profileSummary: prof.compactLabel,
        maxNewTokens: 480,
      });
      setAiAnswer(out.text);
    } catch (err) {
      setAiAnswer(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleRunTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = termInput.trim();
    if (!raw || termBusy) return;
    setTermInput('');
    setTermHistory((prev) => [raw, ...prev].slice(0, 50));
    setHistoryIdx(-1);

    const append = (rows: Array<{ text: string; tone?: TermLine['tone'] }>) => {
      setTermLines((prev) => [
        ...prev,
        ...rows.map((r, i) => ({ id: `${Date.now()}-${Math.random()}-${i}`, text: r.text, tone: r.tone })),
      ]);
      window.setTimeout(() => termEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
    };

    append([{ text: `$ ${raw}`, tone: 'accent' }]);

    // Convenience: `run <file>` inside integrated terminal
    if (raw.toLowerCase().startsWith('run ')) {
      const target = raw.slice(4).trim();
      const found = files.find((f) => f.path === target || f.name === target);
      if (found) {
        openFile(found.path);
        void runActiveFile(found.path);
        append([{ text: `Running ${found.path} in Output panel...`, tone: 'success' }]);
      } else {
        append([{ text: `run: file not found: ${target}`, tone: 'error' }]);
      }
      return;
    }

    const res = executeTerminalCommand(raw, {
      cwd,
      files,
      notes: state.notes,
      profile: state.academicProfile,
      displayName: state.lockSecurity.displayName,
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
      healthGoals: state.healthGoals,
      downloads: downloadsFiles,
    });

    if (res.clear) setTermLines([]);
    if (res.lines.length > 0) append(res.lines);
    if (res.nextCwd !== undefined) setCwd(res.nextCwd);
    if (res.nextFiles) updateState((prev) => ({ ...prev, codeFiles: res.nextFiles! }));
    if (res.openFilePath) openFile(res.openFilePath);
    if (res.runSsPath) void runActiveFile(res.runSsPath);
    if (res.inspectExeId) {
      const dl = downloadsFiles.find((d) => d.id === res.inspectExeId);
      if (dl) {
        const info = inspectWindowsExecutable(new Uint8Array(0), dl.name);
        setInspectedExe({ file: dl, info });
      }
    }
    if (res.asyncAiPrompt) {
      setTermBusy(true);
      try {
        const out = await runUnifiedText({ state, prompt: res.asyncAiPrompt, maxNewTokens: 220 });
        append(out.text.split('\n').map((t) => ({ text: t })));
      } catch (err) {
        append([{ text: err instanceof Error ? err.message : 'AI error', tone: 'error' }]);
      } finally {
        setTermBusy(false);
      }
    }
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ path: string; line: number; text: string }> = [];
    for (const f of files) {
      const lines = getFileContent(f.path).split('\n');
      lines.forEach((line, idx) => {
        if (line.toLowerCase().includes(q)) {
          hits.push({ path: f.path, line: idx + 1, text: line.trim() });
        }
      });
    }
    return hits.slice(0, 80);
  }, [searchQuery, files, getFileContent]);

  const commands = [
    { label: 'Run Active File (F5)', action: () => void runActiveFile() },
    { label: 'New File...', action: () => { setActivity('explorer'); setSidebarOpen(true); setNewFileOpen(true); } },
    { label: 'Toggle Sidebar', action: () => setSidebarOpen((v) => !v) },
    { label: 'Toggle Bottom Panel', action: () => setPanelOpen((v) => !v) },
    { label: 'Toggle Minimap', action: () => setMinimapOn((v) => !v) },
    { label: 'Theme: Dark+ (VS Code)', action: () => setEditorTheme('vs-dark') },
    { label: 'Theme: High Contrast', action: () => setEditorTheme('hc-black') },
    { label: 'Theme: Light+', action: () => setEditorTheme('light') },
    { label: 'Font Size: 12px', action: () => setFontSize(12) },
    { label: 'Font Size: 14px', action: () => setFontSize(14) },
    { label: 'Font Size: 16px', action: () => setFontSize(16) },
    ...CODE_RUNTIMES.slice(0, 12).map((rt) => ({
      label: `New ${rt.label} File (${rt.defaultFilename})`,
      action: () => createFileWithTemplate(rt.defaultFilename, rt.starterCode),
    })),
  ].filter((c) => !commandQuery.trim() || c.label.toLowerCase().includes(commandQuery.trim().toLowerCase()));

  const isSsOrQnt = Boolean(activeFile && (activeFile.path.endsWith('.ss') || activeFile.path.endsWith('.qnt')));

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-[#1e1e1e] text-[#cccccc] font-sans">
      {/* VS Code Top Title Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#2b2b2b] bg-[#323233] px-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-[#e5e7eb] shrink-0">VS Code Web</span>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded bg-[#3c3c3c] hover:bg-[#464647] border border-[#4a4a4a] px-3 py-0.5 text-[11px] text-[#cccccc] cursor-pointer max-w-[260px]"
          >
            <Command className="w-3 h-3 shrink-0" />
            <span className="truncate">Command Palette (Ctrl+Shift+P)</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Language File Launcher */}
          <select
            aria-label="Create file for any language"
            defaultValue=""
            onChange={(e) => {
              const rt = CODE_RUNTIMES.find((r) => r.id === e.target.value);
              if (rt) createFileWithTemplate(`${rt.id}_${Date.now().toString().slice(-3)}${rt.extensions[0]}`, rt.starterCode);
              e.target.value = '';
            }}
            className="h-6 rounded bg-[#3c3c3c] border border-[#4a4a4a] px-1.5 text-[11px] text-[#e5e7eb] outline-none cursor-pointer"
          >
            <option value="">+ Any Language ({CODE_RUNTIMES.length})</option>
            {CODE_RUNTIMES.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.label} ({rt.badge})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isRunning || !activeFile}
            onClick={() => void runActiveFile()}
            className="inline-flex h-6 items-center gap-1 rounded bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-50 px-2.5 text-[11px] font-semibold text-white cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            {isRunning ? 'Running...' : 'Run'}
          </button>

          {activeFile?.path.endsWith('.rs') && (
            <button
              type="button"
              onClick={() => {
                const res = quickCheckRustSyntax(activeCode);
                setPanelOpen(true);
                setBottomTab('output');
                setOutputLines([{ text: res.ok ? '✓ Rust syntax check passed.' : res.issues.join('\n'), tone: res.ok ? 'success' : 'stderr' }]);
              }}
              className="hidden md:inline-flex h-6 items-center gap-1 rounded bg-[#3c3c3c] hover:bg-[#4a4a4a] px-2 text-[11px] cursor-pointer"
            >
              <CheckCircle2 className="w-3 h-3 text-amber-400" />
              Check
            </button>
          )}

          {isSsOrQnt && onPublishDraftToStore && activeFile && (
            <button
              type="button"
              onClick={() => {
                flushDrafts();
                onPublishDraftToStore({ name: basenameOf(activeFile.path), source: activeCode });
              }}
              className="hidden md:inline-flex h-6 items-center gap-1 rounded bg-[#3c3c3c] hover:bg-[#4a4a4a] px-2 text-[11px] cursor-pointer"
            >
              <Store className="w-3 h-3" />
              Publish
            </button>
          )}

          <a
            href="https://vscode.dev"
            target="_blank"
            rel="noopener noreferrer"
            title="Launch full VS Code for the Web in a new tab (Microsoft blocks iframe embedding)"
            className="hidden sm:inline-flex h-6 items-center gap-1 rounded bg-[#007acc]/20 hover:bg-[#007acc]/35 border border-[#007acc]/50 px-2 text-[11px] font-semibold text-[#7cc7ff] no-underline"
          >
            <span>Open vscode.dev ↗</span>
          </a>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-label="Toggle bottom panel"
            className={`h-6 w-6 rounded inline-flex items-center justify-center cursor-pointer ${
              panelOpen ? 'bg-[#007acc]/30 text-white' : 'hover:bg-[#464647]'
            }`}
          >
            <TerminalIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main VS Code Workbench */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Activity Bar */}
        <nav aria-label="Activity Bar" className="flex w-11 shrink-0 flex-col items-center justify-between border-r border-[#2b2b2b] bg-[#333333] py-1.5">
          <div className="flex flex-col items-center gap-1">
            {(
              [
                ['explorer', 'Explorer', FolderOpen],
                ['search', 'Search Files', Search],
                ['runtimes', 'Languages & Runtimes', Blocks],
                ['ai', 'AI Code Assistant', Sparkles],
              ] as const
            ).map(([id, title, Icon]) => {
              const active = sidebarOpen && activity === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={title}
                  onClick={() => {
                    if (activity === id && sidebarOpen) setSidebarOpen(false);
                    else {
                      setActivity(id);
                      setSidebarOpen(true);
                    }
                  }}
                  className={`relative flex h-9 w-9 items-center justify-center cursor-pointer transition ${
                    active ? 'text-white' : 'text-[#858585] hover:text-white'
                  }`}
                >
                  {active && <span className="absolute left-0 top-1 bottom-1 w-0.5 bg-white" />}
                  <Icon className="w-5 h-5" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            title="Editor Settings (Command Palette)"
            onClick={() => setCommandOpen(true)}
            className="flex h-9 w-9 items-center justify-center text-[#858585] hover:text-white cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </nav>

        {/* Side Bar */}
        {sidebarOpen && (
          <aside className="flex w-60 shrink-0 flex-col border-r border-[#2b2b2b] bg-[#252526]">
            {activity === 'explorer' && (
              <>
                <div className="flex items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
                  <span>Explorer</span>
                  <button
                    type="button"
                    onClick={() => setNewFileOpen((v) => !v)}
                    title="New File"
                    className="rounded p-0.5 hover:bg-[#37373d] cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {newFileOpen && (
                  <form onSubmit={handleCreateFile} className="px-2 pb-2">
                    <input
                      autoFocus
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      placeholder="main.py, app.cpp, index.html..."
                      className="w-full rounded bg-[#3c3c3c] border border-[#007fd4] px-2 py-1 text-xs text-white focus:outline-none"
                    />
                  </form>
                )}
                <div className="flex-1 overflow-y-auto px-1 pb-3 space-y-0.5">
                  {files.map((f) => {
                    const active = f.path === activePath;
                    return (
                      <div
                        key={f.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openFile(f.path)}
                        onKeyDown={(e) => e.key === 'Enter' && openFile(f.path)}
                        className={`group flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs ${
                          active ? 'bg-[#094771] text-white' : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#519aba]" />
                          <span className="truncate">{f.path}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteFile(f.path, e)}
                          className="hidden group-hover:block p-0.5 text-[#9ca3af] hover:text-rose-400 cursor-pointer"
                          aria-label={`Delete ${f.path}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}

                  {downloadsFiles.length > 0 && (
                    <div className="pt-3 px-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#519aba] pb-1 flex items-center gap-1">
                        <Download className="w-3 h-3" />
                        OS /Downloads
                      </p>
                      {downloadsFiles.slice(0, 10).map((dl) => (
                        <button
                          key={dl.id}
                          type="button"
                          onClick={() => {
                            if (/\.(exe|msi|dll)$/i.test(dl.name)) {
                              setInspectedExe({ file: dl, info: inspectWindowsExecutable(new Uint8Array(0), dl.name) });
                            } else {
                              createFileWithTemplate(`downloads/${dl.name}`, dl.content || '');
                            }
                          }}
                          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] hover:bg-[#2a2d2e] cursor-pointer"
                        >
                          <Cpu className="w-3 h-3 text-amber-400 shrink-0" />
                          <span className="truncate flex-1">{dl.name}</span>
                          <span className="text-[9px] text-[#858585]">{formatBytesCompact(dl.sizeBytes)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {state.notes.length > 0 && (
                    <div className="pt-3 px-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#858585] pb-1">
                        Notes Vault (Read-Only)
                      </p>
                      {state.notes.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => openFile(`note:${n.id}`)}
                          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] text-[#9ca3af] hover:bg-[#2a2d2e] cursor-pointer"
                        >
                          <FileText className="w-3 h-3 shrink-0" />
                          <span className="truncate">{n.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {activity === 'search' && (
              <div className="flex flex-col h-full p-2.5 gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">Search Workspace</p>
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find across all files..."
                  className="rounded bg-[#3c3c3c] border border-[#4a4a4a] px-2 py-1 text-xs text-white focus:border-[#007fd4] focus:outline-none"
                />
                <div className="flex-1 overflow-y-auto space-y-1">
                  {searchMatches.map((m, i) => (
                    <button
                      key={`${m.path}-${m.line}-${i}`}
                      type="button"
                      onClick={() => openFile(m.path)}
                      className="w-full rounded px-2 py-1.5 text-left hover:bg-[#2a2d2e] cursor-pointer"
                    >
                      <p className="text-[11px] font-semibold text-[#519aba] truncate">
                        {m.path}:{m.line}
                      </p>
                      <p className="text-[10px] text-[#cccccc] truncate font-mono">{m.text}</p>
                    </button>
                  ))}
                  {searchQuery && searchMatches.length === 0 && (
                    <p className="text-[11px] text-[#858585] px-1">No matches found.</p>
                  )}
                </div>
              </div>
            )}

            {activity === 'runtimes' && (
              <div className="flex flex-col h-full p-2.5 gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
                  Installed Runtimes ({CODE_RUNTIMES.length})
                </p>
                <div className="flex-1 overflow-y-auto space-y-1.5">
                  {CODE_RUNTIMES.map((rt: CodeRuntimeSpec) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => createFileWithTemplate(rt.defaultFilename, rt.starterCode)}
                      className="w-full rounded border border-[#3c3c3c] bg-[#2d2d2e] hover:border-[#007acc] p-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">{rt.label}</span>
                        <span className="text-[9px] font-mono text-[#3794ff]">{rt.badge}</span>
                      </div>
                      <p className="text-[10px] text-[#9ca3af] mt-0.5">
                        Click to open {rt.defaultFilename}
                      </p>
                    </button>
                  ))}
                  <div className="pt-2 border-t border-[#3c3c3c]">
                    <p className="text-[10px] uppercase font-semibold text-[#858585] pb-1">Quanta Templates</p>
                    {QUANTA_STARTER_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.filename}
                        type="button"
                        onClick={() => createFileWithTemplate(tpl.filename, tpl.code)}
                        className="w-full rounded px-2 py-1 text-left text-[11px] text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
                      >
                        {tpl.title}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activity === 'ai' && (
              <div className="flex flex-col h-full p-2.5 gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">AI Code Copilot</p>
                <form onSubmit={handleAskAi} className="space-y-1.5">
                  <textarea
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    rows={3}
                    placeholder="Ask AI to explain, debug, or optimize active file..."
                    className="w-full rounded bg-[#3c3c3c] border border-[#4a4a4a] p-2 text-xs text-white focus:border-[#007fd4] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={aiBusy}
                    className="w-full rounded bg-[#0e639c] hover:bg-[#1177bb] py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    {aiBusy ? 'Thinking...' : 'Ask AI'}
                  </button>
                </form>
                <div className="flex-1 overflow-y-auto rounded bg-[#1e1e1e] border border-[#3c3c3c] p-2 text-[11px] whitespace-pre-wrap leading-relaxed select-text">
                  {aiAnswer || 'AI responses for the active file appear here.'}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Editor Column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Open Tabs */}
          <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b border-[#2b2b2b] bg-[#252526] no-scrollbar">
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
                  onClick={() => setActivePath(p)}
                  className={`flex h-full shrink-0 items-center gap-2 border-r border-[#2b2b2b] px-3 text-xs cursor-pointer ${
                    active
                      ? 'bg-[#1e1e1e] text-white border-t border-t-[#007acc]'
                      : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#323233]'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#519aba]" />
                  <span>
                    {label}
                    {dirty ? ' ●' : ''}
                  </span>
                  <span
                    role="button"
                    aria-label={`Close ${label}`}
                    onClick={(e) => closeTab(p, e)}
                    className="rounded p-0.5 hover:bg-white/10"
                  >
                    <X className="w-3 h-3" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Breadcrumb Bar */}
          {activePath && (
            <div className="flex h-6 shrink-0 items-center justify-between border-b border-[#2b2b2b] bg-[#1e1e1e] px-3 text-[11px] text-[#9ca3af]">
              <span className="truncate font-mono">workspace › {activePath}</span>
              <span className="shrink-0">{activeRuntime?.label || monacoLanguage}</span>
            </div>
          )}

          {/* Monaco Editor */}
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div className="min-w-0 flex-1 h-full">
              {!activePath ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center p-6 text-xs text-[#858585]">
                  <p>Open a file or pick a language to start coding.</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {CODE_RUNTIMES.slice(0, 6).map((rt) => (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => createFileWithTemplate(rt.defaultFilename, rt.starterCode)}
                        className="rounded bg-[#2d2d2e] hover:bg-[#3c3c3c] border border-[#3c3c3c] px-3 py-1.5 text-white cursor-pointer"
                      >
                        {rt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <Editor
                  height="100%"
                  path={activePath}
                  language={monacoLanguage}
                  theme={editorTheme}
                  value={activeCode}
                  onChange={handleCodeChange}
                  onMount={(editor, monaco) => {
                    editor.onDidChangeCursorPosition((ev) => {
                      setCursorPos({ line: ev.position.lineNumber, col: ev.position.column });
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                      void runActiveFile();
                    });
                    editor.addCommand(monaco.KeyCode.F5, () => {
                      void runActiveFile();
                    });
                  }}
                  options={{
                    readOnly: isReadOnlyTab,
                    fontSize,
                    minimap: { enabled: minimapOn },
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    bracketPairColorization: { enabled: true },
                    tabSize: 2,
                    wordWrap: 'off',
                  }}
                />
              )}
            </div>

            {inspectedExe && (
              <div className="w-72 shrink-0 border-l border-[#2b2b2b] bg-[#252526] p-3 text-xs overflow-y-auto space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300">EXE PE Inspector</span>
                  <button type="button" onClick={() => setInspectedExe(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="font-mono text-white break-all">{inspectedExe.file.name}</p>
                <p className="text-[11px] text-[#9ca3af]">{inspectedExe.info.wineCommand}</p>
              </div>
            )}
          </div>

          {/* Bottom Panel */}
          {panelOpen && (
            <div className="flex h-52 shrink-0 flex-col border-t border-[#2b2b2b] bg-[#1e1e1e]">
              <div className="flex items-center justify-between border-b border-[#2b2b2b] px-3 h-8 shrink-0">
                <div className="flex items-center gap-4 text-[11px] uppercase tracking-wider font-medium">
                  {(
                    [
                      ['output', 'Output'],
                      ['terminal', 'Terminal'],
                      ['problems', `Problems${problems.length ? ` (${problems.length})` : ''}`],
                      ['stdin', 'Input (stdin)'],
                      ['preview', 'Preview'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setBottomTab(id)}
                      className={`h-8 border-b-2 transition cursor-pointer ${
                        bottomTab === id
                          ? 'border-[#007acc] text-white'
                          : 'border-transparent text-[#858585] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[#858585]">
                  {lastExecMs !== null && <span>{lastExecMs} ms</span>}
                  <button
                    type="button"
                    onClick={() => setOutputLines([])}
                    title="Clear output"
                    className="hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setPanelOpen(false)} className="hover:text-white cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {bottomTab === 'output' && (
                  <div className="h-full overflow-y-auto p-3 font-mono text-xs whitespace-pre-wrap select-text space-y-1">
                    {outputLines.map((l, idx) => (
                      <div
                        key={idx}
                        className={
                          l.tone === 'stderr' || l.tone === 'error'
                            ? 'text-rose-400'
                            : l.tone === 'success'
                            ? 'text-emerald-400'
                            : l.tone === 'info'
                            ? 'text-[#3794ff]'
                            : 'text-[#e5e7eb]'
                        }
                      >
                        {l.text}
                      </div>
                    ))}
                  </div>
                )}

                {bottomTab === 'terminal' && (
                  <div className="flex h-full flex-col">
                    <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px] space-y-0.5 select-text">
                      {termLines.map((l) => (
                        <div
                          key={l.id}
                          className={
                            l.tone === 'error'
                              ? 'text-rose-400'
                              : l.tone === 'success'
                              ? 'text-emerald-400'
                              : l.tone === 'accent'
                              ? 'text-[#3794ff]'
                              : l.tone === 'muted'
                              ? 'text-[#6e7681]'
                              : 'text-[#e5e7eb]'
                          }
                        >
                          {l.text}
                        </div>
                      ))}
                      <div ref={termEndRef} />
                    </div>
                    <form onSubmit={handleRunTerminal} className="flex items-center gap-2 border-t border-[#2b2b2b] px-3 py-1">
                      <span className="font-mono text-xs text-[#3794ff]">$</span>
                      <input
                        value={termInput}
                        onChange={(e) => setTermInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp' && termHistory.length) {
                            e.preventDefault();
                            const idx = Math.min(termHistory.length - 1, historyIdx + 1);
                            setHistoryIdx(idx);
                            setTermInput(termHistory[idx]);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            if (historyIdx <= 0) { setHistoryIdx(-1); setTermInput(''); }
                            else { setHistoryIdx(historyIdx - 1); setTermInput(termHistory[historyIdx - 1]); }
                          } else if (e.key === 'Tab') {
                            e.preventDefault();
                            const match = TERMINAL_COMMANDS.find((c) => c.startsWith(termInput.trim().toLowerCase()));
                            if (match) setTermInput(`${match} `);
                          }
                        }}
                        disabled={termBusy}
                        placeholder="run main.py | ls | ss run hello_app.ss | help"
                        className="flex-1 bg-transparent font-mono text-xs text-white focus:outline-none"
                      />
                    </form>
                  </div>
                )}

                {bottomTab === 'problems' && (
                  <div className="h-full overflow-y-auto p-3 text-xs space-y-1.5">
                    {problems.length === 0 ? (
                      <p className="text-[#858585]">No problems detected in workspace.</p>
                    ) : (
                      problems.map((p, idx) => (
                        <div key={idx} className="rounded bg-rose-500/10 border border-rose-500/25 px-3 py-1.5 text-rose-300 font-mono">
                          {p.file}:{p.line} — {p.message}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {bottomTab === 'stdin' && (
                  <textarea
                    value={stdinText}
                    onChange={(e) => setStdinText(e.target.value)}
                    placeholder="Enter standard input (stdin) passed to your program when you click Run..."
                    className="h-full w-full resize-none bg-[#1e1e1e] p-3 font-mono text-xs text-white focus:outline-none"
                  />
                )}

                {bottomTab === 'preview' && (
                  <div className="h-full w-full overflow-hidden">
                    {activeFile?.path.endsWith('.qnt') ? (
                      <QuantaRunnerPanel key={`qnt-${previewRevision}`} source={activeCode} title={basenameOf(activeFile.path)} />
                    ) : activeFile?.path.endsWith('.ss') ? (
                      <ScholarScriptRunner
                        key={`ss-${previewRevision}`}
                        source={activeCode}
                        title={basenameOf(activeFile.path)}
                        compact
                        onSaveNote={onSaveSsNote}
                        notesPreview={state.notes.map((n) => ({ title: n.title, subject: n.subject, topic: n.topic }))}
                      />
                    ) : (
                      <iframe
                        ref={iframeRef}
                        key={`iframe-${previewRevision}`}
                        title="Scholar Code Sandbox Preview"
                        sandbox="allow-scripts"
                        srcDoc={previewHtml}
                        className="h-full w-full border-0 bg-white"
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hidden sandbox iframe for offline JS/TS runs when Output tab is active */}
      {bottomTab !== 'preview' && previewHtml && (
        <iframe
          key={`hidden-${previewRevision}`}
          title="JS Sandbox"
          sandbox="allow-scripts"
          srcDoc={previewHtml}
          className="hidden"
        />
      )}

      {/* VS Code Blue Status Bar */}
      <footer className="flex h-6 shrink-0 items-center justify-between bg-[#007acc] px-3 text-[11px] text-white">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <GitBranch className="w-3 h-3" />
            main
          </span>
          <span>⊗ {problems.length}</span>
          {lastExitCode !== null && (
            <span className={lastExitCode === 0 ? 'text-emerald-200' : 'text-amber-200'}>
              exit {lastExitCode}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
          <span className="hidden sm:inline">UTF-8</span>
          <span className="font-semibold">{activeRuntime?.label || monacoLanguage}</span>
        </div>
      </footer>

      {/* Command Palette Overlay */}
      {commandOpen && (
        <div
          onClick={() => setCommandOpen(false)}
          className="fixed inset-0 z-[150] flex items-start justify-center bg-black/45 pt-16 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-[#454545] bg-[#252526] shadow-2xl overflow-hidden"
          >
            <input
              autoFocus
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              placeholder="Type a command or language..."
              className="w-full border-b border-[#3c3c3c] bg-[#3c3c3c] px-4 py-2.5 text-xs text-white focus:outline-none"
            />
            <div className="max-h-72 overflow-y-auto p-1">
              {commands.map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => {
                    setCommandOpen(false);
                    setCommandQuery('');
                    cmd.action();
                  }}
                  className="w-full rounded px-3 py-2 text-left text-xs text-[#e5e7eb] hover:bg-[#094771] cursor-pointer"
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
