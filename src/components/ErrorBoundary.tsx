import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

function parseErrorMessage(error: unknown): { message: string; isPermissionError: boolean } {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unexpected error');
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string | null };
    if (parsed && typeof parsed.error === 'string' && typeof parsed.operationType === 'string') {
      const isPerm = /permission|insufficient/i.test(parsed.error);
      return {
        message: isPerm
          ? 'Your account does not have permission for this cloud sync action. Verify your email address or sign in again.'
          : parsed.error,
        isPermissionError: isPerm,
      };
    }
  } catch {
    // Plain runtime error
  }
  return {
    message: raw.slice(0, 260) || 'Something went wrong while rendering Scholar OS.',
    isPermissionError: /permission|insufficient/i.test(raw),
  };
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isPermissionError: false };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const { message, isPermissionError } = parseErrorMessage(error);
    return { hasError: true, message, isPermissionError };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Scholar OS ErrorBoundary caught:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="min-h-screen w-full flex items-center justify-center bg-slate-950 text-slate-100 p-6"
      >
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/90 p-6 space-y-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="text-base font-bold tracking-tight">
                {this.state.isPermissionError ? 'Account verification required' : 'Scholar OS hit an error'}
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed break-words">
                {this.state.message}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Your offline workspace stays stored safely in your browser. Reload to continue.
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-white text-slate-950 px-4 py-2.5 text-xs font-semibold hover:bg-slate-200 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reload Scholar OS
          </button>
        </div>
      </div>
    );
  }
}
