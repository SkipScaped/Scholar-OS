import React, { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { VerifiedLicense } from '@/src/utils/license';
import { AdminDashboard } from './AdminDashboard';
import { LandingMotionProvider } from './landing/LandingMotionContext';
import { BitmapSvgText, PixelIcon } from './landing/PixelGraphics';
import { TOKENS } from './landing/glyphs';

interface AdminUnlockPageProps {
  deviceId: string;
  onUnlocked: (license: VerifiedLicense, openAppId?: string) => void;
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
  const [unlockedSession, setUnlockedSession] = useState<{
    license: VerifiedLicense;
    receipt: string;
  } | null>(null);

  const pwId = useId();
  const confirmId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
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
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out', clearProps: 'transform,opacity' },
      );
      gsap.fromTo(
        card.querySelectorAll('[data-admin-stagger]'),
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.32,
          stagger: 0.05,
          delay: 0.08,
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
      { x: 0, duration: 0.35, ease: 'elastic.out(1, 0.3)', clearProps: 'transform' },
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
        setInfo('Admin password saved. Opening Owner Command Center...');
      }
      setUnlockedSession({ license, receipt: data.receipt });
    } catch {
      setError('Network error while contacting the admin unlock server.');
    } finally {
      setBusy(false);
    }
  };

  if (unlockedSession) {
    return (
      <AdminDashboard
        license={unlockedSession.license}
        adminReceipt={unlockedSession.receipt}
        deviceId={deviceId}
        onEnterOs={(openAppId) => onUnlocked(unlockedSession.license, openAppId)}
        onBack={() => {
          setUnlockedSession(null);
          onBack();
        }}
      />
    );
  }

  return (
    <div
      ref={scrollRef}
      data-testid="admin-unlock-page"
      className="scholar-landing-scope fixed inset-0 z-[220] flex flex-col bg-[var(--sodium)] text-[var(--ink)] overflow-y-auto"
    >
      <LandingMotionProvider scrollRef={scrollRef}>
        <header data-surface="sodium" className="border-b border-[var(--ink)] bg-[var(--sodium)] px-4 sm:px-6 h-16 flex items-center justify-between gap-3 shrink-0">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-6 h-6 bg-[var(--ink)] text-[var(--sodium)] shrink-0">
              <PixelIcon name="arrow-ur" size={12} />
            </span>
            <BitmapSvgText text="ADMIN OS" cellH={2.3} fill={TOKENS.ink} bold />
          </div>
          <button
            type="button"
            onClick={onBack}
            className="btn-swiss-outline btn-sm text-xs font-mono-tech font-semibold whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Scholar OS</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div
            ref={cardRef}
            className="w-full max-w-lg border-2 border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]"
          >
            {/* Top Band */}
            <div data-admin-stagger className="bg-[var(--ink)] text-[var(--paper)] p-5 sm:p-6 border-b border-[var(--ink)] flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="font-mono-tech text-[11px] font-semibold text-[var(--sodium)]">
                  OWNER &amp; DEVELOPER CONSOLE
                </p>
                <h1 className="t-h2 text-xl sm:text-2xl font-semibold leading-tight">
                  {isFirstRunClaim ? 'Set Up Owner Password' : 'Owner Admin Unlock'}
                </h1>
                <p className="text-xs text-white/75 leading-relaxed">
                  {isFirstRunClaim
                    ? 'No ADMIN_UNLOCK_PASSWORD secret is configured yet. Set a one-time password to access the Neo-Swiss Admin Command Center.'
                    : 'Server-verified owner access for growth redirects, private pitch deck, teacher admin, and backend diagnostics.'}
                </p>
              </div>
              <span className="w-10 h-10 bg-[var(--sodium)] text-[var(--ink)] border border-[var(--sodium)] flex items-center justify-center shrink-0">
                {isFirstRunClaim ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </span>
            </div>

            {/* Form Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 border-2 border-[var(--coral)] bg-[var(--coral)]/12 px-3 py-2.5 text-xs font-medium text-[var(--ink)]"
                >
                  <AlertCircle className="w-4 h-4 text-[var(--rust-text)] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div
                  role="status"
                  className="flex items-start gap-2 border-2 border-[var(--green)] bg-[var(--green)]/12 px-3 py-2.5 text-xs font-medium text-[var(--ink)]"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--green)] shrink-0 mt-0.5" />
                  <span>{info}</span>
                </div>
              )}

              <form data-admin-stagger onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor={pwId} className="block font-mono-tech text-[11px] font-semibold uppercase">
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
                      className="w-full min-h-[44px] border border-[var(--ink)] bg-[var(--paper)] pl-3 pr-11 py-2 font-mono-tech text-sm text-[var(--ink)] placeholder:text-[var(--ink)]/40 outline-none focus:ring-2 focus:ring-[var(--blue)]"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--ink)]/70 hover:text-[var(--ink)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isFirstRunClaim && (
                  <div className="space-y-1.5">
                    <label htmlFor={confirmId} className="block font-mono-tech text-[11px] font-semibold uppercase">
                      Confirm Admin Password
                    </label>
                    <input
                      id={confirmId}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter admin password"
                      className="w-full min-h-[44px] border border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono-tech text-sm text-[var(--ink)] placeholder:text-[var(--ink)]/40 outline-none focus:ring-2 focus:ring-[var(--blue)]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || status === null}
                  className="btn-swiss w-full justify-center text-sm font-semibold py-3"
                >
                  <span>
                    {busy
                      ? 'Verifying...'
                      : isFirstRunClaim
                      ? 'Save Password & Open Admin Panel'
                      : 'Open Owner Command Center'}
                  </span>
                  <PixelIcon name="arrow-right" size={13} />
                </button>
              </form>

              <div data-admin-stagger className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--ink)] font-mono-tech text-[11px] text-[var(--ink)]/70">
                <span>SCHOLAR OS · FREE COMMUNITY EDITION</span>
                <span className="truncate max-w-[180px]">
                  {deviceId ? `DEVICE ${deviceId.slice(0, 8)}…` : 'LOCAL DEVICE'}
                </span>
              </div>
            </div>
          </div>
        </main>
      </LandingMotionProvider>
    </div>
  );
};
