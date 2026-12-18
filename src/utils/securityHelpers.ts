/**
 * Client-side lock screen passcode hashing (Web Crypto PBKDF2-SHA256)
 * and safe URL validation helpers.
 * Note: Lock screen is a local UI privacy screen, never backend authentication.
 */

const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function validatePasscodeInput(
  passcode: string,
  confirm?: string,
): { valid: boolean; error?: string } {
  const trimmed = passcode.trim();
  if (trimmed.length < 4) {
    return { valid: false, error: 'Passcode must be at least 4 characters long.' };
  }
  if (trimmed.length > 64) {
    return { valid: false, error: 'Passcode must be 64 characters or fewer.' };
  }
  if (confirm !== undefined && trimmed !== confirm.trim()) {
    return { valid: false, error: 'Passcodes do not match.' };
  }
  return { valid: true };
}

export async function hashPasscode(
  passcode: string,
  existingSaltBase64?: string,
): Promise<{ hash: string; salt: string }> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Secure Web Crypto API is unavailable in this environment.');
  }
  const saltBytes = existingSaltBase64
    ? base64ToBytes(existingSaltBase64)
    : cryptoObj.getRandomValues(new Uint8Array(SALT_BYTES));

  const encoder = new TextEncoder();
  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    encoder.encode(passcode.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const derivedBits = await cryptoObj.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );

  return {
    hash: bytesToBase64(new Uint8Array(derivedBits)),
    salt: bytesToBase64(saltBytes),
  };
}

export async function verifyPasscode(
  passcode: string,
  storedHash: string,
  storedSalt: string,
): Promise<boolean> {
  if (!passcode.trim() || !storedHash || !storedSalt) return false;
  try {
    const derived = await hashPasscode(passcode, storedSalt);
    return constantTimeEqual(derived.hash, storedHash);
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeShortcutUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Explicitly reject dangerous schemes before normalization
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : !trimmed.includes(' ') && /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)
    ? `https://${trimmed}`
    : '';
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
