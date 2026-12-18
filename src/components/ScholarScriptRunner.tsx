import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Terminal as TerminalIcon } from 'lucide-react';
import {
  runScholarScript,
  triggerScholarScriptHandler,
  type SsCanvasCmd,
  type SsLogEntry,
  type SsPermission,
  type SsRunResult,
  type SsSavedNoteRequest,
  type SsUiNode,
  type SsValue,
} from '../utils/scholarScript';
import { Button } from './ui/button';

interface ScholarScriptRunnerProps {
  source: string;
  appId?: string;
  title?: string;
  permissions?: SsPermission[];
  savedState?: Record<string, SsValue>;
  onStateChange?: (next: Record<string, SsValue>) => void;
  onSaveNote?: (note: SsSavedNoteRequest) => void;
  notesPreview?: Array<{ title: string; subject: string; topic: string }>;
  compact?: boolean;
}

const SsCanvasView: React.FC<{ width: number; height: number; commands: SsCanvasCmd[] }> = ({
  width,
  height,
  commands,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const w = Math.max(80, Math.min(720, Math.round(width || 320)));
  const h = Math.max(60, Math.min(480, Math.round(height || 180)));

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    for (const cmd of commands) {
      if (cmd.op === 'clear') {
        ctx.fillStyle = cmd.color || '#020617';
        ctx.fillRect(0, 0, w, h);
      } else if (cmd.op === 'rect') {
        ctx.beginPath();
        if (cmd.radius && cmd.radius > 0) {
          ctx.roundRect(cmd.x, cmd.y, cmd.w, cmd.h, cmd.radius);
        } else {
          ctx.rect(cmd.x, cmd.y, cmd.w, cmd.h);
        }
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.lineWidth ?? 1.5;
          ctx.stroke();
        }
      } else if (cmd.op === 'circle') {
        ctx.beginPath();
        ctx.arc(cmd.x, cmd.y, Math.max(0.5, cmd.r), 0, Math.PI * 2);
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.lineWidth ?? 1.5;
          ctx.stroke();
        }
      } else if (cmd.op === 'line') {
        ctx.beginPath();
        ctx.moveTo(cmd.x1, cmd.y1);
        ctx.lineTo(cmd.x2, cmd.y2);
        ctx.strokeStyle = cmd.stroke || '#38bdf8';
        ctx.lineWidth = cmd.lineWidth ?? 1.5;
        ctx.stroke();
      } else if (cmd.op === 'text') {
        ctx.fillStyle = cmd.color || '#f8fafc';
        ctx.font = `${Math.max(9, Math.min(40, cmd.size ?? 12))}px "DM Sans", sans-serif`;
        ctx.textAlign = cmd.align ?? 'left';
        ctx.fillText(cmd.text, cmd.x, cmd.y);
      }
    }
  }, [w, h, commands]);

  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      className="max-w-full rounded-lg border border-white/10 bg-slate-950"
    />
  );
};

export const ScholarScriptRunner: React.FC<ScholarScriptRunnerProps> = ({
  source,
  appId,
  title,
  permissions = ['storage', 'canvas', 'notes'],
  savedState,
  onStateChange,
  onSaveNote,
  notesPreview = [],
  compact = false,
}) => {
  const [localState, setLocalState] = useState<Record<string, SsValue>>(() => savedState ?? {});
  const [extraLogs, setExtraLogs] = useState<SsLogEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [showConsole, setShowConsole] = useState(false);

  const prevAppIdRef = useRef(appId);
  useEffect(() => {
    if (prevAppIdRef.current !== appId) {
      prevAppIdRef.current = appId;
      setLocalState(savedState ?? {});
      setExtraLogs([]);
      setToast(null);
    }
  }, [appId, savedState]);

  const effectiveState = savedState && onStateChange ? savedState : localState;

  const commitState = (next: Record<string, SsValue>) => {
    setLocalState(next);
    if (permissions.includes('storage')) {
      onStateChange?.(next);
    }
  };

  const result: SsRunResult = useMemo(
    () =>
      runScholarScript(source, {
        initialState: effectiveState,
        permissions,
        notesPreview,
      }),
    [source, effectiveState, permissions, notesPreview],
  );

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleTrigger = (handlerId: string) => {
    const next = triggerScholarScriptHandler(source, handlerId, effectiveState, {
      permissions,
      notesPreview,
    });
    commitState(next.state);
    if (next.logs.length > 0) {
      setExtraLogs((prev) => [...prev.slice(-40), ...next.logs].slice(-80));
    }
    if (next.toasts.length > 0) {
      setToast(next.toasts[next.toasts.length - 1]);
    }
    if (next.savedNotes.length > 0 && onSaveNote && permissions.includes('notes')) {
      next.savedNotes.forEach((n) => onSaveNote(n));
    }
  };

  const updateKey = (key: string, value: SsValue) => {
    commitState({ ...effectiveState, [key]: value });
  };

  const handleReset = () => {
    commitState({});
    setExtraLogs([]);
    setToast('App state reset');
  };

  const renderNode = (node: SsUiNode, key: string): React.ReactNode => {
    switch (node.kind) {
      case 'panel':
        return (
          <section key={key} className="rounded-xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
            {(node.title || node.subtitle) && (
              <div>
                {node.title && <h3 className="font-display text-base font-semibold text-white">{node.title}</h3>}
                {node.subtitle && <p className="text-xs text-slate-400">{node.subtitle}</p>}
              </div>
            )}
            <div className="space-y-3">
              {node.children.map((ch, idx) => renderNode(ch, `${key}-${idx}`))}
            </div>
          </section>
        );
      case 'row':
        return (
          <div key={key} className="flex flex-wrap items-center gap-2.5">
            {node.children.map((ch, idx) => renderNode(ch, `${key}-${idx}`))}
          </div>
        );
      case 'heading':
        if (node.level === 1) return <h1 key={key} className="font-display text-xl font-bold text-white">{node.text}</h1>;
        if (node.level === 3) return <h3 key={key} className="text-sm font-semibold text-slate-100">{node.text}</h3>;
        return <h2 key={key} className="font-display text-base font-semibold text-white">{node.text}</h2>;
      case 'text': {
        const toneCls =
          node.tone === 'muted'
            ? 'text-slate-400'
            : node.tone === 'accent'
            ? 'text-sky-300'
            : node.tone === 'success'
            ? 'text-emerald-300'
            : node.tone === 'danger'
            ? 'text-rose-300'
            : 'text-slate-200';
        return <p key={key} className={`text-sm leading-relaxed whitespace-pre-wrap ${toneCls}`}>{node.text}</p>;
      }
      case 'badge': {
        const toneCls =
          node.tone === 'accent'
            ? 'text-sky-300'
            : node.tone === 'success'
            ? 'text-emerald-300'
            : node.tone === 'warning'
            ? 'text-amber-300'
            : node.tone === 'danger'
            ? 'text-rose-300'
            : 'text-slate-300';
        return <span key={key} className={`text-xs font-medium uppercase tracking-wider ${toneCls}`}>{node.text}</span>;
      }
      case 'metric':
        return (
          <div key={key} className="min-w-[110px] flex-1 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2">
            <div className="text-[11px] text-slate-400">{node.label}</div>
            <div className="mt-0.5 font-display text-lg font-semibold text-white tabular-nums">{node.value}</div>
            {node.hint && <div className="text-[10px] text-slate-500">{node.hint}</div>}
          </div>
        );
      case 'input':
        return (
          <label key={key} className="block space-y-1 text-xs">
            {node.label && <span className="text-slate-300">{node.label}</span>}
            <input
              type={node.inputType === 'number' ? 'number' : 'text'}
              value={String(effectiveState[node.stateKey] ?? node.value ?? '')}
              placeholder={node.placeholder}
              onChange={(e) =>
                updateKey(
                  node.stateKey,
                  node.inputType === 'number' ? Number(e.target.value) : e.target.value,
                )
              }
              className="w-full rounded-lg border border-white/15 bg-slate-950/75 px-3 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </label>
        );
      case 'textarea':
        return (
          <label key={key} className="block space-y-1 text-xs">
            {node.label && <span className="text-slate-300">{node.label}</span>}
            <textarea
              rows={node.rows ?? 3}
              value={String(effectiveState[node.stateKey] ?? node.value ?? '')}
              placeholder={node.placeholder}
              onChange={(e) => updateKey(node.stateKey, e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-slate-950/75 px-3 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </label>
        );
      case 'select':
        return (
          <label key={key} className="block space-y-1 text-xs">
            {node.label && <span className="text-slate-300">{node.label}</span>}
            <select
              value={String(effectiveState[node.stateKey] ?? node.value ?? node.options[0] ?? '')}
              onChange={(e) => updateKey(node.stateKey, e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-slate-950/90 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            >
              {node.options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        );
      case 'slider': {
        const val = Number(effectiveState[node.stateKey] ?? node.value ?? node.min);
        return (
          <label key={key} className="block space-y-1 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>{node.label || node.stateKey}</span>
              <span className="font-mono tabular-nums text-sky-300">{val}</span>
            </div>
            <input
              type="range"
              min={node.min}
              max={node.max}
              step={node.step || 1}
              value={val}
              onChange={(e) => updateKey(node.stateKey, Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </label>
        );
      }
      case 'button': {
        const variant =
          node.variant === 'danger'
            ? 'destructive'
            : node.variant === 'outline'
            ? 'outline'
            : node.variant === 'secondary'
            ? 'secondary'
            : 'default';
        return (
          <Button
            key={key}
            size="sm"
            variant={variant}
            onClick={() => handleTrigger(node.handlerId)}
          >
            {node.label}
          </Button>
        );
      }
      case 'progress': {
        const pct = Math.max(0, Math.min(100, (node.value / Math.max(1, node.max)) * 100));
        return (
          <div key={key} className="space-y-1">
            {node.label && (
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>{node.label}</span>
                <span className="tabular-nums">{Math.round(pct)}%</span>
              </div>
            )}
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-sky-400 transition-all duration-150" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      }
      case 'divider':
        return <hr key={key} className="border-white/10" />;
      case 'canvas':
        return <SsCanvasView key={key} width={node.width} height={node.height} commands={node.commands} />;
    }
  };

  const mergedLogs = extraLogs.length > 0 ? extraLogs : result.logs;
  const headingTitle = result.windowTitle || title || 'ScholarScript App';

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-950/35">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/50 px-3.5 py-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-white">{headingTitle}</div>
          {!compact && (
            <div className="text-[10px] text-slate-400">
              Permissions: {permissions.length > 0 ? permissions.join(', ') : 'none'} · {result.stepsUsed} steps
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={showConsole ? 'secondary' : 'ghost'}
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => setShowConsole((s) => !s)}
          >
            <TerminalIcon className="h-3 w-3" />
            Console ({mergedLogs.length})
          </Button>
          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={handleReset} aria-label="Reset app state">
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {toast && (
        <div className="border-b border-emerald-400/25 bg-emerald-500/15 px-3.5 py-1.5 text-xs text-emerald-200">
          {toast}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto p-4 space-y-3">
        {!result.ok && result.error && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            <div className="font-semibold">
              ScholarScript error (line {result.error.line}, col {result.error.col})
            </div>
            <div className="mt-1 font-mono">{result.error.message}</div>
          </div>
        )}

        {result.ui.length === 0 && result.ok ? (
          <div className="rounded-xl border border-white/10 bg-slate-900/40 p-5 text-xs text-slate-400">
            Script executed cleanly with no UI nodes. Open the Console drawer to inspect printed output.
          </div>
        ) : (
          result.ui.map((node, idx) => renderNode(node, `root-${idx}`))
        )}
      </div>

      {showConsole && (
        <div className="max-h-36 overflow-auto border-t border-white/10 bg-slate-950/85 p-3 font-mono text-[11px] space-y-1">
          {mergedLogs.length === 0 ? (
            <div className="text-slate-500">No console output yet.</div>
          ) : (
            mergedLogs.map((l, i) => (
              <div
                key={i}
                className={
                  l.tone === 'error'
                    ? 'text-rose-300'
                    : l.tone === 'warn'
                    ? 'text-amber-300'
                    : l.tone === 'system'
                    ? 'text-sky-300'
                    : 'text-slate-200'
                }
              >
                {l.text}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
