import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Atom01Icon,
  Chemistry01Icon,
  CpuIcon,
  FlashIcon,
  PanelBottomIcon,
  PauseIcon,
  PlayIcon,
  PrismIcon,
  Rocket01Icon,
  RotateClockwiseIcon,
  TestTube01Icon,
  ThermometerIcon,
} from '@hugeicons/core-free-icons';
import {
  computeIdealGasPressure,
  computeOhmsLaw,
  computePendulumPeriod,
  computeProjectileKinematics,
  computeSnellRefraction,
  computeTitrationPh,
  evaluateGate,
  type GateType,
} from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';
import type { HugeIconData } from '../AppIconTile';
import {
  buildLabScene,
  createBenchRoughnessTexture,
  createBenchTexture,
  createContactShadowTexture,
  createSharedMaterials,
  createSoftParticleTexture,
  createStudioBackdropDome,
  createStudioStageFrame,
  type BuiltLabScene,
  type CameraViewKey,
  type LabSceneId,
  type LabSimState,
  type SharedLabMaterials,
} from './lab3d/labBuilders';

type LightingPresetKey = 'studio' | 'warm' | 'optics';

const LIGHTING_PRESETS: Record<
  LightingPresetKey,
  {
    label: string;
    fogHex: number;
    skyTop: number;
    skyMid: number;
    skyHorizon: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    keyHex: number;
    keyInt: number;
    rimHex: number;
    rimInt: number;
    fillHex: number;
    fillInt: number;
    exposure: number;
    bloomStrength: number;
  }
> = {
  studio: {
    label: 'Studio',
    fogHex: 0x162238,
    skyTop: 0x070d1c,
    skyMid: 0x0f1b31,
    skyHorizon: 0x192944,
    hemiSky: 0xdbeafe,
    hemiGround: 0x1e293b,
    hemiInt: 0.9,
    keyHex: 0xfff5e4,
    keyInt: 2.35,
    rimHex: 0x38bdf8,
    rimInt: 1.15,
    fillHex: 0x93c5fd,
    fillInt: 0.55,
    exposure: 1.14,
    bloomStrength: 0.24,
  },
  warm: {
    label: 'Warm Lab',
    fogHex: 0x201a16,
    skyTop: 0x0f0b09,
    skyMid: 0x1b1512,
    skyHorizon: 0x2b221c,
    hemiSky: 0xfef3c7,
    hemiGround: 0x292524,
    hemiInt: 0.85,
    keyHex: 0xffedd5,
    keyInt: 2.5,
    rimHex: 0xf59e0b,
    rimInt: 1.0,
    fillHex: 0xfde68a,
    fillInt: 0.45,
    exposure: 1.12,
    bloomStrength: 0.22,
  },
  optics: {
    label: 'Darkroom',
    fogHex: 0x050912,
    skyTop: 0x02040a,
    skyMid: 0x040814,
    skyHorizon: 0x091326,
    hemiSky: 0x60a5fa,
    hemiGround: 0x020617,
    hemiInt: 0.38,
    keyHex: 0xe0f2fe,
    keyInt: 1.1,
    rimHex: 0x22d3ee,
    rimInt: 1.65,
    fillHex: 0x38bdf8,
    fillInt: 0.3,
    exposure: 1.18,
    bloomStrength: 0.44,
  },
};

interface SceneMeta {
  id: LabSceneId;
  label: string;
  syllabus: string;
  icon: HugeIconData;
}

const SCENES: SceneMeta[] = [
  { id: 'titration', label: 'Titration', syllabus: 'Chemistry 5070', icon: TestTube01Icon },
  { id: 'pendulum', label: 'Pendulum', syllabus: 'Physics 5054', icon: Atom01Icon },
  { id: 'projectile', label: 'Projectile', syllabus: 'Physics 5054', icon: Rocket01Icon },
  { id: 'circuit', label: 'DC Circuit', syllabus: 'Physics 5054', icon: FlashIcon },
  { id: 'optics', label: 'Optics & TIR', syllabus: 'Physics 5054', icon: PrismIcon },
  { id: 'gas', label: 'Gas Laws', syllabus: 'Physics 5054', icon: ThermometerIcon },
  { id: 'electrolysis', label: 'Electrolysis', syllabus: 'Chemistry 5070', icon: Chemistry01Icon },
  { id: 'logic', label: 'Logic PCB', syllabus: 'CS 2210', icon: CpuIcon },
];

// Pre-allocated damping targets (zero per-frame allocations)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(renderer);
  } catch {
    return true;
  }
}

export const Lab3DStudioApp: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [sceneId, setSceneId] = useState<LabSceneId>('titration');
  const [camView, setCamView] = useState<CameraViewKey>('hero');
  const [lightingKey, setLightingKey] = useState<LightingPresetKey>('studio');
  const [qualityMode, setQualityMode] = useState<'balanced' | 'ultra'>('balanced');
  const [playing, setPlaying] = useState(true);
  const [hudVisible, setHudVisible] = useState(true);
  const [ready, setReady] = useState(false);

  // Experiment parameters
  const [titrVol, setTitrVol] = useState(0);
  const [titrDrip, setTitrDrip] = useState(false);
  const [pendLength, setPendLength] = useState(1.2);
  const [pendGravity, setPendGravity] = useState(9.81);
  const [projAngle, setProjAngle] = useState(45);
  const [projSpeed, setProjSpeed] = useState(18);
  const [projFireNonce, setProjFireNonce] = useState(0);
  const [volt, setVolt] = useState(12);
  const [resOhm, setResOhm] = useState(6);
  const [circuitClosed, setCircuitClosed] = useState(true);
  const [incidentDeg, setIncidentDeg] = useState(35);
  const [opticsN1, setOpticsN1] = useState(1.0);
  const [opticsN2, setOpticsN2] = useState(1.5);
  const [gasTempK, setGasTempK] = useState(300);
  const [gasVolPct, setGasVolPct] = useState(100);
  const [electrolyte, setElectrolyte] = useState<'cuso4' | 'nacl' | 'pbbr2'>('cuso4');
  const [elecPower, setElecPower] = useState(true);
  const [logicMode, setLogicMode] = useState<'HALF-ADDER' | Exclude<GateType, 'NOT'>>('HALF-ADDER');
  const [logicA, setLogicA] = useState(true);
  const [logicB, setLogicB] = useState(false);

  const simRef = useRef<LabSimState>({
    playing: true,
    titrVol: 0,
    titrDrip: false,
    pendLength: 1.2,
    pendGravity: 9.81,
    projAngle: 45,
    projSpeed: 18,
    projFireNonce: 0,
    volt: 12,
    resOhm: 6,
    circuitClosed: true,
    incidentDeg: 35,
    opticsN1: 1.0,
    opticsN2: 1.5,
    gasTempK: 300,
    gasVolPct: 100,
    electrolyte: 'cuso4',
    elecPower: true,
    logicMode: 'HALF-ADDER',
    logicA: true,
    logicB: false,
  });

  useEffect(() => {
    simRef.current = {
      playing,
      titrVol,
      titrDrip,
      pendLength,
      pendGravity,
      projAngle,
      projSpeed,
      projFireNonce,
      volt,
      resOhm,
      circuitClosed,
      incidentDeg,
      opticsN1,
      opticsN2,
      gasTempK,
      gasVolPct,
      electrolyte,
      elecPower,
      logicMode,
      logicA,
      logicB,
    };
  }, [
    playing, titrVol, titrDrip, pendLength, pendGravity, projAngle, projSpeed, projFireNonce,
    volt, resOhm, circuitClosed, incidentDeg, opticsN1, opticsN2, gasTempK, gasVolPct,
    electrolyte, elecPower, logicMode, logicA, logicB,
  ]);

  // Continuous titration burette drip
  useEffect(() => {
    if (sceneId !== 'titration' || !titrDrip || !playing) return;
    const id = window.setInterval(() => {
      setTitrVol((v) => {
        if (v >= 50) {
          setTitrDrip(false);
          return 50;
        }
        return Number(Math.min(50, v + 0.5).toFixed(1));
      });
    }, 180);
    return () => window.clearInterval(id);
  }, [sceneId, titrDrip, playing]);

  // Press H to toggle HUD controls cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'h' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setHudVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Engine refs for single persistent WebGLRenderer
  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    sharedMats: SharedLabMaterials;
    shadowDisc: THREE.Mesh;
    hemi: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight;
    bloomPass: UnrealBloomPass | null;
    skyUniforms: {
      uTop: { value: THREE.Color };
      uMid: { value: THREE.Color };
      uHorizon: { value: THREE.Color };
    };
    activeRig: BuiltLabScene | null;
    camTransitionActive: boolean;
  } | null>(null);

  // Mount persistent WebGLRenderer once
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, host.clientWidth);
    const height = Math.max(240, host.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING_PRESETS.studio.exposure;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const initPreset = LIGHTING_PRESETS.studio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initPreset.fogHex);
    scene.fog = new THREE.FogExp2(initPreset.fogHex, 0.042);

    // Gradient studio backdrop dome (eliminates flat dark void)
    const skyDome = createStudioBackdropDome(
      initPreset.skyTop,
      initPreset.skyMid,
      initPreset.skyHorizon,
    );
    scene.add(skyDome.mesh);

    // PBR Environment reflections (RoomEnvironment on every device)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.035);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm/cool 3-point laboratory studio lighting + soft fill
    const hemi = new THREE.HemisphereLight(
      initPreset.hemiSky,
      initPreset.hemiGround,
      initPreset.hemiInt,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(initPreset.keyHex, initPreset.keyInt);
    keyLight.position.set(5.5, 9.2, 6.4);
    keyLight.castShadow = !isSoftwareGl;
    const initShadowRes = qualityMode === 'ultra' && !isSoftwareGl ? 2048 : 1024;
    keyLight.shadow.mapSize.set(initShadowRes, initShadowRes);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(initPreset.rimHex, initPreset.rimInt);
    rimLight.position.set(-6.2, 4.8, -5.8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(initPreset.fillHex, initPreset.fillInt);
    fillLight.position.set(-4.5, 3.2, 5.5);
    scene.add(fillLight);

    // Studio softbox area lights (Ultra real-GPU mode only to keep laptops cool & 60fps)
    if (!isSoftwareGl && qualityMode === 'ultra') {
      RectAreaLightUniformsLib.init();
      const keyBox = new THREE.RectAreaLight(0xfff7ed, 3.0, 5.5, 2.6);
      keyBox.position.set(3.2, 6.8, 3.5);
      keyBox.lookAt(0, 1.4, 0);
      scene.add(keyBox);

      const rimBox = new THREE.RectAreaLight(0x7dd3fc, 2.4, 4.6, 2.2);
      rimBox.position.set(-4.6, 3.8, -4.0);
      rimBox.lookAt(0, 1.4, 0);
      scene.add(rimBox);
    }

    // Phenolic laboratory benchtop with companion roughness map + contact grounding disc
    const benchTex = createBenchTexture(maxAniso);
    const benchRoughTex = createBenchRoughnessTexture(maxAniso);
    const benchGeo = new THREE.PlaneGeometry(38, 38);
    const benchMat = new THREE.MeshStandardMaterial({
      map: benchTex,
      roughnessMap: benchRoughTex,
      bumpMap: benchRoughTex,
      bumpScale: 0.015,
      roughness: 0.85,
      metalness: 0.14,
      envMapIntensity: 1.15,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = 0;
    bench.receiveShadow = true;
    scene.add(bench);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2, 2);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.015;
    scene.add(shadowDisc);

    // Subtle atmospheric lab dust motes (transform-only drift, zero per-frame buffer uploads)
    const dustCount = 64;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 1.6 + ((i * 37) % 100) / 100 * 5.4;
      const a = i * 2.39996;
      dustPositions[i * 3] = Math.cos(a) * r;
      dustPositions[i * 3 + 1] = 0.45 + ((i * 19) % 100) / 100 * 4.2;
      dustPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustTex = createSoftParticleTexture();
    const dustMat = new THREE.PointsMaterial({
      map: dustTex,
      size: 0.095,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xbae6fd,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 90);
    camera.position.set(3.2, 3.0, 5.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 1.8;
    controls.maxDistance = 16;
    controls.target.set(0, 2.0, 0);

    const sharedMats = createSharedMaterials(isSoftwareGl);
    const stageFrame = createStudioStageFrame(sharedMats);
    scene.add(stageFrame.group);

    // GPU-only quarter-res bloom (4x faster fill rate with smoother soft halo)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl && qualityMode === 'ultra') {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(128, Math.floor(width / 4)), Math.max(128, Math.floor(height / 4))),
        initPreset.bloomStrength,
        0.38,
        0.92,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      renderer.compile(scene, camera);
    }

    engineRef.current = {
      scene,
      camera,
      controls,
      renderer,
      sharedMats,
      shadowDisc,
      hemi,
      keyLight,
      rimLight,
      fillLight,
      bloomPass,
      skyUniforms: skyDome.uniforms,
      activeRig: null,
      camTransitionActive: false,
    };

    const onControlStart = () => {
      if (engineRef.current) engineRef.current.camTransitionActive = false;
    };
    controls.addEventListener('start', onControlStart);

    // ResizeObserver for smooth window resizing
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (composer) {
        composer.setSize(w, h);
        bloomPass?.resolution.set(Math.max(128, Math.floor(w / 4)), Math.max(128, Math.floor(h / 4)));
      }
    });
    ro.observe(host);

    // Software WebGL GPU fence polling helper
    const glCtx = renderer.getContext();
    const isGl2 = typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext;
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let firstFrameMarked = false;

    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl || !isGl2) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const gl2 = glCtx as WebGL2RenderingContext;
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(cb);
        }, 80);
        return;
      }
      gl2.flush();
      const poll = () => {
        if (disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
        if (status === gl2.UNSIGNALED) {
          timerId = window.setTimeout(poll, 16);
        } else {
          gl2.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!disposed) rafId = requestAnimationFrame(cb);
          }, 80);
        }
      };
      poll();
    };

    let lastTime = performance.now();
    let elapsed = 0;

    const loop = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(loop);
        }, 250);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const eng = engineRef.current;
      if (eng) {
        if (simRef.current.playing) elapsed += dt;
        eng.activeRig?.tick(elapsed, dt, simRef.current);

        if (eng.camTransitionActive) {
          const lambda = 7.0;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, lambda, dt);
          if (
            camera.position.distanceToSquared(_camGoalPos) < 0.0004 &&
            controls.target.distanceToSquared(_camGoalTarget) < 0.0004
          ) {
            eng.camTransitionActive = false;
          }
        }

        // Transform-only dust drift (zero CPU->GPU buffer uploads per frame)
        dustPoints.rotation.y = elapsed * 0.028;
        dustPoints.position.y = Math.sin(elapsed * 0.36) * 0.08;

        controls.update();
        if (composer) composer.render();
        else renderer.render(scene, camera);
        if (!firstFrameMarked) {
          firstFrameMarked = true;
          setReady(true);
        }
      }
      afterDraw(() => loop(performance.now()));
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      if (engineRef.current?.activeRig) {
        scene.remove(engineRef.current.activeRig.group);
        engineRef.current.activeRig.dispose();
      }
      stageFrame.dispose();
      skyDome.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      dustTex.dispose();
      composer?.dispose();
      sharedMats.dispose();
      benchGeo.dispose();
      benchMat.dispose();
      benchTex.dispose();
      benchRoughTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [qualityMode]);

  // Apply lighting mood preset cleanly without recreating the WebGL context
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const p = LIGHTING_PRESETS[lightingKey];
    eng.scene.background = new THREE.Color(p.fogHex);
    if (eng.scene.fog instanceof THREE.FogExp2 || eng.scene.fog instanceof THREE.Fog) {
      eng.scene.fog.color.setHex(p.fogHex);
    }
    eng.skyUniforms.uTop.value.setHex(p.skyTop);
    eng.skyUniforms.uMid.value.setHex(p.skyMid);
    eng.skyUniforms.uHorizon.value.setHex(p.skyHorizon);
    eng.hemi.color.setHex(p.hemiSky);
    eng.hemi.groundColor.setHex(p.hemiGround);
    eng.hemi.intensity = p.hemiInt;
    eng.keyLight.color.setHex(p.keyHex);
    eng.keyLight.intensity = p.keyInt;
    eng.rimLight.color.setHex(p.rimHex);
    eng.rimLight.intensity = p.rimInt;
    eng.fillLight.color.setHex(p.fillHex);
    eng.fillLight.intensity = p.fillInt;
    eng.renderer.toneMappingExposure = p.exposure;
    if (eng.bloomPass) {
      eng.bloomPass.strength = p.bloomStrength;
    }
  }, [lightingKey]);

  // Swap experiment rig inside the persistent renderer (zero renderer recreation / black flash)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.activeRig) {
      eng.scene.remove(eng.activeRig.group);
      eng.activeRig.dispose();
    }
    const nextRig = buildLabScene(sceneId, eng.sharedMats);
    nextRig.tick(0, 0.016, simRef.current);
    eng.scene.add(nextRig.group);
    eng.activeRig = nextRig;
    eng.shadowDisc.scale.setScalar(nextRig.shadowRadius);

    const preset = nextRig.cameraPresets.hero;
    _camGoalPos.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    _camGoalTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    eng.camTransitionActive = true;
    setCamView('hero');
  }, [sceneId]);

  const applyCameraPreset = (view: CameraViewKey) => {
    soundFx.playDockTap();
    setCamView(view);
    const eng = engineRef.current;
    if (!eng?.activeRig) return;
    const preset = eng.activeRig.cameraPresets[view];
    _camGoalPos.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    _camGoalTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    eng.camTransitionActive = true;
  };

  // Live quantitative physics/chem/CS metrics
  const titrMetrics = useMemo(
    () => computeTitrationPh({ baseAddedCm3: titrVol, acidVolCm3: 25, acidConc: 0.1, baseConc: 0.1 }),
    [titrVol],
  );
  const pendPeriod = useMemo(() => computePendulumPeriod(pendLength, pendGravity), [pendLength, pendGravity]);
  const projMetrics = useMemo(() => computeProjectileKinematics(projSpeed, projAngle, 9.81), [projSpeed, projAngle]);
  const ohmMetrics = useMemo(() => computeOhmsLaw(volt, resOhm, circuitClosed), [volt, resOhm, circuitClosed]);
  const snellMetrics = useMemo(() => computeSnellRefraction(incidentDeg, opticsN1, opticsN2), [incidentDeg, opticsN1, opticsN2]);
  const gasPressure = useMemo(() => computeIdealGasPressure(gasTempK, gasVolPct), [gasTempK, gasVolPct]);
  const logicOutputs = useMemo(() => {
    if (logicMode === 'HALF-ADDER') {
      return { q: evaluateGate('XOR', logicA, logicB), carry: evaluateGate('AND', logicA, logicB) };
    }
    return { q: evaluateGate(logicMode, logicA, logicB), carry: false };
  }, [logicMode, logicA, logicB]);

  const activeMeta = SCENES.find((s) => s.id === sceneId) ?? SCENES[0];

  return (
    <div
      data-scene={sceneId}
      data-lighting={lightingKey}
      data-ready={ready ? '1' : '0'}
      className="relative w-full h-full flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden"
    >
      {/* Top Experiment Selector Strip (opaque slate — NO backdrop-filter over WebGL) */}
      <div className="shrink-0 bg-slate-950 border-b border-white/10 px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {SCENES.map((item) => {
            const active = item.id === sceneId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundFx.playDockTap();
                  setSceneId(item.id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <HugeiconsIcon icon={item.icon} size={14} strokeWidth={1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={playing ? 'Pause simulation' : 'Play simulation'}
            onClick={() => {
              soundFx.playDockTap();
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs cursor-pointer"
          >
            <HugeiconsIcon icon={playing ? PauseIcon : PlayIcon} size={13} strokeWidth={2} />
          </button>
          <div className="hidden md:flex items-center bg-white/5 rounded-lg p-0.5">
            {(['studio', 'warm', 'optics'] as const).map((lk) => (
              <button
                key={lk}
                type="button"
                onClick={() => {
                  soundFx.playDockTap();
                  setLightingKey(lk);
                }}
                className={`px-2 py-1 rounded-md text-[11px] cursor-pointer ${
                  lightingKey === lk ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {LIGHTING_PRESETS[lk].label}
              </button>
            ))}
          </div>
          <div className="hidden sm:flex items-center bg-white/5 rounded-lg p-0.5">
            {(['hero', 'top', 'detail'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => applyCameraPreset(v)}
                className={`px-2 py-1 rounded-md text-[11px] capitalize cursor-pointer ${
                  camView === v ? 'bg-sky-600 text-white font-medium' : 'text-slate-300 hover:text-white'
                }`}
              >
                {v === 'detail' ? 'Close' : v}
              </button>
            ))}
          </div>
          <div className="hidden lg:flex items-center bg-white/5 rounded-lg p-0.5">
            {(['balanced', 'ultra'] as const).map((qm) => (
              <button
                key={qm}
                type="button"
                title={qm === 'balanced' ? 'Balanced 60fps mode (low lag)' : 'Ultra bloom + softbox lighting'}
                onClick={() => {
                  soundFx.playDockTap();
                  setQualityMode(qm);
                }}
                className={`px-2 py-1 rounded-md text-[11px] capitalize cursor-pointer ${
                  qualityMode === qm ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {qm === 'balanced' ? 'Fast' : 'Ultra'}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Toggle lab controls (H)"
            aria-label={hudVisible ? 'Hide lab controls' : 'Show lab controls'}
            onClick={() => setHudVisible((v) => !v)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <HugeiconsIcon icon={PanelBottomIcon} size={14} strokeWidth={1.9} />
          </button>
        </div>
      </div>

      {/* WebGL Viewport */}
      <div className="relative flex-1 min-h-0">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Minimal Top-Left Readout Card (NO backdrop-filter over WebGL) */}
        {hudVisible && (
          <div className="pointer-events-none absolute top-3 left-3 w-56 rounded-xl bg-slate-950/88 border border-white/12 px-3 py-2.5 text-xs space-y-1.5">
            <div>
              <p className="font-semibold text-white leading-tight">{activeMeta.label}</p>
              <p className="text-[10px] font-mono text-slate-400">{activeMeta.syllabus}</p>
            </div>
            <div className="pt-1 border-t border-white/10 font-mono text-[11px] space-y-1 tabular-nums">
              {sceneId === 'titration' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">pH</span>
                    <span className="text-emerald-400 font-bold">{titrMetrics.ph.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">NaOH Added</span>
                    <span className="text-sky-300">{titrVol.toFixed(1)} cm³</span>
                  </div>
                  <p className="text-[10px] text-amber-300 truncate">{titrMetrics.stateLabel}</p>
                </>
              )}
              {sceneId === 'pendulum' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Period T</span>
                    <span className="text-emerald-400 font-bold">{pendPeriod.toFixed(3)} s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Gravity g</span>
                    <span className="text-sky-300">{pendGravity} m/s²</span>
                  </div>
                </>
              )}
              {sceneId === 'projectile' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Range R</span>
                    <span className="text-emerald-400 font-bold">{projMetrics.range} m</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Max Height</span>
                    <span className="text-sky-300">{projMetrics.maxHeight} m</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Flight Time</span>
                    <span className="text-amber-300">{projMetrics.timeOfFlight} s</span>
                  </div>
                </>
              )}
              {sceneId === 'circuit' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Current I</span>
                    <span className="text-emerald-400 font-bold">{ohmMetrics.currentAmps} A</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Power P</span>
                    <span className="text-amber-300">{ohmMetrics.powerWatts} W</span>
                  </div>
                </>
              )}
              {sceneId === 'optics' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Refracted r</span>
                    <span className="text-emerald-400 font-bold">
                      {snellMetrics.totalInternalReflection ? 'TIR' : `${snellMetrics.refractedDeg}°`}
                    </span>
                  </div>
                  {snellMetrics.criticalDeg !== null && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Critical c</span>
                      <span className="text-amber-300">{snellMetrics.criticalDeg}°</span>
                    </div>
                  )}
                </>
              )}
              {sceneId === 'gas' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Pressure</span>
                    <span className="text-emerald-400 font-bold">{gasPressure} kPa</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">T / Vol</span>
                    <span className="text-sky-300">{gasTempK} K · {gasVolPct}%</span>
                  </div>
                </>
              )}
              {sceneId === 'electrolysis' && (
                <p className="text-[10px] text-sky-300 font-sans leading-snug">
                  {electrolyte === 'cuso4'
                    ? 'Cathode (−): Cu deposit · Anode (+): O₂ gas'
                    : electrolyte === 'nacl'
                    ? 'Cathode (−): H₂ gas · Anode (+): Cl₂ gas'
                    : 'Cathode (−): Pb deposit · Anode (+): Br₂ vapour'}
                </p>
              )}
              {sceneId === 'logic' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{logicMode === 'HALF-ADDER' ? 'Sum Q' : 'Output Q'}</span>
                    <span className="text-emerald-400 font-bold">{logicOutputs.q ? '1 (HIGH)' : '0 (LOW)'}</span>
                  </div>
                  {logicMode === 'HALF-ADDER' && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Carry</span>
                      <span className="text-amber-300 font-bold">{logicOutputs.carry ? '1 (HIGH)' : '0 (LOW)'}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Collapsible Bottom Control Dock (NO backdrop-filter over WebGL) */}
        {hudVisible && (
          <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-slate-950/92 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            {sceneId === 'titration' && (
              <>
                <label className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                  <span className="font-mono whitespace-nowrap">NaOH: {titrVol.toFixed(1)} cm³</span>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={0.5}
                    value={titrVol}
                    onChange={(e) => {
                      setTitrDrip(false);
                      setTitrVol(Number(e.target.value));
                    }}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTitrDrip((d) => !d)}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      titrDrip ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    {titrDrip ? 'Close Tap' : 'Open Drip'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTitrDrip(false);
                      setTitrVol(0);
                    }}
                    aria-label="Reset titration"
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    <HugeiconsIcon icon={RotateClockwiseIcon} size={14} strokeWidth={2} />
                  </button>
                </div>
              </>
            )}

            {sceneId === 'pendulum' && (
              <>
                <label className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <span className="font-mono whitespace-nowrap">Length: {pendLength.toFixed(2)} m</span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.05}
                    value={pendLength}
                    onChange={(e) => setPendLength(Number(e.target.value))}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
                <div className="flex items-center gap-1.5">
                  {[
                    { label: 'Earth', g: 9.81 },
                    { label: 'Moon', g: 1.62 },
                    { label: 'Jupiter', g: 24.8 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPendGravity(p.g)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        pendGravity === p.g ? 'bg-sky-600 text-white' : 'bg-white/10 hover:bg-white/15'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {sceneId === 'projectile' && (
              <>
                <label className="flex items-center gap-2">
                  <span className="font-mono whitespace-nowrap">Angle: {projAngle}°</span>
                  <input
                    type="range"
                    min={15}
                    max={80}
                    value={projAngle}
                    onChange={(e) => setProjAngle(Number(e.target.value))}
                    className="w-24 accent-sky-500 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-mono whitespace-nowrap">Speed: {projSpeed} m/s</span>
                  <input
                    type="range"
                    min={8}
                    max={25}
                    value={projSpeed}
                    onChange={(e) => setProjSpeed(Number(e.target.value))}
                    className="w-24 accent-sky-500 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playSuccess();
                    setProjFireNonce((n) => n + 1);
                    setPlaying(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
                >
                  Fire Cannon
                </button>
              </>
            )}

            {sceneId === 'circuit' && (
              <>
                <label className="flex items-center gap-2">
                  <span className="font-mono whitespace-nowrap">EMF: {volt} V</span>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={volt}
                    onChange={(e) => setVolt(Number(e.target.value))}
                    className="w-24 accent-sky-500 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-mono whitespace-nowrap">Rheostat: {resOhm} Ω</span>
                  <input
                    type="range"
                    min={2}
                    max={20}
                    value={resOhm}
                    onChange={(e) => setResOhm(Number(e.target.value))}
                    className="w-24 accent-sky-500 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setCircuitClosed((c) => !c);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                    circuitClosed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  <HugeiconsIcon icon={FlashIcon} size={13} strokeWidth={2} />
                  {circuitClosed ? 'Switch Closed' : 'Switch Open'}
                </button>
              </>
            )}

            {sceneId === 'optics' && (
              <>
                <label className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <span className="font-mono whitespace-nowrap">Angle i: {incidentDeg}°</span>
                  <input
                    type="range"
                    min={5}
                    max={80}
                    value={incidentDeg}
                    onChange={(e) => setIncidentDeg(Number(e.target.value))}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpticsN1(1.0);
                      setOpticsN2(1.5);
                    }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      opticsN1 === 1.0 ? 'bg-sky-600 text-white' : 'bg-white/10 hover:bg-white/15'
                    }`}
                  >
                    Air → Glass
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpticsN1(1.5);
                      setOpticsN2(1.0);
                    }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      opticsN1 === 1.5 ? 'bg-sky-600 text-white' : 'bg-white/10 hover:bg-white/15'
                    }`}
                  >
                    Glass → Air (TIR)
                  </button>
                </div>
              </>
            )}

            {sceneId === 'gas' && (
              <>
                <label className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <span className="font-mono whitespace-nowrap">Temp: {gasTempK} K</span>
                  <input
                    type="range"
                    min={150}
                    max={600}
                    step={10}
                    value={gasTempK}
                    onChange={(e) => setGasTempK(Number(e.target.value))}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <span className="font-mono whitespace-nowrap">Volume: {gasVolPct}%</span>
                  <input
                    type="range"
                    min={25}
                    max={100}
                    step={5}
                    value={gasVolPct}
                    onChange={(e) => setGasVolPct(Number(e.target.value))}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                </label>
              </>
            )}

            {sceneId === 'electrolysis' && (
              <>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['cuso4', 'CuSO₄(aq)'],
                      ['nacl', 'Conc. NaCl(aq)'],
                      ['pbbr2', 'Molten PbBr₂'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setElectrolyte(id)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        electrolyte === id ? 'bg-sky-600 text-white' : 'bg-white/10 hover:bg-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setElecPower((p) => !p)}
                  className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                    elecPower ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {elecPower ? 'DC Supply ON' : 'DC Supply OFF'}
                </button>
              </>
            )}

            {sceneId === 'logic' && (
              <>
                <div className="flex flex-wrap items-center gap-1">
                  {(['HALF-ADDER', 'AND', 'OR', 'XOR', 'NAND', 'NOR'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLogicMode(m)}
                      className={`px-2 py-1 rounded-lg font-mono cursor-pointer ${
                        logicMode === m ? 'bg-sky-600 text-white' : 'bg-white/10 hover:bg-white/15'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setLogicA((v) => !v);
                    }}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${logicA ? 'bg-sky-600 text-white' : 'bg-white/10'}`}
                  >
                    A = {logicA ? '1' : '0'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setLogicB((v) => !v);
                    }}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${logicB ? 'bg-sky-600 text-white' : 'bg-white/10'}`}
                  >
                    B = {logicB ? '1' : '0'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
