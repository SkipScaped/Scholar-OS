import React, { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { VerifiedLicense } from '@/src/utils/license';

interface AdminUnlockPageProps {
  deviceId: string;
  onUnlocked: (license: VerifiedLicense) => void;
  onBack: () => void;
}

interface AdminStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unconfigured';
}

export const AdminUnlockPage: React.FC<AdminUnlockPageProps> = ({
  deviceId,
  onUnlocked,
  onBack,
}) => {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const pwId = useId();
  const confirmId = useId();
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        card,
        { y: 20, opacity: 0, scale: 0.97 },
        { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity' },
      );
      gsap.fromTo(
        card.querySelectorAll('[data-admin-stagger]'),
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          stagger: 0.055,
          delay: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
      );
    }, cardRef);
    return () => {
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    if (!error || !cardRef.current) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    gsap.fromTo(
      cardRef.current,
      { x: -8 },
      { x: 0, duration: 0.38, ease: 'elastic.out(1, 0.3)', clearProps: 'transform' },
    );
  }, [error]);

  useEffect(() => {
    const existingMeta = document.querySelector('meta[name="robots"]');
    const prevContent = existingMeta?.getAttribute('content') ?? null;
    if (existingMeta) {
      existingMeta.setAttribute('content', 'noindex, nofollow');
    }
    const prevTitle = document.title;
    document.title = 'Admin Access · Scholar OS';

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/admin/status');
        if (!res.ok) throw new Error('Unable to check admin status.');
        const data = (await res.json()) as AdminStatus;
        if (!cancelled) setStatus(data);
      } catch {
        if (!cancelled) {
          setStatus({ configured: true, source: 'env' });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (existingMeta && prevContent !== null) {
        existingMeta.setAttribute('content', prevContent);
      }
      document.title = prevTitle;
    };
  }, []);

  const isFirstRunClaim = status?.configured === false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!password.trim()) {
      setError('Enter the admin password.');
      return;
    }

    if (isFirstRunClaim) {
      if (password.length < 8) {
        setError('Choose a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = isFirstRunClaim ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, deviceId }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        receipt?: string;
        tier?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.valid || !data.receipt || !data.expiresAt) {
        setError(data.error || 'Admin verification failed.');
        if (res.status === 409) {
          setStatus({ configured: true, source: 'claimed' });
        }
        return;
      }

      const { saveAdminLicenseReceipt } = await import('@/src/utils/license');
      const license = await saveAdminLicenseReceipt({
        receipt: data.receipt,
        deviceId,
        tier: data.tier || 'Owner Admin',
        expiresAt: data.expiresAt,
      });

      setPassword('');
      setConfirmPassword('');
      if (isFirstRunClaim) {
        setInfo('Admin password saved. Unlocking Scholar OS...');
      }
      onUnlocked(license);
    } catch {
      setError('Network error while contacting the admin unlock server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      data-testid="admin-unlock-page"
      className="fixed inset-0 z-[220] flex items-center justify-center bg-[#090B10] text-slate-100 p-6 overflow-y-auto"
    >
      <div
        ref={cardRef}
        className="w-full max-w-md rounded-2xl border border-white/12 bg-slate-900/90 p-6 sm:p-7 space-y-5 shadow-2xl"
      >
        <div data-admin-stagger className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white text-slate-950 flex items-center justify-center shrink-0">
            {isFirstRunClaim ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div className="space-y-1 min-w-0">
            <h1 className="text-base font-bold tracking-tight">
              {isFirstRunClaim ? 'Set Up Owner Admin Password' : 'Owner Admin Unlock'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isFirstRunClaim
                ? 'No ADMIN_UNLOCK_PASSWORD secret is configured yet. Claim this one-time password now, then add it to Settings → Secrets for permanent deploys.'
                : 'Enter your server-verified owner password to unlock Scholar OS on this device.'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200"
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        <form data-admin-stagger onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor={pwId} className="block text-xs font-medium text-slate-200">
              {isFirstRunClaim ? 'New Admin Password' : 'Admin Password'}
            </label>
            <div className="relative">
              <input
                id={pwId}
                type={showPassword ? 'text' : 'password'}
                autoComplete={isFirstRunClaim ? 'new-password' : 'current-password'}
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isFirstRunClaim ? 'At least 8 characters' : 'Enter admin password'}
                className="w-full min-h-[42px] rounded-xl border border-white/15 bg-slate-950 pl-3 pr-10 py-2 text-sm text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isFirstRunClaim && (
            <div className="space-y-1.5">
              <label htmlFor={confirmId} className="block text-xs font-medium text-slate-200">
                Confirm Admin Password
              </label>
              <input
                id={confirmId}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter admin password"
                className="w-full min-h-[42px] rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy || status === null}
            className="w-full min-h-[42px] rounded-xl bg-white text-slate-950 text-sm font-semibold hover:bg-slate-200 disabled:opacity-55 transition cursor-pointer"
          >
            {busy
              ? 'Verifying...'
              : isFirstRunClaim
              ? 'Save Password & Unlock OS'
              : 'Unlock Scholar OS'}
          </button>
        </form>

        <div data-admin-stagger className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Scholar OS
          </button>
          <span className="font-mono text-[10px] text-slate-500 truncate max-w-[160px]">
            {deviceId ? `Device ${deviceId.slice(0, 8)}…` : ''}
          </span>
        </div>
      </div>
    </main>
  );
};
