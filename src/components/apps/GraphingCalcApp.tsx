import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { evaluateMathExpression, sampleGraphPoints } from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';

interface ExpressionRow {
  id: string;
  expr: string;
  color: string;
  visible: boolean;
}

const CURVE_COLORS = ['#0284c7', '#e11d48', '#10b981', '#d97706', '#8b5cf6', '#06b6d4'];

const PRESETS: Array<{ label: string; rows: Array<{ expr: string }> }> = [
  { label: 'Quadratic', rows: [{ expr: 'y = a*x^2 + b*x + c' }, { expr: 'y = 2*x + 1' }] },
  { label: 'Trig Waves', rows: [{ expr: 'y = a*sin(x) + c' }, { expr: 'y = cos(x)' }] },
  { label: 'Reciprocal', rows: [{ expr: 'y = a/x' }, { expr: 'y = x' }] },
  { label: 'Exponential', rows: [{ expr: 'y = 2^x' }, { expr: 'y = ln(x)' }] },
  { label: 'Kinematics', rows: [{ expr: 'y = 12*x - 4.9*x^2' }] },
];

const KEYPAD_BUTTONS = ['x', '^2', '^(', 'sqrt(', 'sin(', 'cos(', 'tan(', 'abs(', 'ln(', 'pi', '(', ')'];

function pickGridStep(span: number): number {
  const raw = span / 8;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, raw))));
  const norm = raw / pow;
  if (norm < 1.5) return 1 * pow;
  if (norm < 3.5) return 2 * pow;
  if (norm < 7.5) return 5 * pow;
  return 10 * pow;
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v) >= 1000 || Math.abs(v) < 0.01) return v.toExponential(1);
  return Number(v.toFixed(2)).toString();
}

export const GraphingCalcApp: React.FC = () => {
  const [rows, setRows] = useState<ExpressionRow[]>([
    { id: 'eq-1', expr: 'y = a*x^2 + b*x + c', color: CURVE_COLORS[0], visible: true },
    { id: 'eq-2', expr: 'y = 2*x + 1', color: CURVE_COLORS[1], visible: true },
  ]);
  const [activeRowId, setActiveRowId] = useState<string>('eq-1');

  // Desmos parameter sliders
  const [params, setParams] = useState<{ a: number; b: number; c: number; m: number }>({
    a: 1,
    b: 0,
    c: -2,
    m: 1,
  });

  // Viewport coordinates
  const [view, setView] = useState({ cx: 0, cy: 0, scale: 42 }); // px per unit
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);

  // Built-in Scientific Evaluator strip
  const [sciInput, setSciInput] = useState('sin(pi / 6) + sqrt(144)');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origCx: number; origCy: number } | null>(null);

  const usedParams = useMemo(() => {
    const joined = rows.map((r) => r.expr).join(' ');
    return (['a', 'b', 'c', 'm'] as const).filter((p) =>
      new RegExp(`(^|[^a-zA-Z])${p}([^a-zA-Z]|$)`).test(joined),
    );
  }, [rows]);

  const evaluatedRows = useMemo(() => {
    return rows.map((r) => {
      const test = evaluateMathExpression(r.expr, { ...params, x: hoverWorld?.x ?? 1 });
      return {
        ...r,
        error: 'error' in test ? test.error : null,
        traceY: 'value' in test && Number.isFinite(test.value) ? test.value : null,
      };
    });
  }, [rows, params, hoverWorld]);

  const sciResult = useMemo(() => evaluateMathExpression(sciInput, params), [sciInput, params]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const draw = () => {
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 260);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Clean white/dark scientific plane
      const isDark = document.documentElement.classList.contains('dark');
      ctx.fillStyle = isDark ? '#0b1220' : '#ffffff';
      ctx.fillRect(0, 0, w, h);

      const toScreenX = (wx: number) => w / 2 + (wx - view.cx) * view.scale;
      const toScreenY = (wy: number) => h / 2 - (wy - view.cy) * view.scale;

      const xMin = view.cx - w / (2 * view.scale);
      const xMax = view.cx + w / (2 * view.scale);
      const yMin = view.cy - h / (2 * view.scale);
      const yMax = view.cy + h / (2 * view.scale);

      const step = pickGridStep(xMax - xMin);
      const minorStep = step / 4;

      // Minor gridlines
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = Math.floor(xMin / minorStep) * minorStep; gx <= xMax; gx += minorStep) {
        const sx = toScreenX(gx);
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
        ctx.stroke();
      }
      for (let gy = Math.floor(yMin / minorStep) * minorStep; gy <= yMax; gy += minorStep) {
        const sy = toScreenY(gy);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
        ctx.stroke();
      }

      // Major gridlines
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.14)';
      for (let gx = Math.floor(xMin / step) * step; gx <= xMax; gx += step) {
        const sx = toScreenX(gx);
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
        ctx.stroke();
      }
      for (let gy = Math.floor(yMin / step) * step; gy <= yMax; gy += step) {
        const sy = toScreenY(gy);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
        ctx.stroke();
      }

      // Axes
      const originX = toScreenX(0);
      const originY = toScreenY(0);
      ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.65)' : 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 1.6;
      if (originX >= 0 && originX <= w) {
        ctx.beginPath();
        ctx.moveTo(originX, 0);
        ctx.lineTo(originX, h);
        ctx.stroke();
      }
      if (originY >= 0 && originY <= h) {
        ctx.beginPath();
        ctx.moveTo(0, originY);
        ctx.lineTo(w, originY);
        ctx.stroke();
      }

      // Axis labels
      ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
      ctx.font = '11px "JetBrains Mono", monospace';
      for (let gx = Math.floor(xMin / step) * step; gx <= xMax; gx += step) {
        if (Math.abs(gx) < step * 0.1) continue;
        const sx = toScreenX(gx);
        const ly = Math.max(14, Math.min(h - 6, originY + 14));
        ctx.fillText(formatTick(gx), sx + 3, ly);
      }
      for (let gy = Math.floor(yMin / step) * step; gy <= yMax; gy += step) {
        if (Math.abs(gy) < step * 0.1) continue;
        const sy = toScreenY(gy);
        const lx = Math.max(6, Math.min(w - 38, originX + 6));
        ctx.fillText(formatTick(gy), lx, sy - 3);
      }

      // Plot expressions
      for (const row of rows) {
        if (!row.visible) continue;
        const pts = sampleGraphPoints(row.expr, xMin, xMax, 420, params);
        ctx.strokeStyle = row.color;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        let drawing = false;
        let prevY: number | null = null;
        for (const p of pts) {
          if (p.y === null || (prevY !== null && Math.abs(p.y - prevY) > (yMax - yMin) * 1.4)) {
            drawing = false;
            prevY = p.y;
            continue;
          }
          const sx = toScreenX(p.x);
          const sy = toScreenY(p.y);
          if (!drawing) {
            ctx.moveTo(sx, sy);
            drawing = true;
          } else {
            ctx.lineTo(sx, sy);
          }
          prevY = p.y;
        }
        ctx.stroke();
      }

      // Hover trace crosshair + active curve point
      if (hoverWorld) {
        const hx = toScreenX(hoverWorld.x);
        ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.35)' : 'rgba(2, 132, 199, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, h);
        ctx.stroke();
        ctx.setLineDash([]);

        const active = rows.find((r) => r.id === activeRowId && r.visible) ?? rows.find((r) => r.visible);
        if (active) {
          const val = evaluateMathExpression(active.expr, { ...params, x: hoverWorld.x });
          if ('value' in val && Number.isFinite(val.value)) {
            const py = toScreenY(val.value);
            if (py >= -10 && py <= h + 10) {
              ctx.fillStyle = active.color;
              ctx.beginPath();
              ctx.arc(hx, py, 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.5;
              ctx.stroke();

              const label = `(${hoverWorld.x.toFixed(2)}, ${val.value.toFixed(2)})`;
              ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)';
              ctx.fillRect(Math.min(w - 135, hx + 10), Math.max(8, py - 24), 124, 20);
              ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
              ctx.font = '11px "JetBrains Mono", monospace';
              ctx.fillText(label, Math.min(w - 129, hx + 15), Math.max(22, py - 10));
            }
          }
        }
      }

      ctx.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [rows, params, view, hoverWorld, activeRowId]);

  const handleAddRow = () => {
    soundFx.playDockTap();
    const id = `eq-${Date.now()}`;
    const color = CURVE_COLORS[rows.length % CURVE_COLORS.length];
    setRows((prev) => [...prev, { id, expr: 'y = x', color, visible: true }]);
    setActiveRowId(id);
  };

  const insertToken = (tok: string) => {
    soundFx.playDockTap();
    setRows((prev) =>
      prev.map((r) => (r.id === activeRowId ? { ...r, expr: `${r.expr}${tok}` } : r)),
    );
  };

  return (
    <div className="p-4 h-full flex flex-col gap-3 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2.5 shrink-0">
        <div>
          <h3 className="text-base font-bold tracking-tight">Desmos-Style Graphing & Scientific Calculator</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Plot multiple equations, drag sliders (a, b, c, m), pan/zoom plane & evaluate 4024 expressions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                const created = preset.rows.map((r, i) => ({
                  id: `eq-${Date.now()}-${i}`,
                  expr: r.expr,
                  color: CURVE_COLORS[i % CURVE_COLORS.length],
                  visible: true,
                }));
                setRows(created);
                setActiveRowId(created[0].id);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-600 hover:text-white text-xs font-medium cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-[380px]">
        {/* Left Expression & Scientific Calculator Column */}
        <div className="lg:col-span-5 flex flex-col gap-2 overflow-auto pr-1">
          <div className="space-y-1.5 max-h-[164px] overflow-y-auto pr-0.5">
            {evaluatedRows.map((row) => (
              <div
                key={row.id}
                onClick={() => setActiveRowId(row.id)}
                className={`rounded-xl border p-2 space-y-1 transition ${
                  activeRowId === row.id
                    ? 'border-sky-500/70 bg-white/80 dark:bg-slate-900/75'
                    : 'border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={row.visible ? 'Hide curve' : 'Show curve'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, visible: !x.visible } : x)),
                      );
                    }}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0 cursor-pointer"
                    style={{ backgroundColor: row.visible ? row.color : '#64748b' }}
                  >
                    {row.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <input
                    value={row.expr}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, expr: e.target.value } : x)),
                      )
                    }
                    aria-label="Graph equation expression"
                    className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/90 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono"
                  />
                  {rows.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove equation"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRows((prev) => prev.filter((x) => x.id !== row.id));
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {row.error ? (
                  <p className="text-[11px] text-rose-500 pl-8">{row.error}</p>
                ) : (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-8">
                    f({(hoverWorld?.x ?? 1).toFixed(2)}) = {row.traceY !== null ? row.traceY.toFixed(3) : 'undef'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Expression y = f(x)
          </button>

          {/* Parameter Sliders */}
          {usedParams.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-2.5 space-y-1.5 text-xs shrink-0">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Interactive Sliders</p>
              {usedParams.map((pKey) => (
                <label key={pKey} className="flex items-center gap-2">
                  <span className="font-mono font-semibold w-20 whitespace-nowrap">
                    {pKey} = {params[pKey].toFixed(1)}
                  </span>
                  <input
                    type="range"
                    min={-10}
                    max={10}
                    step={0.1}
                    value={params[pKey]}
                    onChange={(e) => setParams((prev) => ({ ...prev, [pKey]: Number(e.target.value) }))}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          )}

          {/* Quick Scientific Keypad & Evaluator */}
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-2.5 space-y-1.5 text-xs shrink-0">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Keypad & Scientific Evaluator</p>
            <div className="flex flex-wrap gap-1">
              {KEYPAD_BUTTONS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => insertToken(tok)}
                  className="px-2 py-0.5 rounded-md bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20 font-mono text-[11px] cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>
            <div className="pt-0.5 flex items-center gap-2">
              <input
                value={sciInput}
                onChange={(e) => setSciInput(e.target.value)}
                aria-label="Scientific expression calculator"
                placeholder="Evaluate e.g. sqrt(3^2 + 4^2) or sin(pi/4)"
                className="flex-1 min-w-0 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/85 dark:bg-slate-800 px-2.5 py-1 font-mono text-xs"
              />
              <p className="font-mono text-sky-700 dark:text-sky-300 font-semibold whitespace-nowrap">
                {'error' in sciResult ? sciResult.error : `= ${Number(sciResult.value.toPrecision(8))}`}
              </p>
            </div>
          </div>
        </div>

        {/* Right Interactive Graph Plane */}
        <div className="lg:col-span-7 relative rounded-xl border border-slate-200/80 dark:border-white/15 overflow-hidden flex flex-col min-h-[320px]">
          <div ref={containerRef} className="relative flex-1 w-full h-full">
            <canvas
              ref={canvasRef}
              data-testid="desmos-canvas"
              className="w-full h-full block cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                dragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origCx: view.cx,
                  origCy: view.cy,
                };
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const sx = e.clientX - rect.left;
                const sy = e.clientY - rect.top;
                if (dragRef.current) {
                  const dx = (e.clientX - dragRef.current.startX) / view.scale;
                  const dy = (e.clientY - dragRef.current.startY) / view.scale;
                  setView((v) => ({
                    ...v,
                    cx: dragRef.current!.origCx - dx,
                    cy: dragRef.current!.origCy + dy,
                  }));
                } else {
                  const wx = view.cx + (sx - rect.width / 2) / view.scale;
                  const wy = view.cy - (sy - rect.height / 2) / view.scale;
                  setHoverWorld({ x: wx, y: wy });
                }
              }}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerLeave={() => {
                dragRef.current = null;
                setHoverWorld(null);
              }}
              onWheel={(e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.15 : 0.87;
                setView((v) => ({
                  ...v,
                  scale: Math.max(8, Math.min(240, v.scale * factor)),
                }));
              }}
            />

            {/* Zoom & Reset Controls */}
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-xl bg-slate-900/85 text-white p-1 border border-white/15">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setView((v) => ({ ...v, scale: Math.min(240, v.scale * 1.25) }))}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setView((v) => ({ ...v, scale: Math.max(8, v.scale * 0.8) }))}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Reset graph view"
                onClick={() => setView({ cx: 0, cy: 0, scale: 42 })}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
