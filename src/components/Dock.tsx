import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions,
} from 'motion/react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import { cn } from '@/src/lib/utils';
import { computeDockBorderRadius, computeDockItemSize } from '@/src/utils/localModelHelpers';

export interface DockMenuItem {
  label?: string;
  separator?: boolean;
  checked?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  icon?: React.ReactNode;
  onClick?: () => void;
  onCheckedChange?: (checked: boolean) => void;
  items?: DockMenuItem[];
}

export interface DockItemConfig {
  id?: string;
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  minimized?: boolean;
  badge?: number | string;
  tileClassName?: string;
  onClick?: () => void;
  menu?: DockMenuItem[];
}

export interface DockSeparatorConfig {
  separator: true;
  id?: string;
}

export type DockEntry = DockItemConfig | DockSeparatorConfig;

export type DockPosition = 'bottom' | 'top' | 'left' | 'right';

export interface DockProps {
  items: DockEntry[];
  baseItemSize?: number;
  magnification?: number;
  panelHeight?: number;
  accentColor?: string;
  badgeColor?: string;
  position?: DockPosition;
  distance?: number;
  gap?: number;
  roundness?: number;
  bounce?: boolean;
  autoHide?: boolean;
  tiles?: boolean;
  showLabels?: boolean;
  showIndicators?: boolean;
  showBadges?: boolean;
  disableMagnification?: boolean;
  spring?: SpringOptions;
  className?: string;
  ariaLabel?: string;
}

const DEFAULT_SPRING: SpringOptions = {
  mass: 0.1,
  stiffness: 190,
  damping: 16,
};

const SEPARATOR_SPAN = 5; // 1px line + mx-0.5 (2px each side)

function isSeparator(entry: DockEntry): entry is DockSeparatorConfig {
  return 'separator' in entry && entry.separator === true;
}

function renderDockMenuEntries(entries: DockMenuItem[], prefix: string): React.ReactNode {
  return entries.map((entry, idx) => {
    const key = `${prefix}-${idx}-${entry.label || 'sep'}`;
    if (entry.separator) {
      return <DropdownMenuSeparator key={key} />;
    }
    if (entry.items && entry.items.length > 0) {
      return (
        <DropdownMenuSub key={key}>
          <DropdownMenuSubTrigger disabled={entry.disabled}>
            {entry.icon && <span className="shrink-0 opacity-80">{entry.icon}</span>}
            <span>{entry.label}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent
            sideOffset={6}
            alignOffset={-8}
            collisionPadding={{ top: 44, bottom: 96, left: 12, right: 12 }}
          >
            {renderDockMenuEntries(entry.items, key)}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      );
    }
    if (typeof entry.checked === 'boolean') {
      return (
        <DropdownMenuCheckboxItem
          key={key}
          checked={entry.checked}
          disabled={entry.disabled}
          onCheckedChange={(next) => {
            entry.onCheckedChange?.(Boolean(next));
            entry.onClick?.();
          }}
        >
          {entry.label}
        </DropdownMenuCheckboxItem>
      );
    }
    return (
      <DropdownMenuItem
        key={key}
        disabled={entry.disabled}
        onSelect={() => {
          entry.onClick?.();
        }}
        className={cn(
          entry.destructive && 'text-rose-600 dark:text-rose-400 focus:bg-rose-600 focus:text-white',
        )}
      >
        {entry.icon && <span className="shrink-0 opacity-80">{entry.icon}</span>}
        <span>{entry.label}</span>
      </DropdownMenuItem>
    );
  });
}

interface DockItemViewProps {
  item: DockItemConfig;
  mouseOffset: MotionValue<number>;
  restCenterFromMid: number;
  baseItemSize: number;
  magnification: number;
  distance: number;
  roundness: number;
  accentColor: string;
  badgeColor: string;
  position: DockPosition;
  bounce: boolean;
  tiles: boolean;
  showLabels: boolean;
  showIndicators: boolean;
  showBadges: boolean;
  disableMagnification: boolean;
  anyMenuOpen: boolean;
  springConfig: SpringOptions;
  onMenuOpenChange: (open: boolean) => void;
}

const DockItemView: React.FC<DockItemViewProps> = ({
  item,
  mouseOffset,
  restCenterFromMid,
  baseItemSize,
  magnification,
  distance,
  roundness,
  accentColor,
  badgeColor,
  position,
  bounce,
  tiles,
  showLabels,
  showIndicators,
  showBadges,
  disableMagnification,
  anyMenuOpen,
  springConfig,
  onMenuOpenChange,
}) => {
  const bounceTimerRef = useRef<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isBouncing, setIsBouncing] = useState(false);

  const hasMenu = Boolean(item.menu && item.menu.length > 0);
  const baseIconFontSize = Math.max(16, Math.round(baseItemSize * (tiles ? 0.5 : 0.68)));

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (anyMenuOpen) setHovered(false);
  }, [anyMenuOpen]);

  // Compute target size against invariant unmagnified center (no layout reads per mousemove, no neighbor-push wobble)
  const targetSize = useMotionValue(baseItemSize);

  useEffect(() => {
    const update = (val: number) => {
      if (disableMagnification || anyMenuOpen || !Number.isFinite(val)) {
        targetSize.set(baseItemSize);
        return;
      }
      targetSize.set(
        computeDockItemSize(val - restCenterFromMid, baseItemSize, magnification, distance),
      );
    };
    update(mouseOffset.get());
    return mouseOffset.on('change', update);
  }, [
    mouseOffset,
    targetSize,
    restCenterFromMid,
    baseItemSize,
    magnification,
    distance,
    disableMagnification,
    anyMenuOpen,
  ]);

  const size = useSpring(targetSize, springConfig);
  // GPU-composited subpixel icon scaling avoids 1px fontSize quantization jitter during spring motion
  const iconScale = useTransform(size, (s) => (baseItemSize > 0 ? s / baseItemSize : 1));
  const tileRadius = useTransform(size, (s) => computeDockBorderRadius(s, roundness));

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setMenuOpen(next);
      onMenuOpenChange(next);
      if (next) setHovered(false);
    },
    [onMenuOpenChange],
  );

  const handleClick = () => {
    if (bounce && !disableMagnification) {
      setIsBouncing(false);
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
      requestAnimationFrame(() => {
        setIsBouncing(true);
        bounceTimerRef.current = window.setTimeout(() => setIsBouncing(false), 540);
      });
    }
    item.onClick?.();
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (!hasMenu) return;
    e.preventDefault();
    e.stopPropagation();
    handleOpenChange(true);
  };

  const labelVisible = showLabels && (hovered || focused) && !menuOpen && !anyMenuOpen;
  const badgeText =
    showBadges && item.badge !== undefined && item.badge !== null && item.badge !== 0 && item.badge !== ''
      ? typeof item.badge === 'number' && item.badge > 99
        ? '99+'
        : String(item.badge)
      : null;

  const bounceAnimate = isBouncing
    ? position === 'top'
      ? { y: [0, 12, 0, 5, 0] }
      : position === 'left'
      ? { x: [0, 12, 0, 5, 0] }
      : position === 'right'
      ? { x: [0, -12, 0, -5, 0] }
      : { y: [0, -14, 0, -6, 0] }
    : { x: 0, y: 0 };

  const menuSide =
    position === 'bottom' ? 'top' : position === 'top' ? 'bottom' : position === 'left' ? 'right' : 'left';

  const labelPositionClass =
    position === 'top'
      ? 'top-full mt-2.5 left-1/2 -translate-x-1/2'
      : position === 'left'
      ? 'left-full ml-3 top-1/2 -translate-y-1/2'
      : position === 'right'
      ? 'right-full mr-3 top-1/2 -translate-y-1/2'
      : 'bottom-full mb-2.5 left-1/2 -translate-x-1/2';

  const indicatorPositionClass =
    position === 'top'
      ? '-top-[6px] left-1/2 -translate-x-1/2'
      : position === 'left'
      ? '-left-[6px] top-1/2 -translate-y-1/2'
      : position === 'right'
      ? '-right-[6px] top-1/2 -translate-y-1/2'
      : '-bottom-[6px] left-1/2 -translate-x-1/2';

  const showDot = showIndicators && (item.active || item.minimized);

  return (
    <motion.div
      style={{ width: size, height: size }}
      data-dock-item={item.id || item.label}
      className="relative flex items-center justify-center shrink-0 select-none"
    >
      {/* Floating Hover / Focus Label */}
      <AnimatePresence>
        {labelVisible && (
          <motion.div
            initial={{ opacity: 0, y: position === 'top' ? -4 : 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: position === 'top' ? -3 : 4, scale: 0.94 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            role="tooltip"
            className={cn(
              'pointer-events-none absolute z-[160] whitespace-nowrap rounded-lg border border-border bg-popover/95 px-2.5 py-1 text-[11px] font-medium text-popover-foreground shadow-xl backdrop-blur-xl',
              labelPositionClass,
            )}
          >
            {item.label}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right-click shadcn DropdownMenu anchored to this dock icon */}
      {hasMenu && (
        <DropdownMenu open={menuOpen} onOpenChange={handleOpenChange}>
          <DropdownMenuTrigger asChild>
            <span
              aria-hidden="true"
              tabIndex={-1}
              className="pointer-events-none absolute inset-0"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={menuSide}
            align="center"
            sideOffset={14}
            collisionPadding={{ top: 44, bottom: 96, left: 12, right: 12 }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <DropdownMenuLabel className="truncate">{item.label}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {renderDockMenuEntries(item.menu!, item.id || item.label)}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Bouncing Icon Button */}
      <motion.div
        animate={bounceAnimate}
        transition={
          isBouncing
            ? { duration: 0.52, ease: [0.22, 1, 0.36, 1], times: [0, 0.28, 0.58, 0.78, 1] }
            : { duration: 0.15 }
        }
        className="w-full h-full will-change-transform"
      >
        <motion.button
          type="button"
          aria-label={item.label}
          aria-haspopup={hasMenu ? 'menu' : undefined}
          aria-expanded={hasMenu && menuOpen ? true : undefined}
          onClick={handleClick}
          onContextMenu={handleContextMenu}
          onMouseEnter={() => {
            if (!anyMenuOpen) setHovered(true);
          }}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          whileTap={disableMagnification ? { scale: 0.94 } : { scale: 0.91 }}
          style={{ borderRadius: tileRadius }}
          className={cn(
            'relative flex w-full h-full items-center justify-center cursor-pointer outline-none transition-shadow duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
            tiles
              ? cn(
                  'text-white shadow-[0_8px_18px_rgba(2,6,23,0.28),inset_0_1px_0_rgba(255,255,255,0.42)] ring-1 ring-white/25 hover:shadow-[0_12px_24px_rgba(2,6,23,0.36),inset_0_1px_0_rgba(255,255,255,0.55)]',
                  item.tileClassName || 'bg-gradient-to-br from-slate-700 to-slate-900',
                )
              : 'text-foreground hover:bg-secondary/70',
          )}
        >
          <motion.span
            style={{ fontSize: baseIconFontSize, scale: iconScale }}
            className="flex items-center justify-center leading-none pointer-events-none will-change-transform"
          >
            {item.icon}
          </motion.span>

          {/* Subtle top specular glass sheen for tiles */}
          {tiles && (
            <motion.span
              aria-hidden="true"
              style={{ borderRadius: tileRadius }}
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/24 via-transparent to-black/14"
            />
          )}
        </motion.button>
      </motion.div>

      {/* Notification Badge */}
      <AnimatePresence>
        {badgeText && (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 480, damping: 24 }}
            style={{ backgroundColor: badgeColor }}
            aria-label={`${badgeText} pending`}
            className="pointer-events-none absolute -top-1 -right-1 z-20 flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white shadow-md ring-2 ring-white/80 dark:ring-slate-900/90 tabular-nums"
          >
            {badgeText}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Active / Minimized Indicator Dot */}
      <AnimatePresence>
        {showDot && (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 440, damping: 26 }}
            aria-hidden="true"
            style={{
              backgroundColor: item.minimized && !item.active ? '#f59e0b' : accentColor,
              boxShadow:
                item.minimized && !item.active
                  ? '0 0 6px rgba(245, 158, 11, 0.7)'
                  : `0 0 8px ${accentColor}`,
            }}
            className={cn(
              'pointer-events-none absolute h-[4px] w-[4px] rounded-full',
              indicatorPositionClass,
            )}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export const Dock: React.FC<DockProps> = ({
  items,
  baseItemSize = 50,
  magnification = 70,
  panelHeight = 68,
  accentColor = '#0a84ff',
  badgeColor = '#ff453a',
  position = 'bottom',
  distance = 200,
  gap = 10,
  roundness = 0.5,
  bounce = true,
  autoHide = false,
  tiles = true,
  showLabels = true,
  showIndicators = true,
  showBadges = true,
  disableMagnification = false,
  spring = DEFAULT_SPRING,
  className,
  ariaLabel = 'Application Dock',
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const mouseOffset = useMotionValue(Infinity);
  const [openMenuCount, setOpenMenuCount] = useState(0);
  const [dockRevealed, setDockRevealed] = useState(!autoHide);
  const hideTimerRef = useRef<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setDockRevealed(!autoHide);
  }, [autoHide]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const isCompact = viewportWidth < 860;
  const isVertical = position === 'left' || position === 'right';
  const effectiveBaseSize = isCompact ? Math.min(baseItemSize, 42) : baseItemSize;
  const effectiveGap = isCompact ? Math.min(gap, 7) : gap;
  const effectivePanelHeight = isCompact ? Math.max(64, Math.min(panelHeight, 66)) : panelHeight;
  const effectiveDisableMag = disableMagnification || isCompact;
  const anyMenuOpen = openMenuCount > 0;

  // Precompute invariant resting centers along the dock axis
  const { restOffsets, totalRestSpan } = useMemo(() => {
    const offsets: number[] = [];
    let cursor = 0;
    items.forEach((entry, idx) => {
      const span = isSeparator(entry) ? SEPARATOR_SPAN : effectiveBaseSize;
      offsets.push(cursor + span / 2);
      cursor += span;
      if (idx < items.length - 1) cursor += effectiveGap;
    });
    return { restOffsets: offsets, totalRestSpan: cursor };
  }, [items, effectiveBaseSize, effectiveGap]);

  const springConfig = useMemo<SpringOptions>(
    () => ({
      mass: spring.mass ?? DEFAULT_SPRING.mass,
      stiffness: spring.stiffness ?? DEFAULT_SPRING.stiffness,
      damping: spring.damping ?? DEFAULT_SPRING.damping,
    }),
    [spring.mass, spring.stiffness, spring.damping],
  );

  const handleMenuOpenChange = useCallback(
    (open: boolean) => {
      mouseOffset.set(Infinity);
      setOpenMenuCount((prev) => Math.max(0, prev + (open ? 1 : -1)));
    },
    [mouseOffset],
  );

  const revealDock = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setDockRevealed(true);
  }, []);

  const scheduleHideDock = useCallback(() => {
    if (!autoHide || anyMenuOpen) return;
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setDockRevealed(false);
    }, 340);
  }, [autoHide, anyMenuOpen]);

  // Passive window listeners prevent stuck magnification if pointer leaves rapidly and make auto-hide edge reveal reliable
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (autoHide && !dockRevealed) {
        const edge = 16;
        const hitEdge =
          position === 'top'
            ? e.clientY <= edge
            : position === 'left'
            ? e.clientX <= edge
            : position === 'right'
            ? e.clientX >= window.innerWidth - edge
            : e.clientY >= window.innerHeight - edge;
        if (hitEdge) revealDock();
      }
      if (!effectiveDisableMag && Number.isFinite(mouseOffset.get())) {
        const rect = navRef.current?.getBoundingClientRect();
        if (rect) {
          const pad = Math.max(36, magnification - effectiveBaseSize + 18);
          const outside =
            e.clientX < rect.left - pad ||
            e.clientX > rect.right + pad ||
            e.clientY < rect.top - pad ||
            e.clientY > rect.bottom + pad;
          if (outside) {
            mouseOffset.set(Infinity);
            scheduleHideDock();
          }
        }
      }
    };

    const handleReset = () => {
      mouseOffset.set(Infinity);
      scheduleHideDock();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', handleReset);
    document.addEventListener('mouseleave', handleReset);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', handleReset);
      document.removeEventListener('mouseleave', handleReset);
    };
  }, [
    autoHide,
    dockRevealed,
    position,
    revealDock,
    scheduleHideDock,
    effectiveDisableMag,
    mouseOffset,
    magnification,
    effectiveBaseSize,
  ]);

  const updateMouseOffset = (clientX: number, clientY: number) => {
    if (effectiveDisableMag || anyMenuOpen) return;
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const center = isVertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
    mouseOffset.set((isVertical ? clientY : clientX) - center);
  };

  const isVisible = !autoHide || dockRevealed || anyMenuOpen;

  const hiddenOffset =
    position === 'top'
      ? { y: -(effectivePanelHeight + 28), opacity: 0.01 }
      : position === 'left'
      ? { x: -(effectivePanelHeight + 28), opacity: 0.01 }
      : position === 'right'
      ? { x: effectivePanelHeight + 28, opacity: 0.01 }
      : { y: effectivePanelHeight + 28, opacity: 0.01 };

  const wrapperPositionClass =
    position === 'top'
      ? 'top-3 left-1/2 -translate-x-1/2'
      : position === 'left'
      ? 'left-3 top-1/2 -translate-y-1/2'
      : position === 'right'
      ? 'right-3 top-1/2 -translate-y-1/2'
      : 'bottom-3 left-1/2 -translate-x-1/2';

  const alignClass =
    position === 'top'
      ? 'items-start flex-row'
      : position === 'left'
      ? 'items-start flex-col'
      : position === 'right'
      ? 'items-end flex-col'
      : 'items-end flex-row';

  const panelRadius = Math.max(
    14,
    computeDockBorderRadius(effectiveBaseSize, roundness) + Math.round((effectivePanelHeight - effectiveBaseSize) / 2),
  );

  const railStyle: React.CSSProperties = isVertical
    ? {
        width: effectivePanelHeight,
        gap: isCompact ? 0 : effectiveGap,
        borderRadius: panelRadius,
        paddingTop: isCompact ? 0 : Math.max(10, Math.round(effectiveGap * 1.1)),
        paddingBottom: isCompact ? 0 : Math.max(10, Math.round(effectiveGap * 1.1)),
        paddingLeft: isCompact ? 0 : position === 'left' ? 9 : 11,
        paddingRight: isCompact ? 0 : position === 'right' ? 9 : 11,
      }
    : {
        height: effectivePanelHeight,
        gap: isCompact ? 0 : effectiveGap,
        borderRadius: panelRadius,
        paddingLeft: isCompact ? 0 : Math.max(12, Math.round(effectiveGap * 1.2)),
        paddingRight: isCompact ? 0 : Math.max(12, Math.round(effectiveGap * 1.2)),
        paddingBottom: isCompact ? 0 : position === 'bottom' ? 11 : 7,
        paddingTop: isCompact ? 0 : position === 'top' ? 11 : 7,
      };

  const hotspotClass =
    position === 'top'
      ? 'fixed top-0 left-0 right-0 h-4 z-[94]'
      : position === 'left'
      ? 'fixed top-0 bottom-0 left-0 w-4 z-[94]'
      : position === 'right'
      ? 'fixed top-0 bottom-0 right-0 w-4 z-[94]'
      : 'fixed bottom-0 left-0 right-0 h-5 z-[94]';

  const renderedEntries = items.map((entry, idx) => {
    if (isSeparator(entry)) {
      return (
        <div
          key={entry.id || `sep-${idx}`}
          role="separator"
          aria-orientation={isVertical ? 'horizontal' : 'vertical'}
          style={
            isVertical
              ? { width: Math.round(effectiveBaseSize * 0.68), height: 1 }
              : { height: Math.round(effectiveBaseSize * 0.68), width: 1 }
          }
          className="shrink-0 self-center bg-slate-900/18 dark:bg-white/22 mx-0.5 rounded-full"
        />
      );
    }
    return (
      <DockItemView
        key={entry.id || `${entry.label}-${idx}`}
        item={entry}
        mouseOffset={mouseOffset}
        restCenterFromMid={restOffsets[idx] - totalRestSpan / 2}
        baseItemSize={effectiveBaseSize}
        magnification={magnification}
        distance={distance}
        roundness={roundness}
        accentColor={accentColor}
        badgeColor={badgeColor}
        position={position}
        bounce={bounce}
        tiles={tiles}
        showLabels={showLabels}
        showIndicators={showIndicators}
        showBadges={showBadges}
        disableMagnification={effectiveDisableMag}
        anyMenuOpen={anyMenuOpen}
        springConfig={springConfig}
        onMenuOpenChange={handleMenuOpenChange}
      />
    );
  });

  return (
    <>
      {autoHide && !isVisible && (
        <div
          aria-hidden="true"
          onMouseEnter={revealDock}
          className={hotspotClass}
        />
      )}

      <div
        ref={wrapperRef}
        className={cn(
          'no-print fixed z-[95] pointer-events-none flex justify-center max-w-[calc(100vw-16px)]',
          wrapperPositionClass,
          className,
        )}
      >
        <motion.nav
          ref={navRef}
          aria-label={ariaLabel}
          initial={false}
          animate={isVisible ? { x: 0, y: 0, opacity: 1 } : hiddenOffset}
          transition={{ type: 'spring', stiffness: 320, damping: 28, mass: 0.7 }}
          onMouseEnter={(e) => {
            revealDock();
            updateMouseOffset(e.clientX, e.clientY);
          }}
          onMouseMove={(e) => updateMouseOffset(e.clientX, e.clientY)}
          onMouseLeave={() => {
            mouseOffset.set(Infinity);
            scheduleHideDock();
          }}
          onPointerLeave={() => {
            mouseOffset.set(Infinity);
            scheduleHideDock();
          }}
          style={railStyle}
          className={cn(
            'liquid-dock flex will-change-transform',
            isVisible ? 'pointer-events-auto' : 'pointer-events-none',
            isCompact ? 'overflow-hidden max-w-full' : cn('overflow-visible', alignClass),
          )}
        >
          {isCompact ? (
            <div
              style={{
                gap: effectiveGap,
                paddingLeft: 12,
                paddingRight: 14,
                paddingTop: 9,
                paddingBottom: 13,
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0px, black 8px, black calc(100% - 16px), transparent 100%)',
                maskImage:
                  'linear-gradient(to right, transparent 0px, black 8px, black calc(100% - 16px), transparent 100%)',
              }}
              className={cn('flex h-full w-full overflow-x-auto no-scrollbar', alignClass)}
            >
              {renderedEntries}
            </div>
          ) : (
            renderedEntries
          )}
        </motion.nav>
      </div>
    </>
  );
};

export default Dock;
