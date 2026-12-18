import {
  computeSnellLaw,
  evaluateVectorField,
  GRID_STEP,
  sampleLayerAtTime,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type MotionProject,
  type Sim2dParams,
  type Sim2dPresetId,
  type SimBody,
  type SimObstacle,
  type SimParticle,
} from '../../utils/lab2dLogic';

export interface SimRenderState {
  preset: Sim2dPresetId;
  params: Sim2dParams;
  bodies: SimBody[];
  obstacles: SimObstacle[];
  particles: SimParticle[];
  simTime: number;
  probe: { x: number; y: number };
  pan: { x: number; y: number };
  zoom: number;
  selectedBodyId: string | null;
}

function drawGridAndRulers(ctx: CanvasRenderingContext2D, params: Sim2dParams) {
  if (!params.showGrid && !params.showRulers) return;
  ctx.save();
  if (params.showGrid) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += GRID_STEP) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += GRID_STEP) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH / 2, 0);
    ctx.lineTo(WORLD_WIDTH / 2, WORLD_HEIGHT);
    ctx.moveTo(0, WORLD_HEIGHT / 2);
    ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT / 2);
    ctx.stroke();
  }
  if (params.showRulers) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.font = '10px "JetBrains Mono", monospace';
    for (let x = 0; x <= WORLD_WIDTH; x += GRID_STEP * 3) {
      ctx.fillText(String(x), x + 3, 12);
    }
    for (let y = GRID_STEP * 3; y <= WORLD_HEIGHT; y += GRID_STEP * 3) {
      ctx.fillText(String(y), 4, y - 3);
    }
  }
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const angle = Math.atan2(dy, dx);
  const head = Math.min(9, len * 0.35);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
  ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderSim2dFrame(ctx: CanvasRenderingContext2D, width: number, height: number, s: SimRenderState) {
  ctx.save();
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, width, height);

  const fitScale = Math.min((width - 24) / WORLD_WIDTH, (height - 24) / WORLD_HEIGHT);
  const scale = Math.max(0.25, fitScale * s.zoom);
  const offsetX = (width - WORLD_WIDTH * scale) / 2 + s.pan.x;
  const offsetY = (height - WORLD_HEIGHT * scale) / 2 + s.pan.y;

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // World frame
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  drawGridAndRulers(ctx, s.params);

  if (s.preset === 'kinematics') {
    for (const obs of s.obstacles) {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
    }
    for (const b of s.bodies) {
      if (b.trail && b.trail.length > 1) {
        ctx.strokeStyle = `${b.color}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        b.trail.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = b.id === s.selectedBodyId ? 3 : 1.5;
      ctx.strokeStyle = b.id === s.selectedBodyId ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.stroke();

      ctx.fillStyle = '#020617';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label || `${b.mass}kg`, b.x, b.y);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      if (s.params.showVectors) {
        drawArrow(ctx, b.x, b.y, b.x + b.vx * 0.28, b.y + b.vy * 0.28, '#fde047', 2);
      }
    }
  } else if (s.preset === 'waves') {
    const step = 12;
    const cx = WORLD_WIDTH / 2;
    const cy = WORLD_HEIGHT / 2;
    const s1 = { x: cx - s.params.waveSep / 2, y: cy };
    const s2 = { x: cx + s.params.waveSep / 2, y: cy };
    const k = (2 * Math.PI * s.params.waveFreq) / Math.max(20, s.params.waveSpeed);
    const omega = 2 * Math.PI * s.params.waveFreq;
    for (let y = 0; y < WORLD_HEIGHT; y += step) {
      for (let x = 0; x < WORLD_WIDTH; x += step) {
        const d1 = Math.hypot(x - s1.x, y - s1.y);
        const d2 = Math.hypot(x - s2.x, y - s2.y);
        const a1 = Math.sin(k * d1 - omega * s.simTime) / (1 + d1 * 0.004);
        const a2 = Math.sin(k * d2 - omega * s.simTime) / (1 + d2 * 0.004);
        const val = (a1 + a2) * 0.5;
        if (val > 0) {
          ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.85, val * 0.85)})`;
        } else {
          ctx.fillStyle = `rgba(99, 102, 241, ${Math.min(0.75, -val * 0.75)})`;
        }
        ctx.fillRect(x, y, step, step);
      }
    }
    [s1, s2].forEach((src, i) => {
      ctx.beginPath();
      ctx.arc(src.x, src.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText(`S${i + 1}`, src.x - 8, src.y - 14);
    });
    // Probe
    ctx.beginPath();
    ctx.arc(s.probe.x, s.probe.y, 7, 0, Math.PI * 2);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (s.preset === 'optics') {
    const midY = WORLD_HEIGHT / 2;
    const midX = WORLD_WIDTH / 2;
    ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
    ctx.fillRect(0, 0, WORLD_WIDTH, midY);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.fillRect(0, midY, WORLD_WIDTH, midY);

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(WORLD_WIDTH, midY);
    ctx.stroke();

    // Normal dashed line
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(midX, 30);
    ctx.lineTo(midX, WORLD_HEIGHT - 30);
    ctx.stroke();
    ctx.restore();

    const snell = computeSnellLaw(s.params.n1, s.params.n2, s.params.incidentDeg);
    const radI = (snell.incidentDeg * Math.PI) / 180;
    const rayLen = 250;
    // Incident
    drawArrow(ctx, midX - Math.sin(radI) * rayLen, midY - Math.cos(radI) * rayLen, midX, midY, '#fbbf24', 3);
    // Reflected
    drawArrow(
      ctx,
      midX,
      midY,
      midX + Math.sin(radI) * rayLen,
      midY - Math.cos(radI) * rayLen,
      snell.totalInternalReflection ? '#f43f5e' : 'rgba(251, 191, 36, 0.55)',
      snell.totalInternalReflection ? 3 : 2,
    );
    // Refracted
    if (!snell.totalInternalReflection && snell.refractedDeg !== null) {
      const radR = (snell.refractedDeg * Math.PI) / 180;
      drawArrow(ctx, midX, midY, midX + Math.sin(radR) * rayLen, midY + Math.cos(radR) * rayLen, '#34d399', 3);
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.fillText(`Medium 1 · n₁ = ${s.params.n1.toFixed(2)}`, 20, 32);
    ctx.fillText(`Medium 2 · n₂ = ${s.params.n2.toFixed(2)}`, 20, midY + 28);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`θ₁ = ${snell.incidentDeg.toFixed(1)}°`, midX - 110, midY - 18);
    ctx.fillStyle = snell.totalInternalReflection ? '#fda4af' : '#6ee7b7';
    ctx.fillText(
      snell.totalInternalReflection
        ? `TOTAL INTERNAL REFLECTION (θc = ${snell.criticalDeg?.toFixed(1) ?? '—'}°)`
        : `θ₂ = ${snell.refractedDeg?.toFixed(1) ?? '—'}°`,
      midX + 18,
      midY + 28,
    );
  } else if (s.preset === 'vector-field') {
    const gap = 45;
    for (let y = gap; y < WORLD_HEIGHT; y += gap) {
      for (let x = gap; x < WORLD_WIDTH; x += gap) {
        const nx = (x - WORLD_WIDTH / 2) / 180;
        const ny = (y - WORLD_HEIGHT / 2) / 180;
        const { vx, vy, mag } = evaluateVectorField(nx, ny, s.params.fieldMode);
        const norm = Math.max(0.001, mag);
        const len = Math.min(28, 8 + mag * 14);
        const hue = Math.max(160, Math.min(220, 220 - mag * 35));
        drawArrow(ctx, x, y, x + (vx / norm) * len, y + (vy / norm) * len, `hsl(${hue}, 85%, 65%)`, 1.6);
      }
    }
    const pnx = (s.probe.x - WORLD_WIDTH / 2) / 180;
    const pny = (s.probe.y - WORLD_HEIGHT / 2) / 180;
    const pv = evaluateVectorField(pnx, pny, s.params.fieldMode);
    ctx.beginPath();
    ctx.arc(s.probe.x, s.probe.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    drawArrow(ctx, s.probe.x, s.probe.y, s.probe.x + pv.vx * 36, s.probe.y + pv.vy * 36, '#fbbf24', 2.5);
  } else if (s.preset === 'particles') {
    for (const p of s.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.05, p.maxLife)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.shape === 'square') {
        ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
      } else if (p.shape === 'diamond') {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
      } else if (p.shape === 'star') {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? p.size * 1.4 : p.size * 0.6;
          const a = (i * Math.PI) / 5;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.font = '11px "DM Sans", sans-serif';
    ctx.fillText('Click anywhere on the canvas to emit a burst', 16, WORLD_HEIGHT - 16);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.restore();
}

export function renderMotionStageFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: MotionProject,
  time: number,
  selectedLayerId: string | null,
) {
  ctx.save();
  ctx.fillStyle = project.background || '#060a14';
  ctx.fillRect(0, 0, width, height);

  const sx = width / Math.max(1, project.width);
  const sy = height / Math.max(1, project.height);
  ctx.scale(sx, sy);

  for (const layer of project.layers) {
    if (!layer.visible) continue;
    const t = sampleLayerAtTime(layer, time);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate((t.rotation * Math.PI) / 180);
    ctx.scale(t.scale, t.scale);
    ctx.globalAlpha = Math.max(0, Math.min(1, t.opacity));

    const hw = layer.width / 2;
    const hh = layer.height / 2;

    if (layer.kind === 'rect') {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.borderRadius ?? 12);
      ctx.fill();
    } else if (layer.kind === 'ellipse') {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (layer.kind === 'triangle') {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fill();
    } else if (layer.kind === 'path') {
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw, hh * 0.4);
      ctx.bezierCurveTo(-hw * 0.3, -hh, hw * 0.3, hh, hw, -hh * 0.4);
      ctx.stroke();
    } else if (layer.kind === 'card') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.borderRadius ?? 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(layer.text || layer.name, 0, -4);
      if (layer.subtitle) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '13px "DM Sans", sans-serif';
        ctx.fillText(layer.subtitle, 0, 20);
      }
      ctx.textAlign = 'left';
    } else if (layer.kind === 'text') {
      ctx.fillStyle = t.color;
      ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(layer.text || layer.name, 0, 0);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    if (layer.id === selectedLayerId) {
      ctx.globalAlpha = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw - 6, -hh - 6, layer.width + 12, layer.height + 12);
    }
    ctx.restore();
  }
  ctx.restore();
}
