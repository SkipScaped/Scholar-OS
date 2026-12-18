import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [swActive, setSwActive] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => setSwActive(regs.length > 0))
        .catch(() => setSwActive(false));
    }
  }, []);

  if (isInstalled) {
    return (
      <span className="hidden md:inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3 h-3" />
        Installed App
      </span>
    );
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300/60 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-sky-500" />
          <span className="hidden sm:inline">{isIOS ? 'Install iOS' : 'PWA App'}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl liquid-glass-surface p-5 text-slate-900 dark:text-slate-100 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Install Scholar OS (PWA)</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close PWA install guide"
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center justify-between">
              <span className="font-medium">Offline Service Worker</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                {swActive ? 'Ready' : 'Active after load'}
              </span>
            </div>
            {isIOS ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                1. Tap the <Share2 className="inline w-3.5 h-3.5" /> <strong>Share</strong> button in Safari.<br />
                2. Tap <strong>Add to Home Screen</strong> to launch offline in full screen.
              </p>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Open this app in its own browser tab (outside embedded preview frames), then click the{' '}
                <strong>Install App</strong> icon in your browser address bar or Chrome/Edge menu →{' '}
                <strong>Install Scholar OS</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-2 text-xs font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 right-4 z-[105] flex items-center gap-2 rounded-full bg-amber-500/95 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      Offline Mode · Local Notes & HF LLM Ready
    </div>
  );
};
