import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AlertCircleIcon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  LockPasswordIcon,
  Moon01Icon,
  Mortarboard01Icon,
  PowerIcon,
  ShutDownIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { verifyPasscode } from '../utils/securityHelpers';
import { soundFx } from '../utils/soundFx';
import type { LockSecuritySettings, WallpaperTheme } from '../utils/storage';
import { AppIconTile } from './AppIconTile';

export type SystemPowerState = 'active' | 'locked' | 'sleeping' | 'restarting' | 'shutting-down' | 'off' | 'booting';
export type PowerConfirmKind = 'restart' | 'shutdown' | 'logout' | null;

interface SystemOverlaysProps {
  powerState: SystemPowerState;
  wallpaper: WallpaperTheme;
  wallpaperStyle: string;
  liquidWallpaperSrc: string;
  lockSecurity: LockSecuritySettings;
  userEmail?: string | null;
  onUnlock: () => void;
  onWake: () => void;
  onPowerOn: () => void;
  onSleep: () => void;
  onRequestRestart: () => void;
  onRequestShutdown: () => void;
  onResetForgottenPasscode: () => void;
  aboutOpen: boolean;
  onCloseAbout: () => void;
  stats: { notes: number; flashcards: number; files: number; shortcuts: number; chats: number };
  powerConfirm: PowerConfirmKind;
  onClosePowerConfirm: () => void;
  onConfirmPower: (kind: Exclude<PowerConfirmKind, null>, reopenWindows: boolean) => void;
}

export const SystemOverlays: React.FC<SystemOverlaysProps> = ({
  powerState,
  wallpaper,
  wallpaperStyle,
  liquidWallpaperSrc,
  lockSecurity,
  userEmail,
  onUnlock,
  onWake,
  onPowerOn,
  onSleep,
  onRequestRestart,
  onRequestShutdown,
  onResetForgottenPasscode,
  aboutOpen,
  onCloseAbout,
  stats,
  powerConfirm,
  onClosePowerConfirm,
  onConfirmPower,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [passInput, setPassInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [reopenWindows, setReopenWindows] = useState(true);

  useEffect(() => {
    if (powerState === 'active' || powerState === 'off') return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [powerState]);

  useEffect(() => {
    if (powerState === 'locked') {
      setPassInput('');
      setErrorMsg(null);
      setShowHint(false);
      setForgotOpen(false);
    }
  }, [powerState]);

  useEffect(() => {
    if (powerState !== 'sleeping') return;
    const handleWakeKey = (e: KeyboardEvent) => {
      e.preventDefault();
      onWake();
    };
    window.addEventListener('keydown', handleWakeKey);
    return () => window.removeEventListener('keydown', handleWakeKey);
  }, [powerState, onWake]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockSecurity.enabled) {
      soundFx.playSuccess();
      onUnlock();
      return;
    }
    if (!passInput.trim()) {
      setErrorMsg('Enter your passcode to unlock.');
      setShakeKey((k) => k + 1);
      return;
    }
    setChecking(true);
    setErrorMsg(null);
    try {
      const ok = await verifyPasscode(passInput, lockSecurity.passwordHash, lockSecurity.passwordSalt);
      if (ok) {
        soundFx.playSuccess();
        setPassInput('');
        onUnlock();
      } else {
        setErrorMsg('Incorrect passcode. Try again.');
        setShakeKey((k) => k + 1);
        setPassInput('');
      }
    } finally {
      setChecking(false);
    }
  };

  const displayName = lockSecurity.displayName || 'Scholar';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'S';

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <>
      {/* 1. Lock Screen */}
      <AnimatePresence>
        {powerState === 'locked' && (
          <motion.div
            key="scholar-lock-screen"
            role="dialog"
            aria-modal="true"
            aria-label="Scholar OS Lock Screen"
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[200] flex flex-col items-center justify-between px-6 py-12 text-white overflow-hidden select-none"
            style={{ background: wallpaperStyle }}
          >
            {wallpaper === 'liquid-blue' && (
              <img
                src={liquidWallpaperSrc}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-75 pointer-events-none"
              />
            )}
            <div className="absolute inset-0 bg-slate-950/48 backdrop-blur-2xl pointer-events-none" />

            {/* Top macOS-style Clock */}
            <div className="relative z-10 text-center space-y-1 pt-4">
              <p className="text-sm font-medium text-white/80 tracking-wide">{dateStr}</p>
              <p className="text-6xl sm:text-7xl font-display font-bold tracking-tight tabular-nums drop-shadow-lg">
                {timeStr}
              </p>
            </div>

            {/* Center User & Passcode Form */}
            <div className="relative z-10 w-full max-w-xs flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 ring-2 ring-white/40 shadow-2xl flex items-center justify-center text-2xl font-display font-bold">
                {initials}
              </div>
              <div className="text-center">
                <p className="text-lg font-semibold tracking-tight">{displayName}</p>
                {userEmail && <p className="text-[11px] text-white/65">{userEmail}</p>}
              </div>

              {lockSecurity.enabled ? (
                <motion.form
                  key={shakeKey}
                  animate={shakeKey > 0 ? { x: [0, -10, 10, -7, 7, -3, 3, 0] } : undefined}
                  transition={{ duration: 0.36 }}
                  onSubmit={(e) => void handleUnlockSubmit(e)}
                  className="w-full space-y-2.5"
                >
                  <div className="relative flex items-center">
                    <input
                      type={showPass ? 'text' : 'password'}
                      autoFocus
                      value={passInput}
                      onChange={(e) => setPassInput(e.target.value)}
                      placeholder="Enter Passcode"
                      aria-label="Lock screen passcode"
                      className="w-full rounded-full bg-white/16 border border-white/30 px-4 py-2.5 pr-16 text-sm text-white placeholder:text-white/60 outline-none focus:ring-2 focus:ring-sky-400 backdrop-blur-md"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide passcode' : 'Show passcode'}
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-10 p-1.5 text-white/75 hover:text-white cursor-pointer"
                    >
                      <HugeiconsIcon icon={showPass ? ViewOffSlashIcon : ViewIcon} size={15} />
                    </button>
                    <button
                      type="submit"
                      disabled={checking}
                      aria-label="Unlock screen"
                      className="absolute right-1.5 w-7 h-7 rounded-full bg-white/25 hover:bg-white/35 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    >
                      <HugeiconsIcon icon={ArrowRight01Icon} size={16} strokeWidth={2.2} />
                    </button>
                  </div>

                  {errorMsg && (
                    <p role="alert" className="text-center text-xs text-rose-300 font-medium">
                      {errorMsg}
                    </p>
                  )}

                  <div className="flex items-center justify-center gap-3 text-[11px] text-white/70">
                    {lockSecurity.hint && (
                      <button
                        type="button"
                        onClick={() => setShowHint((v) => !v)}
                        className="hover:text-white underline-offset-2 hover:underline cursor-pointer"
                      >
                        {showHint ? `Hint: ${lockSecurity.hint}` : 'Show hint'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="hover:text-white underline-offset-2 hover:underline cursor-pointer"
                    >
                      Forgot passcode?
                    </button>
                  </div>
                </motion.form>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    soundFx.playSuccess();
                    onUnlock();
                  }}
                  className="rounded-full px-7 py-2.5 bg-white/22 hover:bg-white/32 text-white border border-white/30"
                >
                  <HugeiconsIcon icon={LockPasswordIcon} size={15} />
                  Click to Unlock
                </Button>
              )}

              {forgotOpen && (
                <div className="w-full rounded-2xl bg-slate-950/88 border border-white/20 p-3.5 text-center space-y-2.5 text-xs">
                  <p className="text-white/85 leading-relaxed">
                    Remove the local screen lock? Your notes, flashcards, files, and settings stay safe.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-white hover:bg-white/10"
                      onClick={() => setForgotOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        soundFx.playDockTap();
                        onResetForgottenPasscode();
                      }}
                    >
                      Clear Lock
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Power Controls */}
            <div className="relative z-10 flex items-center gap-6 text-xs text-white/80">
              <button
                type="button"
                onClick={onSleep}
                className="flex flex-col items-center gap-1.5 hover:text-white cursor-pointer group"
              >
                <span className="w-9 h-9 rounded-full bg-white/14 group-hover:bg-white/24 flex items-center justify-center transition">
                  <HugeiconsIcon icon={Moon01Icon} size={16} />
                </span>
                <span>Sleep</span>
              </button>
              <button
                type="button"
                onClick={onRequestRestart}
                className="flex flex-col items-center gap-1.5 hover:text-white cursor-pointer group"
              >
                <span className="w-9 h-9 rounded-full bg-white/14 group-hover:bg-white/24 flex items-center justify-center transition">
                  <HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={16} />
                </span>
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={onRequestShutdown}
                className="flex flex-col items-center gap-1.5 hover:text-white cursor-pointer group"
              >
                <span className="w-9 h-9 rounded-full bg-white/14 group-hover:bg-white/24 flex items-center justify-center transition">
                  <HugeiconsIcon icon={ShutDownIcon} size={16} />
                </span>
                <span>Shut Down</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Sleep Overlay */}
      <AnimatePresence>
        {powerState === 'sleeping' && (
          <motion.button
            key="scholar-sleep"
            type="button"
            aria-label="Wake Scholar OS from sleep"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onClick={onWake}
            className="fixed inset-0 z-[205] bg-slate-950/96 flex flex-col items-center justify-center gap-3 text-white/45 cursor-pointer select-none"
          >
            <HugeiconsIcon icon={Moon01Icon} size={28} strokeWidth={1.6} />
            <p className="text-5xl font-display font-semibold tabular-nums tracking-tight text-white/55">
              {timeStr}
            </p>
            <p className="text-xs tracking-wide text-white/40">Click or press any key to wake</p>
          </motion.button>
        )}
      </AnimatePresence>

      {/* 3. Shutting Down / Restarting / Booting / Off */}
      <AnimatePresence>
        {(powerState === 'shutting-down' ||
          powerState === 'restarting' ||
          powerState === 'booting' ||
          powerState === 'off') && (
          <motion.div
            key={`scholar-power-${powerState}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[210] bg-black flex flex-col items-center justify-center gap-6 text-white select-none"
          >
            {powerState === 'off' ? (
              <div className="flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={onPowerOn}
                  aria-label="Power on Scholar OS"
                  className="w-16 h-16 rounded-full bg-slate-900 border border-white/20 hover:border-sky-400 hover:bg-sky-600/20 text-white/85 hover:text-white flex items-center justify-center shadow-2xl transition-all duration-200 cursor-pointer"
                >
                  <HugeiconsIcon icon={PowerIcon} size={28} strokeWidth={2} />
                </button>
                <p className="text-xs text-white/55">Scholar OS is powered off · Click to turn on</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-5">
                <AppIconTile
                  icon={Mortarboard01Icon}
                  accent="from-sky-400 via-blue-500 to-indigo-600"
                  size="xl"
                />
                <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <motion.div
                    initial={{ x: '-100%' }}
                    animate={{ x: '0%' }}
                    transition={{
                      duration: powerState === 'booting' ? 1.15 : 0.95,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="h-full w-full rounded-full bg-white"
                  />
                </div>
                <p className="text-xs text-white/60">
                  {powerState === 'shutting-down'
                    ? 'Shutting down Scholar OS...'
                    : powerState === 'restarting'
                    ? 'Restarting Scholar OS...'
                    : 'Starting Scholar OS...'}
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. About Scholar OS Dialog */}
      <Dialog open={aboutOpen} onOpenChange={(open) => !open && onCloseAbout()}>
        <DialogContent className="max-w-sm">
          <DialogHeader className="items-center text-center space-y-3">
            <AppIconTile
              icon={Mortarboard01Icon}
              accent="from-sky-400 via-blue-500 to-indigo-600"
              size="xl"
            />
            <div>
              <DialogTitle className="text-lg text-center">Scholar OS</DialogTitle>
              <DialogDescription className="text-center mt-1">
                Version 3.0 · Made by Muhammad Aaliyan Adnan
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="rounded-xl border border-border bg-card/65 p-3.5 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Creator</span>
              <span className="font-medium">Muhammad Aaliyan Adnan</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Curricula</span>
              <span className="font-mono font-medium">All Boards · 191+ Indexed</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Notes & Flashcards</span>
              <span className="font-mono tabular-nums">{stats.notes} notes · {stats.flashcards} cards</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">AI Chat Threads</span>
              <span className="font-mono tabular-nums">{stats.chats}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Finder Files</span>
              <span className="font-mono tabular-nums">{stats.files}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Desktop Shortcuts</span>
              <span className="font-mono tabular-nums">{stats.shortcuts}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">On-Device CPU Cores</span>
              <span className="font-mono tabular-nums">
                {typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                  ? navigator.hardwareConcurrency
                  : '—'}
              </span>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={onCloseAbout}>
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 5. Restart / Shut Down / Log Out Confirmation Dialog */}
      <Dialog open={powerConfirm !== null} onOpenChange={(open) => !open && onClosePowerConfirm()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                <HugeiconsIcon
                  icon={
                    powerConfirm === 'shutdown'
                      ? ShutDownIcon
                      : powerConfirm === 'restart'
                      ? ArrowReloadHorizontalIcon
                      : AlertCircleIcon
                  }
                  size={20}
                />
              </div>
              <div>
                <DialogTitle>
                  {powerConfirm === 'shutdown'
                    ? 'Shut down Scholar OS?'
                    : powerConfirm === 'restart'
                    ? 'Restart Scholar OS?'
                    : 'Log out of Scholar OS?'}
                </DialogTitle>
                <DialogDescription className="mt-1">
                  All notes, chats, and study progress are saved locally automatically.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {(powerConfirm === 'shutdown' || powerConfirm === 'restart') && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reopenWindows}
                onChange={(e) => setReopenWindows(e.target.checked)}
                className="accent-sky-600"
              />
              Reopen windows when logging back in
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={onClosePowerConfirm}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={powerConfirm === 'shutdown' ? 'destructive' : 'default'}
              size="sm"
              onClick={() => {
                if (powerConfirm) onConfirmPower(powerConfirm, reopenWindows);
              }}
            >
              {powerConfirm === 'shutdown'
                ? 'Shut Down'
                : powerConfirm === 'restart'
                ? 'Restart'
                : 'Log Out'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
