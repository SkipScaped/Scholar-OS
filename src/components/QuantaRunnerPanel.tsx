import React, { useMemo, useState } from 'react';
import { AlertCircle, Play, RefreshCw } from 'lucide-react';
import { runQuanta, type QuantaPlot, type QuantaRunResult } from '../utils/quantaLang';

export const QuantaPlotSvg: React.FC<{ plot: QuantaPlot }> = ({ plot }) => {
  const geometry = useMemo(() => {
    const pts = plot.points.filter(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
    );
    if (pts.length === 0) return null;
    const width = 420;
    const height = 180;
    const padL = 44;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const toX = (x: number) => padL + ((x - minX) / spanX) * plotW;
    const toY = (y: number) => padT + plotH - ((y - minY) / spanY) * plotH;

    const polyline = pts.map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');
    const area = `${padL},${padT + plotH} ${polyline} ${(padL + plotW).toFixed(1)},${padT + plotH}`;
    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minX,
      maxX,
      minY,
      maxY,
      polyline,
      area,
      count: pts.length,
    };
  }, [plot]);

  if (!geometry) {
    return (
      <div className="rounded-lg border border-white/10 bg-slate-950/70 p-3 text-[11px] text-slate-400">
        {plot.title}: no finite points to render.
      </div>
    );
  }

  const fmt = (n: number) => {
    if (Math.abs(n) >= 1000 || (Math.abs(n) > 0 && Math.abs(n) < 0.01)) return n.toExponential(1);
    return Number(n.toFixed(2)).toString();
  };

  return (
    <div className="rounded-xl border border-sky-400/20 bg-slate-950/85 p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-sky-200 truncate">{plot.title || 'Quanta Plot'}</span>
        <span className="font-mono text-[10px] text-slate-400 shrink-0">{geometry.count} pts</span>
      </div>
      <svg
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={plot.title || 'Quanta plot'}
      >
        <line
          x1={geometry.padL}
          y1={geometry.padT}
          x2={geometry.padL}
          y2={geometry.padT + geometry.plotH}
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="1"
        />
        <line
          x1={geometry.padL}
          y1={geometry.padT + geometry.plotH}
          x2={geometry.padL + geometry.plotW}
          y2={geometry.padT + geometry.plotH}
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="1"
        />
        <polygon points={geometry.area} fill="rgba(56,189,248,0.14)" />
        <polyline
          points={geometry.polyline}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <text x={geometry.padL - 6} y={geometry.padT + 4} textAnchor="end" fontSize="9" fill="#94a3b8">
          {fmt(geometry.maxY)}
        </text>
        <text x={geometry.padL - 6} y={geometry.padT + geometry.plotH} textAnchor="end" fontSize="9" fill="#94a3b8">
          {fmt(geometry.minY)}
        </text>
        <text x={geometry.padL} y={geometry.height - 8} textAnchor="start" fontSize="9" fill="#94a3b8">
          {fmt(geometry.minX)}
        </text>
        <text x={geometry.padL + geometry.plotW} y={geometry.height - 8} textAnchor="end" fontSize="9" fill="#94a3b8">
          {fmt(geometry.maxX)}
        </text>
      </svg>
    </div>
  );
};

interface QuantaRunnerPanelProps {
  source: string;
  title?: string;
}

export const QuantaRunnerPanel: React.FC<QuantaRunnerPanelProps> = ({ source, title }) => {
  const [runNonce, setRunNonce] = useState(0);
  const result: QuantaRunResult = useMemo(() => {
    void runNonce;
    return runQuanta(source);
  }, [source, runNonce]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#060a13] text-slate-100">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 bg-slate-950/75">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-white truncate">{title || 'Quanta Runner (.qnt)'}</h3>
          <p className="text-[10px] text-slate-400">
            Quanta sandbox · {result.steps.toLocaleString()} steps · {result.elapsedMs.toFixed(1)} ms
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRunNonce((n) => n + 1)}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer shrink-0"
        >
          {runNonce > 0 ? <RefreshCw className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          Re-run
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {!result.ok && result.error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Line {result.error.line}:{result.error.col} — {result.error.message}
            </span>
          </div>
        )}
        <div className="rounded-xl border border-white/10 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-emerald-200 space-y-1">
          {result.output.length === 0 ? (
            <span className="text-slate-500">(No output emitted. Use emit(...) to print values.)</span>
          ) : (
            result.output.map((line, i) => (
              <div key={i} className="whitespace-pre-wrap break-words">
                {line}
              </div>
            ))
          )}
        </div>
        {result.plots.length > 0 && (
          <div className="space-y-3">
            {result.plots.map((plot, i) => (
              <QuantaPlotSvg key={`${plot.title}-${i}`} plot={plot} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
