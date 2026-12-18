import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import { motion } from 'motion/react';
import { soundFx } from '../utils/soundFx';

export interface WindowInstance {
  id: string;
  appId: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
}

interface WindowFrameProps {
  win: WindowInstance;
  isActive: boolean;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize?: (id: string, width: number, height: number) => void;
  onTile?: (id: string, side: 'left' | 'right') => void;
  animationSpeed?: 'smooth' | 'snappy' | 'reduced';
  disableBlur?: boolean;
  children: React.ReactNode;
}

export const WindowFrame: React.FC<WindowFrameProps> = ({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  onResize,
  onTile,
  animationSpeed = 'smooth',
  disableBlur = false,
  children,
}) => {
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [hiddenAfterMin, setHiddenAfterMin] = useState(win.minimized);
  const [isInteracting, setIsInteracting] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const onWinResize = () => setIsCompactViewport(window.innerWidth < 768);
    window.addEventListener('resize', onWinResize);
    return () => {
      window.removeEventListener('resize', onWinResize);
      cleanupRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!win.minimized) {
      setHiddenAfterMin(false);
    }
  }, [win.minimized]);

  const effectiveMaximized = win.maximized || isCompactViewport;

  const handlePointerDownHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || effectiveMaximized || (e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    setIsInteracting(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
    const handleMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      onMove(win.id, Math.max(8, dragRef.current.origX + dx), Math.max(40, dragRef.current.origY + dy));
    };
    const handleUp = () => {
      dragRef.current = null;
      setIsInteracting(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      cleanupRef.current = null;
    };
    cleanupRef.current?.();
    cleanupRef.current = handleUp;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || effectiveMaximized || !onResize) return;
    e.stopPropagation();
    onFocus(win.id);
    setIsInteracting(true);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: win.width,
      origH: win.height,
    };
    const handleMove = (ev: PointerEvent) => {
      if (!resizeRef.current) return;
      const nw = Math.max(420, resizeRef.current.origW + (ev.clientX - resizeRef.current.startX));
      const nh = Math.max(320, resizeRef.current.origH + (ev.clientY - resizeRef.current.startY));
      onResize(win.id, nw, nh);
    };
    const handleUp = () => {
      resizeRef.current = null;
      setIsInteracting(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      cleanupRef.current = null;
    };
    cleanupRef.current?.();
    cleanupRef.current = handleUp;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const frameStyle: React.CSSProperties = effectiveMaximized
    ? {
        left: isCompactViewport ? 8 : 12,
        top: 44,
        width: isCompactViewport ? 'calc(100vw - 16px)' : 'calc(100vw - 24px)',
        height: isCompactViewport ? 'calc(100vh - 126px)' : 'calc(100vh - 130px)',
        zIndex: win.zIndex,
        visibility: hiddenAfterMin && win.minimized ? 'hidden' : 'visible',
        pointerEvents: win.minimized ? 'none' : 'auto',
      }
    : {
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100vh - 132px)',
        zIndex: win.zIndex,
        visibility: hiddenAfterMin && win.minimized ? 'hidden' : 'visible',
        pointerEvents: win.minimized ? 'none' : 'auto',
      };

  const surfaceClass = disableBlur
    ? 'bg-slate-900/95 border border-white/15 shadow-2xl'
    : 'liquid-glass-surface';

  const openTransition =
    animationSpeed === 'reduced'
      ? { duration: 0.08 }
      : animationSpeed === 'snappy'
      ? { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.75 }
      : { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.9 };

  const minDuration = animationSpeed === 'reduced' ? 0.06 : animationSpeed === 'snappy' ? 0.16 : 0.26;

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.93, y: 18 }}
      animate={
        win.minimized
          ? {
              opacity: 0,
              scale: 0.18,
              y: 360,
              transition: { duration: minDuration, ease: [0.32, 0.72, 0, 1] },
            }
          : {
              opacity: 1,
              scale: 1,
              y: 0,
              transition: openTransition,
            }
      }
      exit={{
        opacity: 0,
        scale: 0.9,
        y: 16,
        transition: { duration: animationSpeed === 'reduced' ? 0.06 : 0.16, ease: [0.4, 0, 1, 1] },
      }}
      onAnimationComplete={() => {
        if (win.minimized) setHiddenAfterMin(true);
      }}
      style={{ ...frameStyle, transformOrigin: 'bottom center' }}
      onMouseDown={() => onFocus(win.id)}
      aria-label={`${win.title} window`}
      aria-hidden={win.minimized}
      className={`fixed rounded-2xl overflow-hidden flex flex-col ${surfaceClass} ${
        !isInteracting && animationSpeed !== 'reduced'
          ? 'transition-[left,top,width,height,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
          : ''
      } ${isActive ? 'ring-1 ring-sky-400/45' : 'opacity-95'}`}
    >
      <div
        onPointerDown={handlePointerDownHeader}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          soundFx.playDockTap();
          onToggleMaximize(win.id);
        }}
        className="h-11 px-4 flex items-center justify-between border-b border-slate-900/10 dark:border-white/10 select-none cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`Close ${win.title}`}
            onClick={(e) => {
              e.stopPropagation();
              soundFx.playWindowClose();
              onClose(win.id);
            }}
            className="group w-3.5 h-3.5 rounded-full bg-rose-500 hover:bg-rose-400 flex items-center justify-center text-rose-950/80 transition cursor-pointer"
          >
            <X className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            aria-label={`Minimize ${win.title}`}
            onClick={(e) => {
              e.stopPropagation();
              soundFx.playDockTap();
              onMinimize(win.id);
            }}
            className="group w-3.5 h-3.5 rounded-full bg-amber-400 hover:bg-amber-300 flex items-center justify-center text-amber-950/80 transition cursor-pointer"
          >
            <Minus className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100" />
          </button>
          <button
            type="button"
            aria-label={`Toggle maximize ${win.title}`}
            onClick={(e) => {
              e.stopPropagation();
              soundFx.playDockTap();
              onToggleMaximize(win.id);
            }}
            className="group w-3.5 h-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-emerald-950/80 transition cursor-pointer"
          >
            {win.maximized ? (
              <Minimize2 className="w-2 h-2 opacity-0 group-hover:opacity-100" />
            ) : (
              <Maximize2 className="w-2 h-2 opacity-0 group-hover:opacity-100" />
            )}
          </button>
        </div>

        <h2 className="text-xs font-semibold tracking-tight text-slate-800 dark:text-slate-100 truncate px-3">
          {win.title}
        </h2>

        <div className="hidden sm:flex items-center gap-1">
          {onTile && (
            <>
              <button
                type="button"
                title="Snap window left"
                aria-label={`Snap ${win.title} left`}
                onClick={(e) => {
                  e.stopPropagation();
                  soundFx.playDockTap();
                  onTile(win.id, 'left');
                }}
                className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 hover:bg-sky-500/20 text-[10px] font-mono cursor-pointer"
              >
                ◧
              </button>
              <button
                type="button"
                title="Snap window right"
                aria-label={`Snap ${win.title} right`}
                onClick={(e) => {
                  e.stopPropagation();
                  soundFx.playDockTap();
                  onTile(win.id, 'right');
                }}
                className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 hover:bg-sky-500/20 text-[10px] font-mono cursor-pointer"
              >
                ◨
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {children}
      </div>

      {!effectiveMaximized && onResize && (
        <div
          onPointerDown={handlePointerDownResize}
          title="Drag to resize window"
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize opacity-40 hover:opacity-100"
        >
          <svg viewBox="0 0 16 16" className="w-full h-full text-slate-400">
            <path d="M11 15 L15 11 M7 15 L15 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </motion.section>
  );
};
