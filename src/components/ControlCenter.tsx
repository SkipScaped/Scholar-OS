import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Compass,
  FolderOpen,
  LayoutGrid,
  Lock,
  Moon,
  MousePointer2,
  PanelBottomClose,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Switch } from '@/src/components/ui/switch';
import type { CursorStyleMode } from './CustomCursor';
import { soundFx } from '../utils/soundFx';
import type { ScholarState } from '../utils/storage';

interface ControlCenterProps {
  open: boolean;
  onClose: () => void;
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  showWidgets: boolean;
  onToggleWidgets: () => void;
  onCascadeWindows: () => void;
  onTileSplit: () => void;
  onOpenApp: (appId: string) => void;
  onLockScreen?: () => void;
  onSleep?: () => void;
}

export const ControlCenter: React.FC<ControlCenterProps> = ({
  open,
  onClose,
  state,
  updateState,
  showWidgets,
  onToggleWidgets,
  onCascadeWindows,
  onTileSplit,
  onOpenApp,
  onLockScreen,
  onSleep,
}) => {
  const reduced = state.animationSpeed === 'reduced';

  const setCursor = (cursorStyle: CursorStyleMode) => {
    soundFx.playDockTap();
    updateState((prev) => ({ ...prev, cursorStyle }));
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="control-center-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.08 : 0.16 }}
          className="fixed inset-0 z-[125]"
          onMouseDown={onClose}
        >
          <motion.div
            key="control-center-panel"
            role="dialog"
            aria-label="Scholar OS Control Center"
            onMouseDown={(e) => e.stopPropagation()}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
            transition={
              reduced
                ? { duration: 0.08 }
                : { type: 'spring', stiffness: 420, damping: 30, mass: 0.72 }
            }
            className="fixed top-11 right-3 w-80 max-w-[calc(100vw-24px)] origin-top-right rounded-2xl liquid-glass-surface p-4 space-y-3.5 text-xs text-slate-900 dark:text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div className="flex items-center gap-2 font-semibold">
                <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                <span>Quick Control Center</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onClose}
                aria-label="Close Control Center"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>

            {/* Custom Mouse Selector */}
            <div className="space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                <MousePointer2 className="w-3.5 h-3.5 text-primary" />
                Custom Mouse Cursor
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['system', 'System'],
                    ['macos', 'Mac Arrow'],
                    ['ring', 'Precision'],
                  ] as const
                ).map(([id, label]) => (
                  <Button
                    key={id}
                    type="button"
                    size="sm"
                    variant={state.cursorStyle === id ? 'default' : 'secondary'}
                    onClick={() => setCursor(id)}
                    className="w-full"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Smooth Switch Controls */}
            <div className="space-y-2 rounded-xl border border-border bg-card/65 p-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  {state.darkMode ? (
                    <Moon className="w-3.5 h-3.5 text-primary" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  Dark Liquid Glass
                </span>
                <Switch
                  aria-label="Toggle dark glass theme"
                  checked={state.darkMode}
                  onCheckedChange={(checked) => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, darkMode: checked }));
                  }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  {state.soundMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  UI Sound Effects
                </span>
                <Switch
                  aria-label="Toggle UI sound effects"
                  checked={!state.soundMuted}
                  onCheckedChange={(checked) =>
                    updateState((prev) => ({ ...prev, soundMuted: !checked }))
                  }
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  <PanelBottomClose className="w-3.5 h-3.5 text-primary" />
                  Auto-Hide Dock
                </span>
                <Switch
                  aria-label="Toggle auto-hide dock"
                  checked={state.dockAutoHide}
                  onCheckedChange={(checked) => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, dockAutoHide: checked }));
                  }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                  Studying Only Filter
                </span>
                <Switch
                  aria-label="Toggle studying only filter"
                  checked={state.studyFocusOnly}
                  onCheckedChange={(checked) => {
                    soundFx.playDockTap();
                    updateState((prev) => ({ ...prev, studyFocusOnly: checked }));
                  }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Desktop Widgets
                </span>
                <Switch
                  aria-label="Toggle desktop widgets"
                  checked={showWidgets}
                  onCheckedChange={() => {
                    soundFx.playDockTap();
                    onToggleWidgets();
                  }}
                />
              </label>
            </div>

            {/* Easy Window Organization & Quick Launch */}
            <div className="space-y-2 pt-2 border-t border-border">
              <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-primary" />
                Window Layout & Launch
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onTileSplit();
                    onClose();
                  }}
                >
                  Tile Side-by-Side
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onCascadeWindows();
                    onClose();
                  }}
                >
                  Cascade Windows
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={() => {
                    onOpenApp('browser');
                    onClose();
                  }}
                >
                  <Compass className="w-3.5 h-3.5" />
                  Open Browser
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="success"
                  onClick={() => {
                    onOpenApp('finder');
                    onClose();
                  }}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  File Explorer
                </Button>
              </div>
            </div>

            {(onLockScreen || onSleep) && (
              <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-border">
                {onLockScreen && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      soundFx.playDockTap();
                      onClose();
                      onLockScreen();
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Screen
                  </Button>
                )}
                {onSleep && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      soundFx.playDockTap();
                      onClose();
                      onSleep();
                    }}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    Sleep
                  </Button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
