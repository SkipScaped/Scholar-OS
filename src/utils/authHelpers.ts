/**
 * Pure, testable authentication validation, Firebase Auth error formatting,
 * and Firestore payload sanitization helpers.
 *
 * Validation limits are synchronized verbatim with `firebase-blueprint.json`
 * and `firestore.rules`.
 */

import { SYNCABLE_STATE_KEYS, stripSensitiveForSync, type ScholarState } from './storage';

export const BLUEPRINT_LIMITS = {
  uidMin: 1,
  uidMax: 128,
  uidPattern: /^[a-zA-Z0-9_-]+$/,
  emailMin: 3,
  emailMax: 254,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  displayNameMax: 40,
  passwordMin: 8,
  passwordMax: 128,
  clientUpdatedAtMax: 64,
  schemaVersion: 1,
  maxFirestorePayloadBytes: 750_000,
  maxSingleStringChars: 100_000,
  maxDataUriChars: 256,
} as const;

export const WORKSPACE_PRIMARY_DOC_ID = 'primary';

export type AuthProviderKind = 'password' | 'google.com' | 'other';
export type UiAuthProviderKind = 'password' | 'google.com' | 'microsoft.com' | 'other';

export interface MinimalAuthUser {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  providerData?: ReadonlyArray<{ providerId?: string | null }> | null;
}

export function normalizeEmailInput(raw: string): string {
  return raw.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.emailMax);
}

export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (!email) {
    return 'Please enter your email address.';
  }
  if (email.length < BLUEPRINT_LIMITS.emailMin || email.length > BLUEPRINT_LIMITS.emailMax) {
    return `Email must be between ${BLUEPRINT_LIMITS.emailMin} and ${BLUEPRINT_LIMITS.emailMax} characters.`;
  }
  if (!BLUEPRINT_LIMITS.emailPattern.test(email)) {
    return 'Please enter a valid email address (for example, name@example.com).';
  }
  return null;
}

export function validatePasswordForSignUp(password: string, confirmPassword?: string): string | null {
  if (!password) {
    return 'Please enter a password.';
  }
  if (password.length < BLUEPRINT_LIMITS.passwordMin) {
    return `Password must be at least ${BLUEPRINT_LIMITS.passwordMin} characters long.`;
  }
  if (password.length > BLUEPRINT_LIMITS.passwordMax) {
    return `Password must be ${BLUEPRINT_LIMITS.passwordMax} characters or fewer.`;
  }
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password);
  if (!hasLetter || !hasNumberOrSymbol) {
    return 'Include at least one letter and one number or symbol.';
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

export function validatePasswordForSignIn(password: string): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  if (password.length > BLUEPRINT_LIMITS.passwordMax) {
    return 'Password is too long.';
  }
  return null;
}

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, BLUEPRINT_LIMITS.displayNameMax);
}

export function detectAuthProvider(user: MinimalAuthUser | null | undefined): AuthProviderKind {
  const providers = user?.providerData ?? [];
  if (providers.some((p) => p?.providerId === 'google.com')) return 'google.com';
  if (providers.some((p) => p?.providerId === 'password')) return 'password';
  return 'other';
}

export function detectUiAuthProvider(user: MinimalAuthUser | null | undefined): UiAuthProviderKind {
  const providers = user?.providerData ?? [];
  if (providers.some((p) => p?.providerId === 'google.com')) return 'google.com';
  if (providers.some((p) => p?.providerId === 'microsoft.com')) return 'microsoft.com';
  if (providers.some((p) => p?.providerId === 'password')) return 'password';
  return 'other';
}

export function isUserEmailVerified(user: MinimalAuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.emailVerified === true) return true;
  // Google sign-in via popup issues verified email accounts; fall back to false otherwise.
  const providers = user.providerData ?? [];
  return providers.some((p) => p?.providerId === 'google.com');
}

function extractErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : '';
}

export function formatFirebaseAuthError(error: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code = extractErrorCode(error);
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in or resetting your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Check your details or use Forgot Password.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and a number or symbol.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for help.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Console (Authentication → Sign-in method). Enable Email/Password, Google, or Microsoft there.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Firebase sign-in yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error — check your internet connection and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please log out and sign back in before retrying.';
    case 'auth/missing-email':
      return 'Please enter your email address first.';
    default:
      if (error instanceof Error && error.message) {
        const msg = error.message;
        if (msg.includes('auth/operation-not-allowed')) {
          return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password).';
        }
        return msg.replace(/^Firebase:\s*/i, '').slice(0, 220);
      }
      return fallback;
  }
}

const NESTED_ARRAY_KEY = '__fsNestedArray';
const SYNCABLE_KEY_SET = new Set<string>(SYNCABLE_STATE_KEYS);

function sanitizeValue(value: unknown, insideArray: boolean): unknown {
  if (value === null) return null;
  if (value === undefined) return undefined;

  const t = typeof value;
  if (t === 'boolean') return value;
  if (t === 'number') return Number.isFinite(value) ? value : 0;
  if (t === 'string') {
    const s = value as string;
    if (s.startsWith('data:') && s.length > BLUEPRINT_LIMITS.maxDataUriChars) {
      return '';
    }
    return s.length > BLUEPRINT_LIMITS.maxSingleStringChars
      ? s.slice(0, BLUEPRINT_LIMITS.maxSingleStringChars)
      : s;
  }
  if (t !== 'object') return undefined;

  if (Array.isArray(value)) {
    const cleaned: unknown[] = [];
    for (const item of value) {
      const next = sanitizeValue(item, true);
      if (next !== undefined) {
        cleaned.push(next);
      }
    }
    // Firestore forbids direct nested arrays ([[...]]). Wrap cleanly so restoreFromFirestore unwraps.
    return insideArray ? { [NESTED_ARRAY_KEY]: cleaned } : cleaned;
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!k) continue;
    if (k === 'dataUrl' || k === 'previewDataUrl') {
      if (typeof v === 'string' && v.length > BLUEPRINT_LIMITS.maxDataUriChars) {
        continue;
      }
    }
    const next = sanitizeValue(v, false);
    if (next !== undefined) {
      out[k] = next;
    }
  }
  return out;
}

export function restoreFromFirestore<T = unknown>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => restoreFromFirestore(item)) as unknown as T;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 1 && keys[0] === NESTED_ARRAY_KEY && Array.isArray(obj[NESTED_ARRAY_KEY])) {
    return (obj[NESTED_ARRAY_KEY] as unknown[]).map((item) => restoreFromFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k] = restoreFromFirestore(obj[k]);
  }
  return out as T;
}

export function utf8ByteLength(value: unknown): number {
  const json = JSON.stringify(value) ?? '';
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return json.length * 2;
}

export interface SanitizedWorkspaceResult {
  payload: Record<string, unknown>;
  byteLength: number;
  truncated: boolean;
}

/**
 * Produces a native Firestore map matching `SYNCABLE_STATE_KEYS` with:
 * - No `undefined`, functions, `NaN`, or `Infinity`
 * - No nested arrays (wrapped and unwrapped via `restoreFromFirestore`)
 * - No `lockSecurity` password hashes/salts or oversized `data:` URIs
 * - Total UTF-8 payload strictly under `maxBytes` (default 750 KB, safely below 1 MiB)
 */
export function sanitizeWorkspaceForFirestore(
  state: ScholarState,
  maxBytes: number = BLUEPRINT_LIMITS.maxFirestorePayloadBytes,
): SanitizedWorkspaceResult {
  const stripped = stripSensitiveForSync(state) as unknown as Record<string, unknown>;
  const payload: Record<string, unknown> = {};

  for (const key of SYNCABLE_STATE_KEYS) {
    if (!SYNCABLE_KEY_SET.has(key)) continue;
    const rawVal = stripped[key];
    if (rawVal === undefined) continue;
    const cleaned = sanitizeValue(rawVal, false);
    if (cleaned !== undefined) {
      payload[key] = cleaned;
    }
  }

  let byteLength = utf8ByteLength(payload);
  let truncated = false;

  // Progressively trim heaviest non-critical arrays if snapshot exceeds Firestore safe budget.
  const trimOrder: Array<keyof ScholarState> = [
    'motionProjects',
    'chatSessions',
    'vfsFiles',
    'codeFiles',
    'appStoreApps',
    'notes',
    'flashcards',
  ];

  for (const key of trimOrder) {
    if (byteLength <= maxBytes) break;
    const current = payload[key];
    if (!Array.isArray(current) || current.length === 0) continue;
    truncated = true;
    while (current.length > 0 && byteLength > maxBytes) {
      current.pop();
      byteLength = utf8ByteLength(payload);
    }
  }

  // Last-resort safeguard: drop largest remaining non-core keys while preserving profile & settings.
  const dropOrder: Array<keyof ScholarState> = [
    'lab2dScene',
    'appStoreData',
    'workbook',
    'syllabus',
    'customAgents',
    'mistakes',
    'schedule',
    'tasks',
    'exams',
    'testScores',
    'healthLogs',
    'desktopShortcuts',
    'vfsFolders',
  ];
  for (const key of dropOrder) {
    if (byteLength <= maxBytes) break;
    if (key in payload) {
      delete payload[key];
      truncated = true;
      byteLength = utf8ByteLength(payload);
    }
  }

  return { payload, byteLength, truncated };
}
