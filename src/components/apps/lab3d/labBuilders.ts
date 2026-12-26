import * as THREE from 'three';
import {
  computeOhmsLaw,
  computeSnellRefraction,
  computeTitrationPh,
  evaluateGate,
  type GateType,
} from '../../../utils/scholarLogic';

export type LabSceneId =
  | 'titration'
  | 'pendulum'
  | 'projectile'
  | 'circuit'
  | 'optics'
  | 'gas'
  | 'electrolysis'
  | 'logic';

export type CameraViewKey = 'hero' | 'top' | 'detail';

export interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface LabSimState {
  playing: boolean;
  titrVol: number;
  titrDrip: boolean;
  pendLength: number;
  pendGravity: number;
  projAngle: number;
  projSpeed: number;
  projFireNonce: number;
  volt: number;
  resOhm: number;
  circuitClosed: boolean;
  incidentDeg: number;
  opticsN1: number;
  opticsN2: number;
  gasTempK: number;
  gasVolPct: number;
  electrolyte: 'cuso4' | 'nacl' | 'pbbr2';
  elecPower: boolean;
  logicMode: 'HALF-ADDER' | Exclude<GateType, 'NOT'>;
  logicA: boolean;
  logicB: boolean;
}

export interface SharedLabMaterials {
  chrome: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  darkRubber: THREE.MeshStandardMaterial;
  anodizedSlate: THREE.MeshStandardMaterial;
  porcelain: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  redPlastic: THREE.MeshStandardMaterial;
  blackWire: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  graphite: THREE.MeshStandardMaterial;
  isSoftwareGl: boolean;
  dispose: () => void;
}

export interface BuiltLabScene {
  group: THREE.Group;
  cameraPresets: Record<CameraViewKey, CameraPreset>;
  shadowRadius: number;
  tick: (elapsed: number, dt: number, sim: LabSimState) => void;
  dispose: () => void;
}

// Pre-allocated scratch math objects (strictly zero allocations inside tick!)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _dummy = new THREE.Object3D();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  anisotropy = 8,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createBenchTexture(anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#182130';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tile-to-tile tonal variation for realistic phenolic lab bench panels
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const lum = (tx * 3 + ty * 5) % 3;
      ctx.fillStyle =
        lum === 0 ? 'rgba(255,255,255,0.018)' : lum === 1 ? 'rgba(0,0,0,0.03)' : 'rgba(148,163,184,0.012)';
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);
    }
  }

  // Fine mineral phenolic micro-grain
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73 + (i % 13) * 19) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 31) % 512;
    const shade = i % 3 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(2,6,23,0.12)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp precision calibration grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 512; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1.5;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  // Engraved crosshair ticks at tile intersections
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
  ctx.lineWidth = 2;
  for (let ty = 0; ty <= 512; ty += 128) {
    for (let tx = 0; tx <= 512; tx += 128) {
      ctx.beginPath();
      ctx.moveTo(tx - 6, ty);
      ctx.lineTo(tx + 6, ty);
      ctx.moveTo(tx, ty - 6);
      ctx.lineTo(tx, ty + 6);
      ctx.stroke();
    }
  }
  return finalizeTexture(c, 5, 5, true, anisotropy);
}

export function createBenchRoughnessTexture(anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  // Base satin resin finish (~0.48 roughness -> gray 122)
  ctx.fillStyle = '#7a7a7a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed roughness variance across tiles
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const shade = 104 + ((tx * 17 + ty * 29) % 34);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(tx * 128 + 3, ty * 128 + 3, 122, 122);
    }
  }
  // Matte micro-specks
  for (let i = 0; i < 2400; i++) {
    const x = (i * 89) % 512;
    const y = (i * 151 + Math.floor(i / 5) * 17) % 512;
    const v = i % 2 === 0 ? 156 : 92;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Deeply matte etched tile seams & grid grooves
  ctx.strokeStyle = '#e0e0e0';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return finalizeTexture(c, 5, 5, false, anisotropy);
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
  grad.addColorStop(0.35, 'rgba(125, 211, 252, 0.35)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTexture(c, 1, 1, true, 1);
}

export function createStudioBackdropDome(
  topHex = 0x070d1c,
  midHex = 0x111c33,
  horizonHex = 0x1b2b44,
): { mesh: THREE.Mesh; uniforms: { uTop: { value: THREE.Color }; uMid: { value: THREE.Color }; uHorizon: { value: THREE.Color } }; dispose: () => void } {
  const geo = new THREE.SphereGeometry(42, 32, 20);
  const uniforms = {
    uTop: { value: new THREE.Color(topHex) },
    uMid: { value: new THREE.Color(midHex) },
    uHorizon: { value: new THREE.Color(horizonHex) },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.22, 0.88, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'studioBackdropDome';
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function createStudioStageFrame(mats: SharedLabMaterials): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  // Subtle recessed octagonal/circular anodized calibration ring flush on the bench
  const outerRingGeo = new THREE.RingGeometry(4.15, 4.38, 64);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.6,
    transparent: true,
    opacity: 0.38,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 0.012;
  group.add(outerRing);
  geos.push(outerRingGeo);
  extraMats.push(outerRingMat);

  // Satin brushed bevel rim
  const rimGeo = new THREE.TorusGeometry(4.42, 0.032, 10, 80);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.anodizedSlate);
  rim.position.y = 0.022;
  rim.receiveShadow = true;
  group.add(rim);
  geos.push(rimGeo);

  // Four precision brass anchor bolts around the perimeter
  const boltGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.045, 6);
  geos.push(boltGeo);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bolt = new THREE.Mesh(boltGeo, i % 2 === 0 ? mats.brass : mats.chrome);
    bolt.position.set(Math.cos(a) * 4.42, 0.032, Math.sin(a) * 4.42);
    bolt.castShadow = true;
    group.add(bolt);
  }

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
    },
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.68)');
  grad.addColorStop(0.45, 'rgba(2, 6, 23, 0.30)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(c, 1, 1, true, 1);
}

function createBuretteScaleTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(128, 512);
  ctx.clearRect(0, 0, 128, 512);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.font = 'bold 14px monospace';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 50; i++) {
    const y = 32 + (i / 50) * 448;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0 && !isMajor;
    const len = isMajor ? 46 : isMid ? 30 : 18;
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(18 + len, y);
    ctx.stroke();
    if (isMajor) {
      ctx.fillText(String(i), 70, y);
    }
  }
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('cm³', 72, 16);
  return finalizeTexture(c, 1, 1, true);
}

function createProtractorTexture(fullCircle = true): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;
  const r = 232;

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  // Normal & boundary crosshairs
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  const maxDeg = fullCircle ? 360 : 180;
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let deg = 0; deg < maxDeg; deg += 5) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0 && !isMajor;
    const inner = r - (isMajor ? 26 : isMid ? 16 : 9);
    ctx.strokeStyle = isMajor ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
    ctx.lineTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    ctx.stroke();
    if (isMajor) {
      const labelDeg = deg > 180 ? 360 - deg : deg;
      const lr = r - 44;
      ctx.fillStyle = '#bae6fd';
      ctx.fillText(`${labelDeg}°`, cx + Math.cos(rad) * lr, cy + Math.sin(rad) * lr);
    }
  }
  return finalizeTexture(c, 1, 1, true);
}

function createGaugeDialTexture(title: string, unit: string, maxVal: number, steps: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 140;
  const r = 98;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();

  // Danger arc last 20%
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, Math.PI * 1.9, Math.PI * 2.15);
  ctx.stroke();

  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= steps * 4; i++) {
    const frac = i / (steps * 4);
    const ang = Math.PI * (0.85 + frac * 1.3);
    const isMajor = i % 4 === 0;
    const inner = r - (isMajor ? 22 : 12);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = isMajor ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * (r - 2), cy + Math.sin(ang) * (r - 2));
    ctx.stroke();
    if (isMajor) {
      const val = Math.round(frac * maxVal);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(String(val), cx + Math.cos(ang) * (r - 36), cy + Math.sin(ang) * (r - 36));
    }
  }
  ctx.fillStyle = '#0284c7';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(unit, cx, cy - 12);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(title, cx, cy + 56);
  return finalizeTexture(c, 1, 1, true);
}

function createTargetTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  const rings = [
    { r: 126, color: '#f8fafc' },
    { r: 100, color: '#0f172a' },
    { r: 74, color: '#0284c7' },
    { r: 48, color: '#ef4444' },
    { r: 22, color: '#facc15' },
  ];
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(128, 128, ring.r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 1, 1, true);
}

function createRulerTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 64);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#1e293b';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 40; i++) {
    const x = 16 + (i / 40) * 480;
    const major = i % 5 === 0;
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, major ? 28 : 14);
    ctx.stroke();
    if (major) {
      ctx.fillText(`${i * 2}m`, x, 50);
    }
  }
  return finalizeTexture(c, 1, 1, true);
}

function createPcbTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 320);
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle fiberglass weave
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  for (let y = 0; y < 320; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Gold copper routing traces
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 5;
  const traces = [
    [[70, 95], [160, 95], [185, 125], [225, 125]],
    [[70, 225], [160, 225], [185, 195], [225, 195]],
    [[290, 125], [360, 125], [430, 95]],
    [[290, 195], [360, 195], [430, 225]],
    [[256, 20], [256, 95]],
    [[256, 225], [256, 300]],
  ];
  for (const path of traces) {
    ctx.beginPath();
    ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) ctx.lineTo(path[i][0], path[i][1]);
    ctx.stroke();
  }

  // Silkscreen border & labels
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 484, 292);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('SCHOLAR OS · CS 2210 LOGIC BOARD', 26, 36);
  ctx.font = 'bold 13px monospace';
  ctx.fillText('IN A', 48, 138);
  ctx.fillText('IN B', 48, 268);
  ctx.fillText('U1 GATE', 228, 86);
  ctx.fillText('OUT Q', 406, 138);
  ctx.fillText('CARRY', 406, 268);

  // Gold solder vias
  ctx.fillStyle = '#fbbf24';
  const vias = [
    [70, 95], [70, 225], [430, 95], [430, 225], [160, 95], [160, 225], [360, 125], [360, 195],
  ];
  for (const [vx, vy] of vias) {
    ctx.beginPath();
    ctx.arc(vx, vy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 1, 1, true);
}

function createTextPlateTexture(top: string, sub: string, accent = '#38bdf8'): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 96);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(top, 128, 36);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(sub, 128, 68);
  return finalizeTexture(c, 1, 1, true);
}

export function createSharedMaterials(isSoftwareGl: boolean): SharedLabMaterials {
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf5,
    metalness: 0.96,
    roughness: 0.13,
    clearcoat: 0.4,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
    ...(isSoftwareGl ? {} : { anisotropy: 0.72, anisotropyRotation: Math.PI / 2 }),
  });
  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xd9a84f,
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.35,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.3,
    ...(isSoftwareGl ? {} : { anisotropy: 0.65 }),
  });
  const castIron = new THREE.MeshStandardMaterial({
    color: 0x222c3d,
    metalness: 0.48,
    roughness: 0.74,
    envMapIntensity: 0.95,
  });
  const darkRubber = new THREE.MeshStandardMaterial({
    color: 0x101725,
    metalness: 0.04,
    roughness: 0.9,
  });
  const anodizedSlate = new THREE.MeshPhysicalMaterial({
    color: 0x2d3b50,
    metalness: 0.62,
    roughness: 0.32,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.15,
  });
  const porcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.02,
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });
  const copper = new THREE.MeshPhysicalMaterial({
    color: 0xd17946,
    metalness: 0.93,
    roughness: 0.2,
    clearcoat: 0.3,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.35,
    ...(isSoftwareGl ? {} : { anisotropy: 0.6 }),
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xe6f5ff,
    metalness: 0.0,
    roughness: 0.04,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 1.0,
    envMapIntensity: 1.55,
    transmission: isSoftwareGl ? 0 : 0.9,
    thickness: isSoftwareGl ? 0 : 0.45,
    attenuationColor: new THREE.Color(0xdbeafe),
    attenuationDistance: 2.2,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const redPlastic = new THREE.MeshPhysicalMaterial({
    color: 0xe11d48,
    metalness: 0.06,
    roughness: 0.28,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  });
  const blackWire = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.12, roughness: 0.48 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x85552f, metalness: 0.04, roughness: 0.66 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.42, roughness: 0.58 });

  const all = [
    chrome, brass, castIron, darkRubber, anodizedSlate, porcelain, copper, glass, redPlastic, blackWire, wood, graphite,
  ];
  return {
    chrome,
    brass,
    castIron,
    darkRubber,
    anodizedSlate,
    porcelain,
    copper,
    glass,
    redPlastic,
    blackWire,
    wood,
    graphite,
    isSoftwareGl,
    dispose: () => all.forEach((m) => m.dispose()),
  };
}

class SceneTracker {
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  tex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }
  mesh(
    g: THREE.BufferGeometry,
    m: THREE.Material,
    cast = true,
    receive = true,
  ): THREE.Mesh {
    this.geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
  }
}

function alignCylinderBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  _vDir.subVectors(b, a);
  const len = _vDir.length();
  if (len < 0.0001) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  _vMid.addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(_vMid);
  mesh.scale.set(1, len, 1);
  _vDir.divideScalar(len);
  _quat.setFromUnitVectors(_up, _vDir);
  mesh.quaternion.copy(_quat);
}

// ============================================================================
// 1. ACID-ALKALI TITRATION (CHEMISTRY 5070)
// ============================================================================
function buildTitrationScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Cast-iron retort stand base + chrome rod + 4 brass leveling feet
  const base = tr.mesh(new THREE.BoxGeometry(2.6, 0.14, 1.9), mats.castIron);
  base.position.set(-0.35, 0.07, 0);
  group.add(base);
  const footGeo = tr.geo(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 14));
  for (const [fx, fz] of [[-1.48, -0.78], [0.78, -0.78], [-1.48, 0.78], [0.78, 0.78]]) {
    const foot = new THREE.Mesh(footGeo, mats.brass);
    foot.position.set(fx, 0.025, fz);
    foot.castShadow = true;
    group.add(foot);
  }
  const baseTrim = tr.mesh(new THREE.BoxGeometry(2.66, 0.03, 1.96), mats.anodizedSlate, false, true);
  baseTrim.position.set(-0.35, 0.13, 0);
  group.add(baseTrim);

  const rod = tr.mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.9, 20), mats.chrome);
  rod.position.set(-1.25, 2.55, 0);
  group.add(rod);

  // Rod collar nut + top finial cap
  const collar = tr.mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 6), mats.brass);
  collar.position.set(-1.25, 0.18, 0);
  group.add(collar);
  const rodFinial = tr.mesh(new THREE.SphereGeometry(0.078, 16, 16), mats.brass);
  rodFinial.position.set(-1.25, 5.02, 0);
  group.add(rodFinial);

  // Bosshead & twin-jawed burette clamp
  const boss = tr.mesh(new THREE.BoxGeometry(0.28, 0.24, 0.24), mats.anodizedSlate);
  boss.position.set(-1.25, 3.65, 0);
  group.add(boss);
  const screw = tr.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12), mats.brass);
  screw.rotation.z = Math.PI / 2;
  screw.position.set(-1.46, 3.65, 0);
  group.add(screw);
  const clampArm = tr.mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 12), mats.chrome);
  clampArm.rotation.z = Math.PI / 2;
  clampArm.position.set(-0.62, 3.65, 0);
  group.add(clampArm);
  const jawRing = tr.mesh(new THREE.TorusGeometry(0.16, 0.035, 10, 20, Math.PI * 1.55), mats.darkRubber);
  jawRing.rotation.x = Math.PI / 2;
  jawRing.rotation.z = -Math.PI * 0.25;
  jawRing.position.set(0.05, 3.65, 0);
  group.add(jawRing);

  // Digital magnetic stirrer + white porcelain tile
  const stirrer = tr.mesh(new THREE.BoxGeometry(1.55, 0.26, 1.55), mats.anodizedSlate);
  stirrer.position.set(0.05, 0.27, 0);
  group.add(stirrer);
  const plate = tr.mesh(new THREE.CylinderGeometry(0.68, 0.7, 0.06, 28), mats.porcelain);
  plate.position.set(0.05, 0.43, 0);
  group.add(plate);
  const knobL = tr.mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.09, 14), mats.chrome);
  knobL.rotation.x = Math.PI / 2;
  knobL.position.set(-0.42, 0.27, 0.8);
  group.add(knobL);
  const knobR = tr.mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.09, 14), mats.brass);
  knobR.rotation.x = Math.PI / 2;
  knobR.position.set(0.52, 0.27, 0.8);
  group.add(knobR);
  const displayTex = tr.tex(createTextPlateTexture('STIRRER', '500 RPM · 25°C', '#38bdf8'));
  const displayMat = tr.mat(new THREE.MeshBasicMaterial({ map: displayTex }));
  const display = tr.mesh(new THREE.PlaneGeometry(0.58, 0.18), displayMat, false, false);
  display.position.set(0.05, 0.27, 0.785);
  group.add(display);

  // LatheGeometry hollow-profile Erlenmeyer conical flask
  const flaskPts = [
    new THREE.Vector2(0.02, 0.0),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.62, 0.06),
    new THREE.Vector2(0.58, 0.2),
    new THREE.Vector2(0.24, 1.02),
    new THREE.Vector2(0.21, 1.48),
    new THREE.Vector2(0.27, 1.56),
    new THREE.Vector2(0.25, 1.58),
  ];
  const flask = tr.mesh(new THREE.LatheGeometry(flaskPts, 32), mats.glass, false, false);
  flask.position.set(0.05, 0.46, 0);
  flask.renderOrder = 3;
  group.add(flask);

  // Flask liquid (LatheGeometry cone that scales smoothly) + glowing meniscus
  const liqMat = tr.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.1,
      metalness: 0.0,
      transparent: true,
      opacity: 0.82,
      clearcoat: 0.9,
    }),
  );
  const liqPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.54, 0),
    new THREE.Vector2(0.58, 0.07),
    new THREE.Vector2(0.41, 0.56),
    new THREE.Vector2(0.01, 0.56),
  ];
  const liquid = tr.mesh(new THREE.LatheGeometry(liqPts, 28), liqMat, false, true);
  liquid.position.set(0.05, 0.48, 0);
  group.add(liquid);

  const meniscusMat = tr.mat(
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55 }),
  );
  const meniscus = tr.mesh(new THREE.TorusGeometry(0.4, 0.012, 8, 28), meniscusMat, false, false);
  meniscus.rotation.x = Math.PI / 2;
  meniscus.position.set(0.05, 1.04, 0);
  group.add(meniscus);

  // PTFE spinning magnetic stir bar
  const stirBar = tr.mesh(new THREE.CapsuleGeometry(0.032, 0.18, 6, 12), mats.porcelain, false, false);
  stirBar.rotation.z = Math.PI / 2;
  stirBar.position.set(0.05, 0.52, 0);
  group.add(stirBar);

  // Graduated burette tube + flared top funnel lip + nozzle + stopcock tap
  const buretteGlass = tr.mesh(new THREE.CylinderGeometry(0.115, 0.115, 2.35, 28, 1, true), mats.glass, false, false);
  buretteGlass.position.set(0.05, 3.68, 0);
  buretteGlass.renderOrder = 3;
  group.add(buretteGlass);
  const buretteRim = tr.mesh(new THREE.TorusGeometry(0.12, 0.018, 10, 24), mats.glass, false, false);
  buretteRim.rotation.x = Math.PI / 2;
  buretteRim.position.set(0.05, 4.855, 0);
  group.add(buretteRim);

  const scaleTex = tr.tex(createBuretteScaleTexture());
  const scaleMat = tr.mat(
    new THREE.MeshBasicMaterial({ map: scaleTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  const scaleSleeve = tr.mesh(new THREE.CylinderGeometry(0.118, 0.118, 2.1, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.9), scaleMat, false, false);
  scaleSleeve.position.set(0.05, 3.68, 0);
  scaleSleeve.renderOrder = 4;
  group.add(scaleSleeve);

  const nozzle = tr.mesh(new THREE.CylinderGeometry(0.075, 0.022, 0.42, 16), mats.glass, false, false);
  nozzle.position.set(0.05, 2.3, 0);
  group.add(nozzle);

  // Stopcock housing & rotating PTFE tap
  const stopHousing = tr.mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.18, 16), mats.porcelain);
  stopHousing.position.set(0.05, 2.52, 0);
  group.add(stopHousing);
  const tapHandle = tr.mesh(new THREE.BoxGeometry(0.36, 0.06, 0.07), mats.redPlastic);
  tapHandle.position.set(0.24, 2.52, 0);
  group.add(tapHandle);

  // Inner NaOH titrant column
  const titrantMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72, roughness: 0.15 }));
  const titrantGeo = tr.geo(new THREE.CylinderGeometry(0.092, 0.092, 2.15, 20));
  const titrant = new THREE.Mesh(titrantGeo, titrantMat);
  titrant.position.set(0.05, 3.68, 0);
  group.add(titrant);

  // Falling drop
  const dropMat = tr.mat(new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.08, clearcoat: 1 }));
  const drop = tr.mesh(new THREE.SphereGeometry(0.032, 12, 12), dropMat, false, false);
  drop.scale.set(0.85, 1.35, 0.85);
  group.add(drop);

  // Swirling indicator flash particles (InstancedMesh)
  const sparkCount = 14;
  const sparkGeo = tr.geo(new THREE.SphereGeometry(0.024, 8, 8));
  const sparkMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.8 }));
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(sparks);

  // Standing pH probe holder beside flask
  const meterBody = tr.mesh(new THREE.BoxGeometry(0.76, 1.05, 0.42), mats.anodizedSlate);
  meterBody.position.set(1.38, 0.56, 0.12);
  meterBody.rotation.y = -0.35;
  group.add(meterBody);
  const meterTex = tr.tex(createTextPlateTexture('pH METER', 'Phenolphthalein', '#34d399'));
  const meterScreen = tr.mesh(new THREE.PlaneGeometry(0.62, 0.34), tr.mat(new THREE.MeshBasicMaterial({ map: meterTex })), false, false);
  meterScreen.position.set(1.31, 0.78, 0.33);
  meterScreen.rotation.y = -0.35;
  group.add(meterScreen);

  // pH probe cable
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.18, 1.08, 0.08),
    new THREE.Vector3(0.92, 2.15, -0.15),
    new THREE.Vector3(0.32, 2.22, -0.12),
    new THREE.Vector3(0.14, 1.3, -0.04),
  ]);
  const cable = tr.mesh(new THREE.TubeGeometry(cableCurve, 24, 0.018, 8, false), mats.blackWire, false, false);
  group.add(cable);

  return {
    group,
    shadowRadius: 2.35,
    cameraPresets: {
      hero: { pos: [3.2, 3.0, 5.2], target: [0.0, 2.1, 0] },
      top: { pos: [0.2, 6.8, 1.8], target: [0.0, 1.2, 0] },
      detail: { pos: [1.4, 1.5, 2.2], target: [0.05, 0.95, 0] },
    },
    tick: (elapsed, dt, sim) => {
      const { ph } = computeTitrationPh({
        baseAddedCm3: sim.titrVol,
        acidVolCm3: 25,
        acidConc: 0.1,
        baseConc: 0.1,
      });
      // Smooth phenolphthalein transition: colorless -> faint blush -> vivid magenta
      if (ph < 8.1) {
        _colorA.setHex(0xe0f2fe);
      } else if (ph < 9.8) {
        const k = (ph - 8.1) / 1.7;
        _colorA.setHex(0xfce7f3).lerp(_colorB.setHex(0xf472b6), k);
      } else {
        _colorA.setHex(0xdb2777);
      }
      liqMat.color.lerp(_colorA, Math.min(1, dt * 8));

      const fillFrac = Math.max(0.55, Math.min(1.25, 0.65 + (sim.titrVol / 50) * 0.55));
      liquid.scale.set(1, fillFrac, 1);
      const meniscusY = 0.48 + 0.56 * fillFrac;
      meniscus.position.y = meniscusY;
      const menScale = Math.max(0.76, 1.0 - (fillFrac - 0.8) * 0.25);
      meniscus.scale.set(menScale, menScale, 1);

      const remFrac = Math.max(0.02, 1 - sim.titrVol / 50);
      titrant.scale.set(1, remFrac, 1);
      titrant.position.y = 2.62 + (2.15 * remFrac) / 2;

      // Tap rotation: vertical when open, horizontal when closed
      const targetRot = sim.titrDrip ? Math.PI / 2 : 0;
      tapHandle.rotation.z = THREE.MathUtils.lerp(tapHandle.rotation.z, targetRot, Math.min(1, dt * 12));

      if (sim.playing) {
        stirBar.rotation.y += dt * 14;
      }

      if (sim.titrDrip && sim.playing && sim.titrVol < 50) {
        drop.visible = true;
        const cycle = (elapsed * 3.8) % 1;
        drop.position.set(0.05, 2.08 - cycle * (2.08 - meniscusY), 0);
        sparks.visible = true;
        for (let i = 0; i < sparkCount; i++) {
          const ang = elapsed * 5 + (i / sparkCount) * Math.PI * 2;
          const rad = 0.08 + ((i * 0.07 + elapsed * 0.35) % 0.28);
          const sy = meniscusY - 0.04 - ((i * 0.05) % 0.22);
          _dummy.position.set(0.05 + Math.cos(ang) * rad, sy, Math.sin(ang) * rad);
          const sc = 0.5 + 0.6 * Math.sin(elapsed * 8 + i);
          _dummy.scale.setScalar(sc);
          _dummy.updateMatrix();
          sparks.setMatrixAt(i, _dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      } else {
        drop.visible = false;
        sparks.visible = false;
      }
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 2. SIMPLE PENDULUM (PHYSICS 5054)
// ============================================================================
function buildPendulumScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Heavy H-frame cast iron base
  const leftFoot = tr.mesh(new THREE.BoxGeometry(0.32, 0.16, 1.8), mats.castIron);
  leftFoot.position.set(-1.35, 0.08, 0);
  group.add(leftFoot);
  const rightFoot = tr.mesh(new THREE.BoxGeometry(0.32, 0.16, 1.8), mats.castIron);
  rightFoot.position.set(1.35, 0.08, 0);
  group.add(rightFoot);
  const rearBar = tr.mesh(new THREE.BoxGeometry(2.9, 0.12, 0.24), mats.castIron);
  rearBar.position.set(0, 0.06, -0.68);
  group.add(rearBar);

  // Twin vertical gantry columns + diagonal gusset braces + brass collars
  for (const sx of [-1.35, 1.35]) {
    const col = tr.mesh(new THREE.CylinderGeometry(0.058, 0.068, 4.15, 20), mats.chrome);
    col.position.set(sx, 2.15, -0.15);
    group.add(col);
    const footCollar = tr.mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 6), mats.brass);
    footCollar.position.set(sx, 0.22, -0.15);
    group.add(footCollar);
    const gusset = tr.mesh(new THREE.BoxGeometry(0.08, 0.68, 0.08), mats.anodizedSlate);
    gusset.position.set(sx * 0.85, 3.84, -0.15);
    gusset.rotation.z = sx > 0 ? Math.PI / 4 : -Math.PI / 4;
    group.add(gusset);
    const cap = tr.mesh(new THREE.SphereGeometry(0.085, 16, 16), mats.brass);
    cap.position.set(sx, 4.24, -0.15);
    group.add(cap);
  }
  const crossBeam = tr.mesh(new THREE.BoxGeometry(3.0, 0.16, 0.22), mats.anodizedSlate);
  crossBeam.position.set(0, 4.15, -0.15);
  group.add(crossBeam);

  // Pivot bracket + brass axle
  const bracket = tr.mesh(new THREE.BoxGeometry(0.34, 0.22, 0.42), mats.brass);
  bracket.position.set(0, 4.08, 0.05);
  group.add(bracket);
  const axle = tr.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.46, 16), mats.chrome);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, 4.05, 0.2);
  group.add(axle);

  // Translucent protractor disc behind pivot
  const protTex = tr.tex(createProtractorTexture(false));
  const protMat = tr.mat(
    new THREE.MeshBasicMaterial({ map: protTex, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  const prot = tr.mesh(new THREE.CircleGeometry(0.75, 40, Math.PI, Math.PI), protMat, false, false);
  prot.position.set(0, 4.05, 0.06);
  group.add(prot);

  // Equilibrium fiducial pin + line
  const fiducial = tr.mesh(new THREE.CylinderGeometry(0.01, 0.01, 3.85, 8), tr.mat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })), false, false);
  fiducial.position.set(0, 2.08, 0.18);
  group.add(fiducial);
  const corkPin = tr.mesh(new THREE.ConeGeometry(0.06, 0.22, 12), mats.redPlastic);
  corkPin.position.set(0, 0.11, 0.22);
  group.add(corkPin);

  // Pivoting pendulum assembly
  const pivot = new THREE.Group();
  pivot.position.set(0, 4.05, 0.22);
  group.add(pivot);

  const wire = tr.mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 10), mats.chrome);
  wire.position.set(0, -0.5, 0);
  pivot.add(wire);

  // LatheGeometry turned brass plumb bob
  const bobGroup = new THREE.Group();
  const bobPts = [
    new THREE.Vector2(0.01, 0.28),
    new THREE.Vector2(0.07, 0.22),
    new THREE.Vector2(0.24, 0.08),
    new THREE.Vector2(0.26, -0.02),
    new THREE.Vector2(0.18, -0.18),
    new THREE.Vector2(0.0, -0.3),
  ];
  const bob = tr.mesh(new THREE.LatheGeometry(bobPts, 28), mats.brass);
  bobGroup.add(bob);
  const bobRing = tr.mesh(new THREE.TorusGeometry(0.25, 0.018, 10, 28), mats.chrome);
  bobRing.rotation.x = Math.PI / 2;
  bobGroup.add(bobRing);
  pivot.add(bobGroup);

  // Swing arc preview dots (InstancedMesh)
  const arcCount = 19;
  const arcMesh = new THREE.InstancedMesh(
    tr.geo(new THREE.SphereGeometry(0.026, 8, 8)),
    tr.mat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })),
    arcCount,
  );
  arcMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(arcMesh);

  let phase = 0;
  return {
    group,
    shadowRadius: 2.2,
    cameraPresets: {
      hero: { pos: [0.0, 2.5, 6.2], target: [0, 2.1, 0] },
      top: { pos: [0.0, 7.2, 2.2], target: [0, 2.0, 0] },
      detail: { pos: [1.5, 1.4, 2.8], target: [0, 1.5, 0.2] },
    },
    tick: (_elapsed, dt, sim) => {
      const L = Math.max(0.4, sim.pendLength);
      const visualLen = 1.0 + (L - 0.4) * 1.15;
      const omega = Math.sqrt(sim.pendGravity / L);
      if (sim.playing) phase += dt * omega;
      const maxAmp = 0.52;
      const theta = Math.sin(phase) * maxAmp;
      pivot.rotation.z = theta;

      wire.scale.set(1, visualLen, 1);
      wire.position.y = -visualLen / 2;
      bobGroup.position.y = -visualLen;

      for (let i = 0; i < arcCount; i++) {
        const frac = i / (arcCount - 1) - 0.5;
        const a = frac * 2 * maxAmp;
        _dummy.position.set(Math.sin(a) * visualLen, 4.05 - Math.cos(a) * visualLen, 0.2);
        const nearBob = 1 - Math.min(1, Math.abs(a - theta) / 0.35);
        _dummy.scale.setScalar(0.6 + nearBob * 1.2);
        _dummy.updateMatrix();
        arcMesh.setMatrixAt(i, _dummy.matrix);
      }
      arcMesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 3. PROJECTILE MOTION (PHYSICS 5054)
// ============================================================================
function buildProjectileScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Calibrated ballistic runway strip
  const rulerTex = tr.tex(createRulerTexture());
  const ruler = tr.mesh(new THREE.BoxGeometry(8.4, 0.06, 0.9), tr.mat(new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.55 })), false, true);
  ruler.position.set(0.2, 0.03, 0.72);
  group.add(ruler);

  // Cannon carriage + twin spoked wheels
  const carriage = new THREE.Group();
  carriage.position.set(-3.4, 0.0, 0);
  group.add(carriage);

  const cheekGeo = new THREE.BoxGeometry(0.95, 0.36, 0.09);
  for (const sz of [-0.22, 0.22]) {
    const cheek = tr.mesh(cheekGeo.clone(), mats.wood);
    cheek.position.set(0, 0.34, sz);
    carriage.add(cheek);
    const wheel = tr.mesh(new THREE.TorusGeometry(0.28, 0.045, 10, 24), mats.castIron);
    wheel.position.set(0.08, 0.3, sz * 1.5);
    carriage.add(wheel);
    const hub = tr.mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 14), mats.brass);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0.08, 0.3, sz * 1.5);
    carriage.add(hub);
  }
  cheekGeo.dispose();

  // Elevating tapered cannon barrel (LatheGeometry)
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0.05, 0.52, 0);
  carriage.add(barrelPivot);

  const barrelPts = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.18, -0.2),
    new THREE.Vector2(0.2, 0.0),
    new THREE.Vector2(0.15, 0.68),
    new THREE.Vector2(0.175, 0.85),
    new THREE.Vector2(0.11, 0.88),
  ];
  const barrel = tr.mesh(new THREE.LatheGeometry(barrelPts, 24), mats.anodizedSlate);
  barrel.rotation.z = -Math.PI / 2;
  barrelPivot.add(barrel);

  for (const bx of [0.02, 0.46, 0.82]) {
    const band = tr.mesh(new THREE.TorusGeometry(bx === 0.02 ? 0.195 : bx === 0.46 ? 0.165 : 0.175, 0.02, 8, 22), mats.brass);
    band.rotation.y = Math.PI / 2;
    band.position.x = bx;
    barrelPivot.add(band);
  }

  // Steel projectile ball + muzzle flash
  const ball = tr.mesh(new THREE.SphereGeometry(0.13, 18, 18), mats.copper);
  group.add(ball);

  const flashMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 }));
  const flash = tr.mesh(new THREE.SphereGeometry(0.28, 12, 12), flashMat, false, false);
  flash.visible = false;
  group.add(flash);

  // Target bullseye disc seated on runway
  const targetTex = tr.tex(createTargetTexture());
  const targetDisc = tr.mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.04, 28),
    tr.mat(new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.4 })),
    false,
    true,
  );
  targetDisc.position.set(2.0, 0.02, 0);
  group.add(targetDisc);

  // Parabolic trajectory dots (InstancedMesh)
  const dotCount = 30;
  const dots = new THREE.InstancedMesh(
    tr.geo(new THREE.SphereGeometry(0.042, 8, 8)),
    tr.mat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })),
    dotCount,
  );
  dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(dots);

  let flightT = 0;
  let lastNonce = -1;
  const SCALE = 0.11;
  const G = 9.81;

  return {
    group,
    shadowRadius: 4.1,
    cameraPresets: {
      hero: { pos: [0.0, 2.8, 7.6], target: [0.0, 1.4, 0] },
      top: { pos: [0.0, 9.2, 1.5], target: [0.0, 0.2, 0] },
      detail: { pos: [-2.2, 1.4, 2.4], target: [-3.1, 0.65, 0] },
    },
    tick: (_elapsed, dt, sim) => {
      const rad = (sim.projAngle * Math.PI) / 180;
      barrelPivot.rotation.z = rad;

      const vx = sim.projSpeed * Math.cos(rad);
      const vy = sim.projSpeed * Math.sin(rad);
      const tof = (2 * vy) / G;
      const startX = -3.35 + Math.cos(rad) * 0.85;
      const startY = 0.52 + Math.sin(rad) * 0.85;

      if (sim.projFireNonce !== lastNonce) {
        lastNonce = sim.projFireNonce;
        flightT = 0;
      }
      if (sim.playing) {
        flightT += dt * 1.15;
        if (flightT > tof + 0.55) flightT = 0;
      }

      const clampedT = Math.min(flightT, tof);
      ball.position.set(
        startX + vx * clampedT * SCALE,
        Math.max(0.13, startY + (vy * clampedT - 0.5 * G * clampedT * clampedT) * SCALE),
        0,
      );

      if (flightT < 0.12 && sim.playing) {
        flash.visible = true;
        flash.position.set(startX, startY, 0);
        flash.scale.setScalar(1 + flightT * 6);
        flashMat.opacity = 1 - flightT / 0.12;
      } else {
        flash.visible = false;
      }

      targetDisc.position.x = startX + vx * tof * SCALE;

      for (let i = 0; i < dotCount; i++) {
        const ti = (i / (dotCount - 1)) * tof;
        const px = startX + vx * ti * SCALE;
        const py = Math.max(0.06, startY + (vy * ti - 0.5 * G * ti * ti) * SCALE);
        _dummy.position.set(px, py, 0);
        _dummy.scale.setScalar(ti <= clampedT ? 1.1 : 0.72);
        _dummy.updateMatrix();
        dots.setMatrixAt(i, _dummy.matrix);
      }
      dots.instanceMatrix.needsUpdate = true;
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 4. DC CIRCUIT & OHM'S LAW (PHYSICS 5054)
// ============================================================================
function buildCircuitScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Insulated circuit mounting board
  const board = tr.mesh(new THREE.BoxGeometry(5.6, 0.14, 3.6), mats.castIron);
  board.position.set(0, 0.07, 0);
  group.add(board);

  // Dual battery cells in holder (left side)
  const holder = tr.mesh(new THREE.BoxGeometry(0.95, 0.18, 1.35), mats.darkRubber);
  holder.position.set(-2.05, 0.22, 0);
  group.add(holder);
  for (const bx of [-2.22, -1.88]) {
    const body = tr.mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.92, 18), mats.anodizedSlate);
    body.rotation.x = Math.PI / 2;
    body.position.set(bx, 0.36, 0);
    group.add(body);
    const cap = tr.mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.26, 18), mats.copper);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(bx, 0.36, -0.34);
    group.add(cap);
    const nub = tr.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12), mats.brass);
    nub.rotation.x = Math.PI / 2;
    nub.position.set(bx, 0.36, -0.5);
    group.add(nub);
  }

  // Knife switch (bottom edge)
  const swBase = tr.mesh(new THREE.BoxGeometry(1.05, 0.12, 0.48), mats.darkRubber);
  swBase.position.set(-0.35, 0.2, 1.25);
  group.add(swBase);
  const swPostL = tr.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), mats.brass);
  swPostL.position.set(-0.72, 0.32, 1.25);
  group.add(swPostL);
  const swPostR = tr.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), mats.brass);
  swPostR.position.set(0.02, 0.32, 1.25);
  group.add(swPostR);

  const bladePivot = new THREE.Group();
  bladePivot.position.set(-0.72, 0.36, 1.25);
  group.add(bladePivot);
  const blade = tr.mesh(new THREE.BoxGeometry(0.76, 0.04, 0.09), mats.brass);
  blade.position.set(0.38, 0, 0);
  bladePivot.add(blade);
  const swHandle = tr.mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.22, 12), mats.redPlastic);
  swHandle.rotation.z = Math.PI / 2;
  swHandle.position.set(0.84, 0.02, 0);
  bladePivot.add(swHandle);

  // Sliding wire-wound rheostat (top edge)
  const rheoTube = tr.mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.85, 22), mats.porcelain);
  rheoTube.rotation.z = Math.PI / 2;
  rheoTube.position.set(0.0, 0.48, -1.25);
  group.add(rheoTube);
  const coilMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.42 }));
  const coilSleeve = tr.mesh(new THREE.CylinderGeometry(0.232, 0.232, 1.55, 24), coilMat);
  coilSleeve.rotation.z = Math.PI / 2;
  coilSleeve.position.set(0.0, 0.48, -1.25);
  group.add(coilSleeve);
  const slideBar = tr.mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.95, 12), mats.chrome);
  slideBar.rotation.z = Math.PI / 2;
  slideBar.position.set(0.0, 0.84, -1.25);
  group.add(slideBar);
  for (const rx of [-0.95, 0.95]) {
    const leg = tr.mesh(new THREE.BoxGeometry(0.14, 0.78, 0.48), mats.anodizedSlate);
    leg.position.set(rx, 0.5, -1.25);
    group.add(leg);
  }
  const wiper = tr.mesh(new THREE.BoxGeometry(0.24, 0.28, 0.34), mats.darkRubber);
  wiper.position.set(0.0, 0.82, -1.25);
  group.add(wiper);

  // Filament lamp assembly (right side)
  const socket = tr.mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 20), mats.porcelain);
  socket.position.set(2.05, 0.26, 0);
  group.add(socket);
  const screwBase = tr.mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.22, 18), mats.brass);
  screwBase.position.set(2.05, 0.46, 0);
  group.add(screwBase);
  const bulbPts = [
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.24, 0.2),
    new THREE.Vector2(0.36, 0.48),
    new THREE.Vector2(0.32, 0.74),
    new THREE.Vector2(0.14, 0.88),
    new THREE.Vector2(0.0, 0.92),
  ];
  const bulbGlass = tr.mesh(new THREE.LatheGeometry(bulbPts, 24), mats.glass, false, false);
  bulbGlass.position.set(2.05, 0.54, 0);
  bulbGlass.renderOrder = 3;
  group.add(bulbGlass);

  const filMat = tr.mat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
  );
  const filCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 0.58, 0),
    new THREE.Vector3(-0.09, 0.96, 0),
    new THREE.Vector3(0.0, 1.12, 0.04),
    new THREE.Vector3(0.09, 0.96, 0),
    new THREE.Vector3(0.07, 0.58, 0),
  ]);
  const filament = tr.mesh(new THREE.TubeGeometry(filCurve, 20, 0.02, 8, false), filMat, false, false);
  filament.position.x = 2.05;
  group.add(filament);

  const glowMat = tr.mat(
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.0, depthWrite: false }),
  );
  const glowHalo = tr.mesh(new THREE.SphereGeometry(0.62, 18, 18), glowMat, false, false);
  glowHalo.position.set(2.05, 1.0, 0);
  group.add(glowHalo);

  // Analog moving-coil ammeter (bottom-right)
  const meter = tr.mesh(new THREE.BoxGeometry(0.96, 0.72, 0.72), mats.anodizedSlate);
  meter.position.set(1.15, 0.48, 1.12);
  meter.rotation.x = -0.35;
  group.add(meter);
  const dialTex = tr.tex(createGaugeDialTexture('AMMETER', 'A', 6, 6));
  const dial = tr.mesh(new THREE.PlaneGeometry(0.82, 0.58), tr.mat(new THREE.MeshBasicMaterial({ map: dialTex })), false, false);
  dial.position.set(1.15, 0.54, 1.48);
  dial.rotation.x = -0.35;
  group.add(dial);
  const needlePivot = new THREE.Group();
  needlePivot.position.set(1.15, 0.44, 1.52);
  needlePivot.rotation.x = -0.35;
  group.add(needlePivot);
  const needle = tr.mesh(new THREE.BoxGeometry(0.024, 0.34, 0.015), mats.redPlastic, false, false);
  needle.position.y = 0.16;
  needlePivot.add(needle);

  // Rectangular wire path + electron drift beads (InstancedMesh)
  const loopPts = [
    new THREE.Vector3(-2.05, 0.24, -1.25),
    new THREE.Vector3(2.05, 0.24, -1.25),
    new THREE.Vector3(2.05, 0.24, 1.25),
    new THREE.Vector3(-2.05, 0.24, 1.25),
    new THREE.Vector3(-2.05, 0.24, -1.25),
  ];
  const wireMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 }));
  const wireLoop = tr.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loopPts), 64, 0.028, 8, false), wireMat, false, false);
  group.add(wireLoop);

  const eCount = 28;
  const eMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const electrons = new THREE.InstancedMesh(tr.geo(new THREE.SphereGeometry(0.052, 10, 10)), eMat, eCount);
  electrons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(electrons);

  let drift = 0;
  const segLen = [4.1, 2.5, 4.1, 2.5];
  const perim = 13.2;

  return {
    group,
    shadowRadius: 3.1,
    cameraPresets: {
      hero: { pos: [0.0, 3.8, 5.2], target: [0, 0.4, 0] },
      top: { pos: [0.0, 6.8, 0.4], target: [0, 0.2, 0] },
      detail: { pos: [2.9, 1.7, 2.1], target: [1.9, 0.85, 0.2] },
    },
    tick: (_elapsed, dt, sim) => {
      const { currentAmps, powerWatts } = computeOhmsLaw(sim.volt, sim.resOhm, sim.circuitClosed);
      bladePivot.rotation.z = THREE.MathUtils.lerp(bladePivot.rotation.z, sim.circuitClosed ? 0 : 0.72, Math.min(1, dt * 12));
      const rFrac = (sim.resOhm - 2) / 18;
      wiper.position.x = -0.72 + rFrac * 1.44;

      const brightness = Math.min(1, powerWatts / 48);
      filMat.emissiveIntensity = sim.circuitClosed ? 0.6 + brightness * 5.2 : 0.02;
      glowMat.opacity = sim.circuitClosed ? brightness * 0.42 : 0;

      const needleFrac = Math.min(1, currentAmps / 6);
      const targetAngle = 1.15 - needleFrac * 2.3;
      needlePivot.rotation.z = THREE.MathUtils.lerp(needlePivot.rotation.z, targetAngle, Math.min(1, dt * 10));

      if (sim.playing && sim.circuitClosed) {
        drift = (drift + dt * (0.4 + currentAmps * 0.55)) % perim;
      }
      eMat.color.setHex(sim.circuitClosed ? 0x38bdf8 : 0x64748b);
      for (let i = 0; i < eCount; i++) {
        let d = (drift + (i / eCount) * perim) % perim;
        let x = -2.05;
        let z = -1.25;
        if (d < segLen[0]) {
          x = -2.05 + d;
        } else if (d < segLen[0] + segLen[1]) {
          d -= segLen[0];
          x = 2.05;
          z = -1.25 + d;
        } else if (d < segLen[0] + segLen[1] + segLen[2]) {
          d -= segLen[0] + segLen[1];
          x = 2.05 - d;
          z = 1.25;
        } else {
          d -= segLen[0] + segLen[1] + segLen[2];
          z = 1.25 - d;
        }
        _dummy.position.set(x, 0.28, z);
        _dummy.scale.setScalar(sim.circuitClosed ? 1.0 : 0.7);
        _dummy.updateMatrix();
        electrons.setMatrixAt(i, _dummy.matrix);
      }
      electrons.instanceMatrix.needsUpdate = true;
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 5. OPTICS: SNELL'S LAW & TOTAL INTERNAL REFLECTION (PHYSICS 5054)
// ============================================================================
function buildOpticsScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Turntable circular protractor disc
  const protRim = tr.mesh(new THREE.CylinderGeometry(2.85, 2.95, 0.16, 48), mats.castIron);
  protRim.position.y = 0.08;
  group.add(protRim);

  const protTex = tr.tex(createProtractorTexture(true));
  const protFace = tr.mesh(
    new THREE.CircleGeometry(2.74, 48),
    tr.mat(new THREE.MeshStandardMaterial({ map: protTex, roughness: 0.45 })),
    false,
    true,
  );
  protFace.rotation.x = -Math.PI / 2;
  protFace.position.y = 0.165;
  group.add(protFace);

  // Lower/upper semicircular refractive glass block (ExtrudeGeometry)
  const semiShape = new THREE.Shape();
  semiShape.absarc(0, 0, 1.45, Math.PI, 0, false);
  semiShape.lineTo(-1.45, 0);
  const blockGeo = new THREE.ExtrudeGeometry(semiShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  blockGeo.rotateX(Math.PI / 2);
  const lowerBlock = tr.mesh(blockGeo, mats.glass, false, false);
  lowerBlock.position.set(0, 0.82, 0);
  lowerBlock.renderOrder = 3;
  group.add(lowerBlock);

  // Machined laser emitter housing on rotating arm
  const laserPivot = new THREE.Group();
  laserPivot.position.set(0, 0.48, 0);
  group.add(laserPivot);

  const laserBody = tr.mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.72, 20), mats.brass);
  laserBody.rotation.x = Math.PI / 2;
  laserBody.position.set(0, 0, -2.55);
  laserPivot.add(laserBody);
  const laserCollar = tr.mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 16), mats.castIron);
  laserCollar.rotation.x = Math.PI / 2;
  laserCollar.position.set(0, 0, -2.42);
  laserPivot.add(laserCollar);
  const emitter = tr.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 14), tr.mat(new THREE.MeshBasicMaterial({ color: 0xf43f5e })), false, false);
  emitter.rotation.x = Math.PI / 2;
  emitter.position.set(0, 0, -2.18);
  laserPivot.add(emitter);

  // Three laser beams (incident, reflected, refracted) — unit-height cylinders scaled in place!
  const beamGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 12);
  const incMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
  const refMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.45 }));
  const trnMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  const incBeam = tr.mesh(beamGeo.clone(), incMat, false, false);
  const refBeam = tr.mesh(beamGeo.clone(), refMat, false, false);
  const trnBeam = tr.mesh(beamGeo.clone(), trnMat, false, false);
  beamGeo.dispose();
  group.add(incBeam, refBeam, trnBeam);

  // Subtle boundary interface highlight line
  const boundary = tr.mesh(
    new THREE.BoxGeometry(5.3, 0.02, 0.025),
    tr.mat(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.65 })),
    false,
    false,
  );
  boundary.position.set(0, 0.18, 0);
  group.add(boundary);

  return {
    group,
    shadowRadius: 3.0,
    cameraPresets: {
      hero: { pos: [0.0, 4.4, 4.8], target: [0, 0.25, 0] },
      top: { pos: [0.0, 6.9, 0.2], target: [0, 0.15, 0] },
      detail: { pos: [2.4, 1.8, 2.2], target: [0, 0.45, 0] },
    },
    tick: (_elapsed, _dt, sim) => {
      // Flip glass block onto the denser medium side (z < 0 is incident medium n1, z > 0 is n2)
      lowerBlock.rotation.y = sim.opticsN1 > sim.opticsN2 ? Math.PI : 0;

      const radI = (sim.incidentDeg * Math.PI) / 180;
      const snell = computeSnellRefraction(sim.incidentDeg, sim.opticsN1, sim.opticsN2);
      laserPivot.rotation.y = radI;

      const y = 0.48;
      _vA.set(-Math.sin(radI) * 2.18, y, -Math.cos(radI) * 2.18);
      _vB.set(0, y, 0);
      alignCylinderBetween(incBeam, _vA, _vB);

      // Reflected ray
      _vA.set(0, y, 0);
      _vB.set(Math.sin(radI) * 2.65, y, -Math.cos(radI) * 2.65);
      alignCylinderBetween(refBeam, _vA, _vB);
      refMat.opacity = snell.totalInternalReflection ? 1.0 : 0.32;
      refMat.color.setHex(snell.totalInternalReflection ? 0xf43f5e : 0xfb923c);

      // Refracted ray
      if (!snell.totalInternalReflection && snell.refractedDeg !== null) {
        const radR = (snell.refractedDeg * Math.PI) / 180;
        _vA.set(0, y, 0);
        _vB.set(Math.sin(radR) * 2.65, y, Math.cos(radR) * 2.65);
        alignCylinderBetween(trnBeam, _vA, _vB);
      } else {
        trnBeam.visible = false;
      }
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 6. KINETIC PARTICLE THEORY & GAS LAWS (PHYSICS 5054 / CHEM 5070)
// ============================================================================
function buildGasScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Machined aluminum heater base + glowing coil
  const base = tr.mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.34, 32), mats.castIron);
  base.position.y = 0.17;
  group.add(base);
  const coilMat = tr.mat(
    new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xef4444, emissiveIntensity: 0.2, roughness: 0.35 }),
  );
  const coil = tr.mesh(new THREE.TorusGeometry(0.75, 0.08, 12, 32), coilMat);
  coil.rotation.x = Math.PI / 2;
  coil.position.y = 0.38;
  group.add(coil);

  // Borosilicate flanged glass cylinder + 4 brass tie rods
  const cylR = 1.08;
  const cylH = 3.1;
  const cyl = tr.mesh(new THREE.CylinderGeometry(cylR, cylR, cylH, 32, 1, true), mats.glass, false, false);
  cyl.position.y = 0.4 + cylH / 2;
  cyl.renderOrder = 3;
  group.add(cyl);

  const topFlange = tr.mesh(new THREE.TorusGeometry(cylR + 0.06, 0.06, 10, 32), mats.anodizedSlate);
  topFlange.rotation.x = Math.PI / 2;
  topFlange.position.y = 0.4 + cylH;
  group.add(topFlange);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rx = Math.cos(ang) * 1.28;
    const rz = Math.sin(ang) * 1.28;
    const tie = tr.mesh(new THREE.CylinderGeometry(0.032, 0.032, cylH + 0.2, 10), mats.brass);
    tie.position.set(rx, 0.4 + cylH / 2, rz);
    group.add(tie);
  }

  // Sliding piston assembly with O-rings
  const piston = new THREE.Group();
  group.add(piston);
  const disc = tr.mesh(new THREE.CylinderGeometry(cylR - 0.04, cylR - 0.04, 0.24, 30), mats.anodizedSlate);
  piston.add(disc);
  for (const oy of [-0.07, 0.07]) {
    const oring = tr.mesh(new THREE.TorusGeometry(cylR - 0.03, 0.032, 10, 30), mats.darkRubber);
    oring.rotation.x = Math.PI / 2;
    oring.position.y = oy;
    piston.add(oring);
  }
  const stem = tr.mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 16), mats.chrome);
  stem.position.y = 0.78;
  piston.add(stem);
  const handle = tr.mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 24), mats.brass);
  handle.position.y = 1.5;
  piston.add(handle);

  // Side analog Bourdon pressure gauge
  const pipe = tr.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 12), mats.brass);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(1.42, 0.78, 0);
  group.add(pipe);
  const gaugeCase = tr.mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.18, 28), mats.brass);
  gaugeCase.rotation.x = Math.PI / 2;
  gaugeCase.position.set(1.88, 1.25, 0);
  group.add(gaugeCase);
  const gTex = tr.tex(createGaugeDialTexture('PRESSURE', 'kPa', 800, 4));
  const gFace = tr.mesh(new THREE.CircleGeometry(0.46, 28), tr.mat(new THREE.MeshBasicMaterial({ map: gTex })), false, false);
  gFace.position.set(1.88, 1.25, 0.1);
  group.add(gFace);
  const gNeedlePivot = new THREE.Group();
  gNeedlePivot.position.set(1.88, 1.2, 0.12);
  group.add(gNeedlePivot);
  const gNeedle = tr.mesh(new THREE.BoxGeometry(0.025, 0.34, 0.015), mats.redPlastic, false, false);
  gNeedle.position.y = 0.16;
  gNeedlePivot.add(gNeedle);

  // 42 bouncing gas particles (InstancedMesh)
  const pCount = 42;
  const pMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.2 }));
  const particles = new THREE.InstancedMesh(tr.geo(new THREE.SphereGeometry(0.08, 12, 12)), pMat, pCount);
  particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(particles);

  const posX = new Float32Array(pCount);
  const posY = new Float32Array(pCount);
  const posZ = new Float32Array(pCount);
  const velX = new Float32Array(pCount);
  const velY = new Float32Array(pCount);
  const velZ = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    const ang = i * 2.39996;
    const rad = 0.2 + ((i * 0.17) % 0.65);
    posX[i] = Math.cos(ang) * rad;
    posZ[i] = Math.sin(ang) * rad;
    posY[i] = 0.55 + ((i * 0.23) % 1.4);
    velX[i] = Math.cos(ang * 1.7) * 0.9;
    velY[i] = (i % 2 === 0 ? 1 : -1) * (0.6 + (i % 5) * 0.18);
    velZ[i] = Math.sin(ang * 1.3) * 0.9;
  }

  return {
    group,
    shadowRadius: 2.3,
    cameraPresets: {
      hero: { pos: [2.8, 3.0, 5.2], target: [0.3, 1.85, 0] },
      top: { pos: [0.3, 7.2, 1.6], target: [0.3, 1.2, 0] },
      detail: { pos: [2.5, 1.6, 2.3], target: [1.5, 1.2, 0] },
    },
    tick: (_elapsed, dt, sim) => {
      const volFrac = sim.gasVolPct / 100;
      const ceilingY = 0.45 + Math.max(0.25, volFrac) * (cylH - 0.3);
      piston.position.y = THREE.MathUtils.lerp(piston.position.y, ceilingY + 0.12, Math.min(1, dt * 10));

      const tNorm = Math.max(0, Math.min(1, (sim.gasTempK - 150) / 450));
      coilMat.emissiveIntensity = tNorm * 3.4;
      _colorA.setHex(0x38bdf8).lerp(_colorB.setHex(0xf97316), tNorm);
      pMat.color.copy(_colorA);
      pMat.emissive.copy(_colorA);

      const pressure = (101.3 * (sim.gasTempK / 300)) / Math.max(0.15, volFrac);
      const pFrac = Math.min(1, pressure / 800);
      gNeedlePivot.rotation.z = THREE.MathUtils.lerp(gNeedlePivot.rotation.z, 1.8 - pFrac * 3.6, Math.min(1, dt * 10));

      const speed = Math.sqrt(sim.gasTempK / 300) * 1.45;
      const maxR = cylR - 0.14;
      const minY = 0.5;
      const maxY = Math.max(minY + 0.25, piston.position.y - 0.2);

      for (let i = 0; i < pCount; i++) {
        if (sim.playing) {
          posX[i] += velX[i] * speed * dt;
          posY[i] += velY[i] * speed * dt;
          posZ[i] += velZ[i] * speed * dt;
        }
        const r = Math.hypot(posX[i], posZ[i]);
        if (r > maxR) {
          const nx = posX[i] / r;
          const nz = posZ[i] / r;
          posX[i] = nx * maxR;
          posZ[i] = nz * maxR;
          const dot = velX[i] * nx + velZ[i] * nz;
          velX[i] -= 2 * dot * nx;
          velZ[i] -= 2 * dot * nz;
        }
        if (posY[i] < minY) {
          posY[i] = minY;
          velY[i] = Math.abs(velY[i]);
        } else if (posY[i] > maxY) {
          posY[i] = maxY;
          velY[i] = -Math.abs(velY[i]);
        }
        _dummy.position.set(posX[i], posY[i], posZ[i]);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        particles.setMatrixAt(i, _dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 7. ELECTROLYSIS CELL (CHEMISTRY 5070)
// ============================================================================
function buildElectrolysisScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Tray + glass electrolytic tank
  const tray = tr.mesh(new THREE.BoxGeometry(3.2, 0.14, 2.2), mats.castIron);
  tray.position.set(-0.45, 0.07, 0);
  group.add(tray);

  const tank = tr.mesh(new THREE.BoxGeometry(2.6, 1.95, 1.65), mats.glass, false, false);
  tank.position.set(-0.45, 1.12, 0);
  tank.renderOrder = 3;
  group.add(tank);

  const solMat = tr.mat(
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.56, roughness: 0.12, clearcoat: 0.8 }),
  );
  const solution = tr.mesh(new THREE.BoxGeometry(2.46, 1.45, 1.52), solMat, false, true);
  solution.position.set(-0.45, 0.88, 0);
  group.add(solution);

  // Electrode bridge + cathode (- left) & anode (+ right)
  const bridge = tr.mesh(new THREE.BoxGeometry(2.75, 0.12, 0.42), mats.darkRubber);
  bridge.position.set(-0.45, 2.15, 0);
  group.add(bridge);

  const cathode = tr.mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.95, 18), mats.graphite);
  cathode.position.set(-1.12, 1.38, 0);
  group.add(cathode);

  const depositMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0xc87544, metalness: 0.88, roughness: 0.25 }));
  const deposit = tr.mesh(new THREE.CylinderGeometry(0.145, 0.145, 1.15, 18), depositMat, false, false);
  deposit.position.set(-1.12, 0.98, 0);
  group.add(deposit);

  const anode = tr.mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.95, 18), mats.graphite);
  anode.position.set(0.22, 1.38, 0);
  group.add(anode);

  // Terminal clips (- black, + red)
  const clipNeg = tr.mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), mats.darkRubber);
  clipNeg.position.set(-1.12, 2.42, 0);
  group.add(clipNeg);
  const clipPos = tr.mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), mats.redPlastic);
  clipPos.position.set(0.22, 2.42, 0);
  group.add(clipPos);

  // Lab DC Power Pack
  const psu = tr.mesh(new THREE.BoxGeometry(1.35, 1.25, 1.05), mats.anodizedSlate);
  psu.position.set(2.05, 0.64, 0);
  group.add(psu);
  const psuTex = tr.tex(createTextPlateTexture('DC 6.0 V', 'POWER SUPPLY', '#34d399'));
  const psuFace = tr.mesh(new THREE.PlaneGeometry(1.05, 0.42), tr.mat(new THREE.MeshBasicMaterial({ map: psuTex })), false, false);
  psuFace.position.set(2.05, 0.88, 0.535);
  group.add(psuFace);
  const ledMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  const psuLed = tr.mesh(new THREE.SphereGeometry(0.06, 12, 12), ledMat, false, false);
  psuLed.position.set(1.62, 0.42, 0.54);
  group.add(psuLed);

  // Insulated DC leads
  const negLead = tr.mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.12, 2.48, 0),
        new THREE.Vector3(-0.6, 3.05, -0.45),
        new THREE.Vector3(1.5, 2.2, -0.4),
        new THREE.Vector3(1.85, 0.42, 0.52),
      ]),
      28,
      0.025,
      8,
      false,
    ),
    mats.blackWire,
    false,
    false,
  );
  const posLead = tr.mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.22, 2.48, 0),
        new THREE.Vector3(0.85, 2.75, 0.2),
        new THREE.Vector3(1.7, 1.8, 0.4),
        new THREE.Vector3(2.25, 0.42, 0.52),
      ]),
      28,
      0.025,
      8,
      false,
    ),
    mats.redPlastic,
    false,
    false,
  );
  group.add(negLead, posLead);

  // Rising gas bubbles (InstancedMesh) & drifting ions (InstancedMesh)
  const bCount = 32;
  const bMat = tr.mat(new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 }));
  const bubbles = new THREE.InstancedMesh(tr.geo(new THREE.SphereGeometry(0.042, 8, 8)), bMat, bCount);
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(bubbles);

  const iCount = 24;
  const iGeo = tr.geo(new THREE.SphereGeometry(0.055, 10, 10));
  const iMat = tr.mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 }));
  const ions = new THREE.InstancedMesh(iGeo, iMat, iCount);
  ions.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(ions);

  let depositAmt = 0;

  return {
    group,
    shadowRadius: 2.8,
    cameraPresets: {
      hero: { pos: [0.4, 2.6, 5.2], target: [0.1, 1.15, 0] },
      top: { pos: [0.2, 6.2, 1.4], target: [0.1, 0.8, 0] },
      detail: { pos: [-0.45, 1.45, 2.65], target: [-0.45, 1.05, 0] },
    },
    tick: (elapsed, dt, sim) => {
      if (sim.electrolyte === 'cuso4') {
        solMat.color.setHex(0x0284c7);
        depositMat.color.setHex(0xc87544);
        bMat.color.setHex(0xf8fafc);
      } else if (sim.electrolyte === 'nacl') {
        solMat.color.setHex(0x67e8f9);
        bMat.color.setHex(0xbef264);
      } else {
        solMat.color.setHex(0xf59e0b);
        depositMat.color.setHex(0x94a3b8);
        bMat.color.setHex(0x9a3412);
      }

      ledMat.color.setHex(sim.elecPower ? 0x10b981 : 0x475569);

      const hasMetalDeposit = sim.electrolyte !== 'nacl';
      if (hasMetalDeposit && sim.elecPower && sim.playing) {
        depositAmt = Math.min(1, depositAmt + dt * 0.14);
      } else if (!hasMetalDeposit) {
        depositAmt = 0;
      }
      deposit.visible = depositAmt > 0.02;
      deposit.scale.set(0.82 + depositAmt * 0.25, Math.max(0.05, depositAmt), 0.82 + depositAmt * 0.25);

      for (let i = 0; i < bCount; i++) {
        const atCathode = i % 2 === 0;
        const activeSide = sim.electrolyte === 'nacl' ? true : !atCathode;
        if (!sim.elecPower || !activeSide) {
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          bubbles.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const cx = atCathode ? -1.12 : 0.22;
        const cycle = (elapsed * (0.9 + (i % 4) * 0.22) + i * 0.13) % 1;
        const ang = i * 1.9 + elapsed * 3;
        _dummy.position.set(cx + Math.cos(ang) * 0.16, 0.35 + cycle * 1.25, Math.sin(ang) * 0.16);
        _dummy.scale.setScalar(0.55 + cycle * 0.65);
        _dummy.updateMatrix();
        bubbles.setMatrixAt(i, _dummy.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < iCount; i++) {
        const isCation = i % 2 === 0;
        const phase = sim.elecPower ? ((elapsed * 0.45 + i * 0.19) % 1) : (i / iCount);
        const x = isCation ? 0.15 - phase * 1.15 : -1.0 + phase * 1.15;
        const y = 0.4 + ((i * 0.29) % 1.0);
        const z = Math.sin(elapsed * 1.8 + i) * 0.48;
        _dummy.position.set(x, y, z);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        ions.setMatrixAt(i, _dummy.matrix);
        _colorA.setHex(isCation ? 0xfb7185 : 0x38bdf8);
        ions.setColorAt(i, _colorA);
      }
      ions.instanceMatrix.needsUpdate = true;
      if (ions.instanceColor) ions.instanceColor.needsUpdate = true;
    },
    dispose: () => tr.dispose(),
  };
}

// ============================================================================
// 8. DIGITAL LOGIC GATE PCB (COMPUTER SCIENCE 2210)
// ============================================================================
function buildLogicScene(mats: SharedLabMaterials): BuiltLabScene {
  const tr = new SceneTracker();
  const group = new THREE.Group();

  // Emerald fiberglass PCB on 4 brass standoffs
  const pcbTex = tr.tex(createPcbTexture());
  const pcbMat = tr.mat(new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.42, metalness: 0.12 }));
  const pcb = tr.mesh(new THREE.BoxGeometry(5.4, 0.14, 3.4), pcbMat);
  pcb.position.y = 0.28;
  group.add(pcb);

  for (const [sx, sz] of [[-2.42, -1.42], [2.42, -1.42], [-2.42, 1.42], [2.42, 1.42]]) {
    const standoff = tr.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 6), mats.brass);
    standoff.position.set(sx, 0.12, sz);
    group.add(standoff);
  }

  // DIP-14 IC chip + gull-wing metallic pins + smoothing capacitors + crystal oscillator
  const icBody = tr.mesh(new THREE.BoxGeometry(1.15, 0.26, 0.85), mats.darkRubber);
  icBody.position.set(0, 0.48, 0);
  group.add(icBody);
  const icNotch = tr.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.27, 12), mats.castIron);
  icNotch.position.set(-0.56, 0.48, 0);
  group.add(icNotch);
  const icPlateTex = tr.tex(createTextPlateTexture('74HC86', 'LOGIC CORE', '#38bdf8'));
  const icPlate = tr.mesh(new THREE.PlaneGeometry(0.76, 0.34), tr.mat(new THREE.MeshBasicMaterial({ map: icPlateTex })), false, false);
  icPlate.rotation.x = -Math.PI / 2;
  icPlate.position.set(0.05, 0.614, 0);
  group.add(icPlate);
  for (let p = 0; p < 7; p++) {
    const px = -0.45 + p * 0.15;
    for (const sz of [-0.46, 0.46]) {
      const pin = tr.mesh(new THREE.BoxGeometry(0.045, 0.18, 0.08), mats.chrome);
      pin.position.set(px, 0.42, sz);
      group.add(pin);
    }
  }
  // Electrolytic capacitors + quartz crystal oscillator
  const capGeo = tr.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 18));
  const capTopGeo = tr.geo(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16));
  for (const [cx, cz] of [[-0.55, -1.18], [-0.18, -1.18], [0.55, 1.18]]) {
    const cap = new THREE.Mesh(capGeo, mats.anodizedSlate);
    cap.position.set(cx, 0.52, cz);
    cap.castShadow = true;
    group.add(cap);
    const top = new THREE.Mesh(capTopGeo, mats.chrome);
    top.position.set(cx, 0.695, cz);
    group.add(top);
  }
  const xtal = tr.mesh(new THREE.BoxGeometry(0.38, 0.18, 0.18), mats.chrome);
  xtal.position.set(0.38, 0.44, -1.18);
  group.add(xtal);

  // Input toggle switches A & B
  const makeToggle = (z: number) => {
    const mount = tr.mesh(new THREE.BoxGeometry(0.52, 0.18, 0.36), mats.anodizedSlate);
    mount.position.set(-1.95, 0.44, z);
    group.add(mount);
    const pivot = new THREE.Group();
    pivot.position.set(-1.95, 0.54, z);
    group.add(pivot);
    const bat = tr.mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.44, 12), mats.chrome);
    bat.position.y = 0.22;
    pivot.add(bat);
    const tip = tr.mesh(new THREE.SphereGeometry(0.06, 12, 12), mats.brass);
    tip.position.y = 0.44;
    pivot.add(tip);
    return pivot;
  };
  const swA = makeToggle(-0.68);
  const swB = makeToggle(0.68);

  // Domed LED bezels
  const makeLed = (x: number, z: number, onHex: number) => {
    const bezel = tr.mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 22), mats.chrome);
    bezel.position.set(x, 0.42, z);
    group.add(bezel);
    const mat = tr.mat(
      new THREE.MeshStandardMaterial({
        color: onHex,
        emissive: onHex,
        emissiveIntensity: 0.15,
        roughness: 0.15,
      }),
    );
    const dome = tr.mesh(new THREE.SphereGeometry(0.19, 18, 18), mat, false, false);
    dome.position.set(x, 0.56, z);
    group.add(dome);
    return mat;
  };
  const ledInA = makeLed(-1.25, -0.68, 0x38bdf8);
  const ledInB = makeLed(-1.25, 0.68, 0x38bdf8);
  const ledQ = makeLed(1.85, -0.68, 0x10b981);
  const ledCarry = makeLed(1.85, 0.68, 0xf59e0b);

  // Illuminated copper trace bus bars
  const makeTrace = (x: number, z: number, w: number) => {
    const mat = tr.mat(new THREE.MeshBasicMaterial({ color: 0x065f46 }));
    const bar = tr.mesh(new THREE.BoxGeometry(w, 0.03, 0.08), mat, false, false);
    bar.position.set(x, 0.365, z);
    group.add(bar);
    return mat;
  };
  const traceA = makeTrace(-0.88, -0.35, 1.45);
  const traceB = makeTrace(-0.88, 0.35, 1.45);
  const traceQ = makeTrace(1.18, -0.35, 1.35);
  const traceC = makeTrace(1.18, 0.35, 1.35);

  return {
    group,
    shadowRadius: 3.1,
    cameraPresets: {
      hero: { pos: [0.0, 3.8, 4.9], target: [0, 0.35, 0] },
      top: { pos: [0.0, 6.5, 0.3], target: [0, 0.25, 0] },
      detail: { pos: [1.9, 1.6, 2.2], target: [0.4, 0.45, 0] },
    },
    tick: (_elapsed, dt, sim) => {
      const q =
        sim.logicMode === 'HALF-ADDER'
          ? evaluateGate('XOR', sim.logicA, sim.logicB)
          : evaluateGate(sim.logicMode, sim.logicA, sim.logicB);
      const carry = sim.logicMode === 'HALF-ADDER' ? evaluateGate('AND', sim.logicA, sim.logicB) : false;

      swA.rotation.z = THREE.MathUtils.lerp(swA.rotation.z, sim.logicA ? -0.45 : 0.45, Math.min(1, dt * 14));
      swB.rotation.z = THREE.MathUtils.lerp(swB.rotation.z, sim.logicB ? -0.45 : 0.45, Math.min(1, dt * 14));

      ledInA.emissiveIntensity = sim.logicA ? 2.8 : 0.08;
      ledInB.emissiveIntensity = sim.logicB ? 2.8 : 0.08;
      ledQ.emissiveIntensity = q ? 3.2 : 0.08;
      ledCarry.emissiveIntensity = carry ? 3.2 : 0.05;

      traceA.color.setHex(sim.logicA ? 0x38bdf8 : 0x065f46);
      traceB.color.setHex(sim.logicB ? 0x38bdf8 : 0x065f46);
      traceQ.color.setHex(q ? 0x34d399 : 0x065f46);
      traceC.color.setHex(carry ? 0xfbbf24 : 0x065f46);
    },
    dispose: () => tr.dispose(),
  };
}

export function buildLabScene(id: LabSceneId, mats: SharedLabMaterials): BuiltLabScene {
  switch (id) {
    case 'titration':
      return buildTitrationScene(mats);
    case 'pendulum':
      return buildPendulumScene(mats);
    case 'projectile':
      return buildProjectileScene(mats);
    case 'circuit':
      return buildCircuitScene(mats);
    case 'optics':
      return buildOpticsScene(mats);
    case 'gas':
      return buildGasScene(mats);
    case 'electrolysis':
      return buildElectrolysisScene(mats);
    case 'logic':
      return buildLogicScene(mats);
  }
}
