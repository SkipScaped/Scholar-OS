import React, { useEffect, useRef, useState } from 'react';

export type CursorStyleMode = 'system' | 'macos' | 'ring';

interface CustomCursorProps {
  mode: CursorStyleMode;
}

function classifyTarget(target: EventTarget | null): 'default' | 'pointer' | 'text' {
  if (!(target instanceof Element)) return 'default';
  if (
    target.closest(
      'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]), textarea, [contenteditable="true"]',
    )
  ) {
    return 'text';
  }
  if (
    target.closest(
      'button, a, [role="button"], [role="menuitem"], [role="tab"], [role="switch"], [role="option"], select, summary, input[type="range"], input[type="checkbox"], input[type="radio"], label[for], .cursor-pointer',
    )
  ) {
    return 'pointer';
  }
  return 'default';
}

/**
 * Zero-latency custom cursor overlay.
 * - Default mode is `'system'` (native OS hardware cursor, zero overhead).
 * - Optional `'macos'` and `'ring'` modes update DOM transforms and data
 *   attributes directly in passive listeners — zero React `setState` on
 *   `pointermove` and zero idle `requestAnimationFrame` loops.
 */
export const CustomCursor: React.FC<CustomCursorProps> = ({ mode }) => {
  const [enabled, setEnabled] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ x: -100, y: -100 });
  const ringPosRef = useRef({ x: -100, y: -100 });
  const rafRef = useRef<number | null>(null);
  const visibleRef = useRef(false);
  const kindRef = useRef<'default' | 'pointer' | 'text'>('default');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => {
      const active = !mq.matches && mode !== 'system';
      setEnabled(active);
      document.documentElement.classList.toggle('scholar-custom-cursor', active);
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => {
      mq.removeEventListener?.('change', sync);
      document.documentElement.classList.remove('scholar-custom-cursor');
    };
  }, [mode]);

  useEffect(() => {
    if (!enabled) return;

    const useRing = mode === 'ring';

    const setVisibleDom = (next: boolean) => {
      if (visibleRef.current === next) return;
      visibleRef.current = next;
      if (rootRef.current) {
        rootRef.current.dataset.visible = next ? '1' : '0';
      }
    };

    const tickRing = () => {
      rafRef.current = null;
      const dx = posRef.current.x - ringPosRef.current.x;
      const dy = posRef.current.y - ringPosRef.current.y;
      if (Math.hypot(dx, dy) < 0.35) {
        ringPosRef.current.x = posRef.current.x;
        ringPosRef.current.y = posRef.current.y;
        if (ringRef.current) {
          ringRef.current.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
        }
        return;
      }
      ringPosRef.current.x += dx * 0.42;
      ringPosRef.current.y += dy * 0.42;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPosRef.current.x}px, ${ringPosRef.current.y}px, 0)`;
      }
      rafRef.current = requestAnimationFrame(tickRing);
    };

    const onMove = (e: PointerEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      const wasHidden = !visibleRef.current;
      posRef.current.x = x;
      posRef.current.y = y;

      if (pointerRef.current) {
        // Exact arrow tip hotspot offset (2.2, 1.8) for macOS pointer; centered for ring dot
        const ox = useRing ? 0 : -2;
        const oy = useRing ? 0 : -2;
        pointerRef.current.style.transform = `translate3d(${x + ox}px, ${y + oy}px, 0)`;
      }

      if (useRing) {
        if (wasHidden) {
          ringPosRef.current.x = x;
          ringPosRef.current.y = y;
          if (ringRef.current) {
            ringRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          }
        } else if (rafRef.current === null) {
          rafRef.current = requestAnimationFrame(tickRing);
        }
      }

      const nextKind = classifyTarget(e.target);
      if (nextKind !== kindRef.current) {
        kindRef.current = nextKind;
        if (rootRef.current) {
          rootRef.current.dataset.kind = nextKind;
        }
      }

      setVisibleDom(true);
    };

    const onDown = () => {
      if (rootRef.current) rootRef.current.dataset.pressed = '1';
    };
    const onUp = () => {
      if (rootRef.current) rootRef.current.dataset.pressed = '0';
    };
    const onLeave = () => {
      setVisibleDom(false);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('blur', onLeave);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('blur', onLeave);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      visibleRef.current = false;
    };
  }, [enabled, mode]);

  if (!enabled) return null;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-visible="0"
      data-kind="default"
      data-pressed="0"
      className="scholar-cursor-root fixed inset-0 pointer-events-none z-[9999]"
    >
      {mode === 'ring' ? (
        <>
          <div ref={ringRef} className="scholar-cursor-ring fixed top-0 left-0 -ml-3.5 -mt-3.5">
            <div className="scholar-cursor-ring-circle w-7 h-7 rounded-full border border-white/55" />
          </div>
          <div ref={pointerRef} className="scholar-cursor-pointer fixed top-0 left-0">
            <div className="scholar-cursor-dot -ml-1 -mt-1 w-2 h-2 rounded-full bg-white shadow-[0_0_6px_rgba(2,6,23,0.75)]" />
          </div>
        </>
      ) : (
        <div ref={pointerRef} className="scholar-cursor-pointer fixed top-0 left-0">
          <div className="scholar-cursor-ibeam -ml-px -mt-2 w-0.5 h-4 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.75)]" />
          <svg
            width="20"
            height="22"
            viewBox="0 0 22 24"
            className="scholar-cursor-arrow drop-shadow-[0_1px_3px_rgba(2,6,23,0.7)]"
          >
            <path
              className="scholar-cursor-arrow-path"
              d="M2.2 1.8 L2.2 19.6 L6.8 15.2 L10.3 21.8 L13.1 20.4 L9.6 13.9 L15.8 13.7 Z"
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
};
