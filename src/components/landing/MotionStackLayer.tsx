import React, { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import * as THREE from 'three';
import { useLandingMotion } from './LandingMotionContext';

/**
 * Spring-physics cursor spotlight (Framer Motion useMotionValue + useSpring).
 * Zero React re-renders; active on fine desktop pointers when motion is enabled.
 */
export function AwardCursorSpotlight() {
  const { motionOn } = useLandingMotion();
  const rawX = useMotionValue(-600);
  const rawY = useMotionValue(-600);
  const x = useSpring(rawX, { stiffness: 170, damping: 28, mass: 0.45 });
  const y = useSpring(rawY, { stiffness: 170, damping: 28, mass: 0.45 });

  useEffect(() => {
    if (!motionOn) return;
    const isFine =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: fine)').matches;
    if (!isFine) return;

    const onMove = (e: PointerEvent) => {
      rawX.set(e.clientX - 240);
      rawY.set(e.clientY - 240);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [motionOn, rawX, rawY]);

  if (!motionOn) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ x, y }}
      className="pointer-events-none fixed top-0 left-0 z-30 w-[400px] h-[400px] rounded-full opacity-[0.08] will-change-transform hidden lg:block"
    >
      <div
        className="w-full h-full rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(243,172,240,0.9) 0%, rgba(79,149,255,0.38) 42%, rgba(0,0,0,0) 70%)',
        }}
      />
    </motion.div>
  );
}

/**
 * Ultra-lightweight CSS micro-dot texture replacing heavy full-screen SVG turbulence filter.
 */
export function FilmGrainOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 opacity-[0.035]"
      style={{
        backgroundImage: 'radial-gradient(rgba(10,10,10,0.75) 0.5px, transparent 0.5px)',
        backgroundSize: '12px 12px',
      }}
    />
  );
}

interface ThreeAmbientOrbitalProps {
  accent: string;
  active: boolean;
  isLight?: boolean;
}

/**
 * Ultra-lightweight Three.js wireframe orbital centerpiece.
 * Dynamically adapts color to the active slide, tracks subtle pointer parallax,
 * pauses off-screen via IntersectionObserver, and degrades cleanly if WebGL is unavailable.
 */
export function ThreeAmbientOrbital({ accent, active, isLight = false }: ThreeAmbientOrbitalProps) {
  const { motionOn } = useLandingMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const accentColorRef = useRef(accent);
  const lightRef = useRef(isLight);

  useEffect(() => {
    accentColorRef.current = accent;
    lightRef.current = isLight;
  }, [accent, isLight]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !active || !motionOn || typeof window === 'undefined') return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }

    const width = Math.max(240, host.clientWidth || 380);
    const height = Math.max(240, host.clientHeight || 380);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = 5.4;

    const group = new THREE.Group();
    scene.add(group);

    // Core wireframe icosahedron (ultra-low poly for silky 60fps)
    const icoGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const icoMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColorRef.current),
      wireframe: true,
      transparent: true,
      opacity: lightRef.current ? 0.14 : 0.2,
    });
    const icoMesh = new THREE.Mesh(icoGeo, icoMat);
    group.add(icoMesh);

    // Counter-rotating torus orbital ring
    const ringGeo = new THREE.TorusGeometry(2.25, 0.015, 6, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColorRef.current),
      transparent: true,
      opacity: lightRef.current ? 0.16 : 0.28,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.34;
    group.add(ringMesh);

    // Floating orbital points
    const ptsGeo = new THREE.BufferGeometry();
    const count = 42;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 1.9 + (i % 5) * 0.22;
      const theta = (i / count) * Math.PI * 2;
      const phi = Math.sin(i * 1.7) * 0.85;
      positions[i * 3] = r * Math.cos(theta) * Math.cos(phi);
      positions[i * 3 + 1] = r * Math.sin(phi);
      positions[i * 3 + 2] = r * Math.sin(theta) * Math.cos(phi);
    }
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: new THREE.Color(accentColorRef.current),
      size: 0.06,
      transparent: true,
      opacity: lightRef.current ? 0.24 : 0.45,
    });
    const pts = new THREE.Points(ptsGeo, ptsMat);
    group.add(pts);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 0.45;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 0.35;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let visible = true;
    const startMs = performance.now();
    let lastDraw = 0;

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries.some((e) => e.isIntersecting);
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(host);

    const onResize = () => {
      if (!renderer || !host) return;
      const w = Math.max(240, host.clientWidth || 380);
      const h = Math.max(240, host.clientHeight || 380);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize, { passive: true });

    const targetColor = new THREE.Color(accentColorRef.current);
    let lastAccent = accentColorRef.current;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (!visible || !renderer || document.hidden) return;
      // Smooth ~30fps cap keeps GPU/CPU cool with zero scroll jank
      if (now - lastDraw < 32) return;
      lastDraw = now;

      const t = (now - startMs) * 0.001;
      if (accentColorRef.current !== lastAccent) {
        lastAccent = accentColorRef.current;
        targetColor.set(lastAccent);
      }
      icoMat.color.lerp(targetColor, 0.08);
      ringMat.color.lerp(targetColor, 0.08);
      ptsMat.color.lerp(targetColor, 0.08);
      icoMat.opacity = lightRef.current ? 0.14 : 0.2;
      ringMat.opacity = lightRef.current ? 0.16 : 0.28;
      ptsMat.opacity = lightRef.current ? 0.24 : 0.45;

      icoMesh.rotation.y = t * 0.18;
      icoMesh.rotation.x = t * 0.09;
      ringMesh.rotation.z = -t * 0.14;
      pts.rotation.y = -t * 0.11;

      group.rotation.y += (pointerX - group.rotation.y) * 0.06;
      group.rotation.x += (pointerY - group.rotation.x) * 0.06;

      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      io?.disconnect();
      icoGeo.dispose();
      icoMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      ptsGeo.dispose();
      ptsMat.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [active, motionOn]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute -right-12 -bottom-16 w-[380px] h-[380px] sm:w-[460px] sm:h-[460px] opacity-90"
    />
  );
}
