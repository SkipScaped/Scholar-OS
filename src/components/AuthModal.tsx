import React, { useEffect, useId, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  GraduationCap,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { cn } from '@/src/lib/utils';
import {
  getAcademicProfileSummary,
  type AcademicProfile,
  type WorkspaceTogglePrefs,
} from '@/src/utils/academicProfile';
import {
  BLUEPRINT_LIMITS,
  validateEmail,
  validatePasswordForSignIn,
  validatePasswordForSignUp,
} from '@/src/utils/authHelpers';
import { soundFx } from '@/src/utils/soundFx';
import { AcademicProfileFields } from './AcademicProfileFields';

export type AuthModalTab = 'signup' | 'login';
type AuthModalMode = 'signup' | 'login' | 'reset';

export interface AuthActionResult {
  ok: boolean;
  verified?: boolean;
  message?: string;
  error?: string;
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: AuthModalTab;
  user: User | null;
  emailVerified: boolean;
  isOnline: boolean;
  isSigningIn: boolean;
  syncNotice: string | null;
  pendingSyncCount: number;
  displayName: string;
  onChangeDisplayName: (nextName: string) => void;
  profile: AcademicProfile;
  onChangeProfile: (updater: (prev: AcademicProfile) => AcademicProfile) => void;
  workspacePrefs: WorkspaceTogglePrefs;
  onChangeWorkspacePrefs: (updater: (prev: WorkspaceTogglePrefs) => WorkspaceTogglePrefs) => void;
  onGoogleSignIn: (prefs: WorkspaceTogglePrefs) => Promise<boolean>;
  onEmailSignUp: (email: string, password: string) => Promise<AuthActionResult>;
  onEmailSignIn: (email: string, password: string) => Promise<AuthActionResult>;
  onPasswordReset: (email: string) => Promise<AuthActionResult>;
  onResendVerification: () => Promise<AuthActionResult>;
  onRefreshVerification: () => Promise<AuthActionResult>;
  onContinueOffline: () => void;
  onSignOut: () => Promise<void>;
  hasDriveToken?: boolean;
  onSyncNow: () => Promise<void>;
  onRestoreFromDrive?: () => Promise<{ ok: boolean; message: string }>;
}

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

const RESEND_COOLDOWN_SECONDS = 30;

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  initialTab = 'signup',
  user,
  emailVerified,
  isOnline,
  isSigningIn,
  syncNotice,
  pendingSyncCount,
  displayName,
  onChangeDisplayName,
  profile,
  onChangeProfile,
  workspacePrefs,
  onChangeWorkspacePrefs,
  onGoogleSignIn,
  onEmailSignUp,
  onEmailSignIn,
  onPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onContinueOffline,
  onSignOut,
  hasDriveToken = false,
  onSyncNow,
  onRestoreFromDrive,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [expandProfileDetails, setExpandProfileDetails] = useState(initialTab === 'signup');
  const [syncingNow, setSyncingNow] = useState(false);
  const [restoringDrive, setRestoringDrive] = useState(false);

  const emailId = useId();
  const passwordId = useId();
  const confirmPasswordId = useId();

  useEffect(() => {
    if (open) {
      setMode(initialTab);
      setExpandProfileDetails(initialTab === 'signup');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setFormError(null);
      setFormSuccess(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const summary = getAcademicProfileSummary(profile);
  const activeTab: AuthModalTab = mode === 'signup' ? 'signup' : 'login';
  const busy = submitting || isSigningIn;

  const switchMode = (nextMode: AuthModalMode) => {
    soundFx.playDockTap();
    setMode(nextMode);
    setFormError(null);
    setFormSuccess(null);
    setPassword('');
    setConfirmPassword('');
    if (nextMode === 'signup') {
      setExpandProfileDetails(true);
    } else if (nextMode === 'login') {
      setExpandProfileDetails(false);
    }
  };

  const handleGoogleClick = async () => {
    setFormError(null);
    setFormSuccess(null);
    const ok = await onGoogleSignIn(workspacePrefs);
    if (ok) {
      onClose();
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setFormError(emailErr);
      return;
    }

    if (!isOnline) {
      setFormError('You are offline. Connect to the internet to use cloud accounts, or choose Continue Offline.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        const res = await onPasswordReset(email);
        if (res.ok) {
          setFormSuccess(
            res.message ||
              `If an account exists for ${email.trim()}, a password reset link has been sent. Check your inbox and spam folder.`,
          );
        } else {
          setFormError(res.error || 'Could not send password reset email.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      const pwErr = validatePasswordForSignUp(password, confirmPassword);
      if (pwErr) {
        setFormError(pwErr);
        return;
      }
      setSubmitting(true);
      try {
        const res = await onEmailSignUp(email, password);
        if (res.ok) {
          setPassword('');
          setConfirmPassword('');
          setResendCooldown(RESEND_COOLDOWN_SECONDS);
          setFormSuccess(
            res.message || 'Account created! Check your inbox and verify your email to unlock cloud sync.',
          );
        } else {
          setFormError(res.error || 'Could not create your account.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const pwErr = validatePasswordForSignIn(password);
    if (pwErr) {
      setFormError(pwErr);
      return;
    }
    setSubmitting(true);
    try {
      const res = await onEmailSignIn(email, password);
      if (res.ok) {
        setPassword('');
        if (res.verified) {
          onClose();
        } else {
          setFormSuccess(
            res.message || 'Signed in. Please verify your email address below before syncing to Firebase.',
          );
        }
      } else {
        setFormError(res.error || 'Could not sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendClick = async () => {
    setFormError(null);
    setFormSuccess(null);
    setResendingVerification(true);
    try {
      const res = await onResendVerification();
      if (res.ok) {
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setFormSuccess(res.message || 'Verification email sent. Check your inbox and spam folder.');
      } else {
        setFormError(res.error || 'Could not resend verification email.');
      }
    } finally {
      setResendingVerification(false);
    }
  };

  const handleRefreshClick = async () => {
    setFormError(null);
    setFormSuccess(null);
    setCheckingVerification(true);
    try {
      const res = await onRefreshVerification();
      if (res.ok && res.verified) {
        setFormSuccess(res.message || 'Email verified! Your workspace is now syncing with Firebase.');
      } else if (res.ok) {
        setFormError(
          res.message || 'Still waiting for verification. Click the link in your email first, then tap Refresh again.',
        );
      } else {
        setFormError(res.error || 'Could not check verification status.');
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleSyncClick = async () => {
    if (!hasDriveToken) {
      setFormError('Enable Google Drive below and click "Update Google Access" to back up to your Drive.');
      return;
    }
    setFormError(null);
    setSyncingNow(true);
    try {
      await onSyncNow();
    } finally {
      setSyncingNow(false);
    }
  };

  const handleRestoreClick = async () => {
    if (!onRestoreFromDrive) return;
    if (!hasDriveToken) {
      setFormError('Enable Google Drive below and click "Update Google Access" to restore from Drive.');
      return;
    }
    setFormError(null);
    setFormSuccess(null);
    setRestoringDrive(true);
    try {
      const res = await onRestoreFromDrive();
      if (res.ok) setFormSuccess(res.message);
      else setFormError(res.message);
    } finally {
      setRestoringDrive(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-border space-y-3.5 shrink-0 pr-12">
          <DialogHeader className="space-y-1 text-left">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-bold tracking-tight flex flex-wrap items-center gap-2">
                  <span>
                    {user
                      ? 'Account & Academic Profile'
                      : mode === 'signup'
                      ? 'Create your Scholar OS account'
                      : mode === 'reset'
                      ? 'Reset your password'
                      : 'Sign in to Scholar OS'}
                  </span>
                  {user && emailVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                      Verified
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs leading-snug">
                  {user
                    ? `${user.displayName || user.email || 'Signed in'} · ${summary.compactLabel}`
                    : mode === 'reset'
                    ? 'Enter your account email and we will send a password reset link.'
                    : 'Your study data stays on this device or your Google Drive. Accounts are for sign-in & app uploads only.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {!user && (
            <div
              role="tablist"
              aria-label="Account access mode"
              className="inline-flex items-center gap-1 rounded-xl bg-secondary p-1 text-xs"
            >
              {(
                [
                  ['signup', 'Sign Up'],
                  ['login', 'Log In'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => switchMode(id)}
                  className={cn(
                    'rounded-lg px-4 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    activeTab === id
                      ? 'bg-white dark:bg-slate-800 text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 min-h-0 space-y-5">
          {/* Inline status alerts */}
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed min-w-0 break-words">{formError}</p>
            </div>
          )}

          {formSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed min-w-0 break-words">{formSuccess}</p>
            </div>
          )}

          {/* Signed-in verification gate */}
          {user && !emailVerified && (
            <div
              data-testid="email-verification-banner"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <MailCheck className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <h3 className="text-xs font-semibold text-foreground">
                    Verify your email address
                  </h3>
                  <p className="text-[11px] leading-relaxed text-muted-foreground break-words">
                    We sent a verification link to{' '}
                    <span className="font-medium text-foreground">{user.email}</span>. Open your
                    inbox (or spam folder), click the link, then click refresh below. Your notes and
                    files continue saving locally on this device while you verify.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!isOnline || checkingVerification}
                  onClick={() => void handleRefreshClick()}
                  className="whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', checkingVerification && 'animate-spin')} />
                  {checkingVerification ? 'Checking...' : "I've Verified — Refresh"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isOnline || resendingVerification || resendCooldown > 0}
                  onClick={() => void handleResendClick()}
                  className="whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {resendingVerification
                    ? 'Sending...'
                    : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend Verification Email'}
                </Button>
              </div>
            </div>
          )}

          {/* Signed-in verified summary row */}
          {user && emailVerified && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate text-foreground font-medium">
                  {user.email || 'Verified account'}
                </span>
              </div>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium whitespace-nowrap">
                Email verified · {hasDriveToken ? 'Google Drive ready' : 'Local vault active'}
              </span>
            </div>
          )}

          {/* Signed-out Email / Password / Forgot Password Form */}
          {!user && (
            <div className="space-y-4">
              <form onSubmit={(e) => void handleEmailSubmit(e)} noValidate className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor={emailId} className="block text-xs font-medium text-foreground">
                    Email Address
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    maxLength={BLUEPRINT_LIMITS.emailMax}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={passwordId} className="block text-xs font-medium text-foreground">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id={passwordId}
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        maxLength={BLUEPRINT_LIMITS.passwordMax}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder={mode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                        className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 pl-3 pr-10 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {mode === 'signup' && (
                      <p className="text-[11px] text-muted-foreground">
                        At least 8 characters with a letter and a number or symbol.
                      </p>
                    )}
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor={confirmPasswordId}
                      className="block text-xs font-medium text-foreground"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id={confirmPasswordId}
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        maxLength={BLUEPRINT_LIMITS.passwordMax}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 pl-3 pr-10 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <button
                        type="button"
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full sm:w-auto sm:min-w-[170px] rounded-xl whitespace-nowrap cursor-pointer"
                  >
                    {submitting
                      ? mode === 'signup'
                        ? 'Creating account...'
                        : mode === 'reset'
                        ? 'Sending reset link...'
                        : 'Signing in...'
                      : mode === 'signup'
                      ? 'Create Account'
                      : mode === 'reset'
                      ? 'Send Reset Link'
                      : 'Log In'}
                  </Button>

                  {mode === 'reset' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => switchMode('login')}
                      className="whitespace-nowrap cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Log In
                    </Button>
                  )}

                  {mode === 'signup' && (
                    <span className="text-[11px] text-muted-foreground">
                      We will email a verification link to confirm your account.
                    </span>
                  )}
                </div>
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-border" />
                    <span className="px-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      or continue with
                    </span>
                    <div className="flex-1 border-t border-border" />
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={busy || !isOnline}
                      onClick={() => void handleGoogleClick()}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-900 border border-slate-300 px-4 py-2.5 text-xs font-semibold shadow-sm hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-55 whitespace-nowrap cursor-pointer"
                    >
                      <GoogleGlyph />
                      <span>
                        {isSigningIn
                          ? 'Connecting...'
                          : !isOnline
                          ? 'Offline — Google unavailable'
                          : mode === 'signup'
                          ? 'Sign up with Google'
                          : 'Sign in with Google'}
                      </span>
                    </button>
                    <p className="text-[11px] text-muted-foreground text-center">
                      Basic Google sign-in only requests your name and email. Drive, Docs &amp; Calendar remain off unless enabled below.
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Academic Profile & Optional Workspace Toggles */}
          {(user || mode !== 'reset') && (
            <div className={cn(!user && 'border-t border-border pt-4 space-y-3')}>
              {!user && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">
                      Academic Profile &amp; Workspace Options
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Optional — tailor your board, university, or Google Workspace permissions.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-expanded={expandProfileDetails}
                    onClick={() => setExpandProfileDetails((v) => !v)}
                    className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {expandProfileDetails ? 'Hide options' : 'Customize'}
                  </button>
                </div>
              )}

              {(user || expandProfileDetails) && (
                <AcademicProfileFields
                  profile={profile}
                  onChangeProfile={onChangeProfile}
                  displayName={mode === 'signup' || user ? displayName : undefined}
                  onChangeDisplayName={mode === 'signup' || user ? onChangeDisplayName : undefined}
                  workspacePrefs={workspacePrefs}
                  onChangeWorkspacePrefs={onChangeWorkspacePrefs}
                  showWorkspaceToggles
                  showDetails
                />
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-5 sm:px-6 py-3.5 bg-muted/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="text-[11px] text-muted-foreground min-w-0 space-y-0.5">
            <p className="flex items-center gap-1.5">
              {isOnline ? (
                <Cloud
                  className={cn(
                    'w-3.5 h-3.5 shrink-0',
                    user && emailVerified
                      ? 'text-emerald-500'
                      : user
                      ? 'text-amber-500'
                      : 'text-sky-500',
                  )}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
              <span className="truncate">
                Stored locally in IndexedDB
                {hasDriveToken
                  ? ' · Google Drive connected'
                  : ' · Optional Google Drive backup'}
                {pendingSyncCount > 0 ? ` · ${pendingSyncCount} local edits` : ''}
              </span>
            </p>
            <p className="text-[10px] text-muted-foreground/80">
              Made by Muhammad Aaliyan Adnan
            </p>
            {syncNotice && (
              <p className="text-foreground/85 truncate" role="status">
                {syncNotice}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {user ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!isOnline || syncingNow}
                  title={!hasDriveToken ? 'Enable Google Drive and click Update Google Access first' : undefined}
                  onClick={() => void handleSyncClick()}
                  className="whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', syncingNow && 'animate-spin')} />
                  {syncingNow ? 'Backing up...' : 'Back up to Drive'}
                </Button>
                {onRestoreFromDrive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!isOnline || restoringDrive}
                    title={!hasDriveToken ? 'Enable Google Drive and click Update Google Access first' : undefined}
                    onClick={() => void handleRestoreClick()}
                    className="whitespace-nowrap shrink-0"
                  >
                    {restoringDrive ? 'Restoring...' : 'Restore Drive'}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!isOnline || busy}
                  onClick={() => void handleGoogleClick()}
                  className="whitespace-nowrap shrink-0"
                >
                  Update Google Access
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await onSignOut();
                    onClose();
                  }}
                  className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </Button>
                <Button type="button" size="sm" onClick={onClose} className="whitespace-nowrap shrink-0">
                  Done
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  soundFx.playSuccess();
                  onContinueOffline();
                  onClose();
                }}
                className="whitespace-nowrap shrink-0"
              >
                Continue Offline
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
