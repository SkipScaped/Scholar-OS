/**
 * Client-side 1-device licensing, persistent Device ID, and Patreon OAuth
 * callback helpers for Scholar OS.
 *
 * Security model:
 * - Zero frontend key validation and zero `document.referrer` checks.
 * - Fails closed when `VITE_LICENSE_API_URL` is missing or unreachable online.
 * - Never stores raw license keys or bearer tokens in `localStorage`.
 * - Stores only the random persistent `deviceId` (IndexedDB + localStorage) and
 *   the server-signed HMAC `receipt` (IndexedDB), which is re-verified with the
 *   backend whenever online.
 */

import { isSafeHttpUrl } from './securityHelpers';

export const LICENSE_IDB_NAME = 'scholar-os-license-db';
export const LICENSE_IDB_STORE = 'meta';
export const DEVICE_ID_LS_KEY = 'scholar_os_device_id';
const DEVICE_ID_IDB_KEY = 'device_id';
const RECEIPT_IDB_KEY = 'license_receipt_v1';
const OAUTH_STATE_SS_KEY = 'scholar_patreon_oauth_state';

export const DEVICE_ID_RE = /^[A-Za-z0-9_-]{16,128}$/;

export interface VerifiedLicense {
  method: 'key' | 'patreon' | 'admin';
  tier: string;
  keyHint: string;
  deviceId: string;
  expiresAt: string;
  verifiedOffline?: boolean;
}

export interface StoredLicenseReceipt extends VerifiedLicense {
  receipt: string;
  verifiedAt: string;
}

export interface LicenseVerifyResult {
  valid: boolean;
  license?: VerifiedLicense;
  code?: string;
  error?: string;
}

export function isValidDeviceId(id: unknown): id is string {
  return typeof id === 'string' && DEVICE_ID_RE.test(id.trim());
}

export function maskDeviceId(id: string): string {
  const clean = String(id || '').trim();
  if (clean.length <= 12) return clean || '—';
  return `${clean.slice(0, 8)}…${clean.slice(-4)}`;
}

export function validateLicenseKeyInput(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = String(raw || '').trim().toUpperCase();
  if (normalized.length < 6) {
    return { valid: false, normalized, error: 'Enter the full license key from Patreon or WhatsApp.' };
  }
  if (normalized.length > 128) {
    return { valid: false, normalized, error: 'License key is too long.' };
  }
  return { valid: true, normalized };
}

/**
 * Accepts either a full http(s) URL (validated by `isSafeHttpUrl`) or a safe
 * same-origin `/api/...` path (rejecting protocol-relative `//` and `..`).
 */
export function validateLicenseApiUrl(raw: string | undefined | null): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) {
    if (trimmed.includes('..') || trimmed.includes('//') || /\s/.test(trimmed)) {
      return null;
    }
    return trimmed;
  }
  if (isSafeHttpUrl(trimmed)) {
    return trimmed;
  }
  return null;
}

export const DEFAULT_LICENSE_API_URL = '/api/verify-license';

export function getConfiguredLicenseApiUrl(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const configured = validateLicenseApiUrl(env?.VITE_LICENSE_API_URL);
  return configured ?? DEFAULT_LICENSE_API_URL;
}

export const DEFAULT_PATREON_URL = 'https://www.patreon.com/cw/skipscapes/membership';
export const DEFAULT_WHATSAPP_NUMBER = '923705375016';
export const DEFAULT_WHATSAPP_LOCAL_DISPLAY = '0370 537 5016';
export const DEFAULT_WHATSAPP_INTL_DISPLAY = '+92 370 537 5016';

export function buildWhatsAppUrl(message: string): string {
  const text = String(message || '').trim().slice(0, 400);
  return `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function getConfiguredPatreonUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const raw = String(env?.VITE_PATREON_URL || '').trim();
  return isSafeHttpUrl(raw) ? raw : DEFAULT_PATREON_URL;
}

export function getConfiguredPatreonClientId(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const raw = String(env?.VITE_PATREON_CLIENT_ID || '').trim();
  return /^[A-Za-z0-9._-]{8,160}$/.test(raw) ? raw : null;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateRandomId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function generateRandomState(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodes receipt payload fields for offline expiry/device matching ONLY.
 * Cryptographic HMAC verification always happens on the backend endpoint.
 */
export function decodeReceiptPayloadForOfflineCheck(receipt: string): {
  deviceId: string;
  exp: number;
  method: 'key' | 'patreon' | 'admin';
  tier: string;
  keyHint: string;
} | null {
  if (typeof receipt !== 'string') return null;
  const parts = receipt.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const padded = parts[0].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((parts[0].length + 3) % 4);
    const json = atob(padded);
    const parsed = JSON.parse(json) as {
      v?: unknown;
      deviceId?: unknown;
      exp?: unknown;
      method?: unknown;
      tier?: unknown;
      keyHint?: unknown;
    };
    if (
      parsed.v !== 1 ||
      typeof parsed.deviceId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      (parsed.method !== 'key' && parsed.method !== 'patreon' && parsed.method !== 'admin') ||
      typeof parsed.tier !== 'string' ||
      typeof parsed.keyHint !== 'string'
    ) {
      return null;
    }
    return {
      deviceId: parsed.deviceId,
      exp: parsed.exp,
      method: parsed.method,
      tier: parsed.tier,
      keyHint: parsed.keyHint,
    };
  } catch {
    return null;
  }
}

function openLicenseDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LICENSE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LICENSE_IDB_STORE)) {
          db.createObjectStore(LICENSE_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openLicenseDb();
  if (!db) return null;
  try {
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(LICENSE_IDB_STORE, 'readonly');
      const req = tx.objectStore(LICENSE_IDB_STORE).get(key);
      tx.oncomplete = () => resolve((req.result as T | undefined) ?? null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openLicenseDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(LICENSE_IDB_STORE, 'readwrite');
      tx.objectStore(LICENSE_IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore storage errors
  } finally {
    db.close();
  }
}

async function idbDelete(key: string): Promise<void> {
  const db = await openLicenseDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(LICENSE_IDB_STORE, 'readwrite');
      tx.objectStore(LICENSE_IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    db.close();
  }
}

function readLsDeviceId(): string | null {
  try {
    const val = window.localStorage.getItem(DEVICE_ID_LS_KEY);
    return isValidDeviceId(val) ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeLsDeviceId(id: string): void {
  try {
    window.localStorage.setItem(DEVICE_ID_LS_KEY, id);
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads or generates a persistent random Device ID reconciled across both
 * IndexedDB and localStorage so it survives clearing one store alone.
 */
export async function getOrCreateDeviceId(): Promise<string> {
  const [fromIdb, fromLs] = await Promise.all([
    idbGet<string>(DEVICE_ID_IDB_KEY),
    Promise.resolve(readLsDeviceId()),
  ]);

  const validIdb = isValidDeviceId(fromIdb) ? fromIdb.trim() : null;
  const chosen = validIdb ?? fromLs ?? generateRandomId();

  if (validIdb !== chosen) {
    await idbSet(DEVICE_ID_IDB_KEY, chosen);
  }
  if (fromLs !== chosen) {
    writeLsDeviceId(chosen);
  }
  return chosen;
}

export async function loadStoredLicenseReceipt(): Promise<StoredLicenseReceipt | null> {
  const stored = await idbGet<StoredLicenseReceipt>(RECEIPT_IDB_KEY);
  if (!stored || typeof stored.receipt !== 'string' || typeof stored.deviceId !== 'string') {
    return null;
  }
  return stored;
}

export async function saveStoredLicenseReceipt(record: StoredLicenseReceipt): Promise<void> {
  await idbSet(RECEIPT_IDB_KEY, record);
}

export async function clearStoredLicenseReceipt(): Promise<void> {
  await idbDelete(RECEIPT_IDB_KEY);
}

export async function saveAdminLicenseReceipt(input: {
  receipt: string;
  deviceId: string;
  tier?: string;
  expiresAt: string;
}): Promise<VerifiedLicense> {
  const verified: VerifiedLicense = {
    method: 'admin',
    tier: input.tier || 'Owner Admin',
    keyHint: 'ADMIN',
    deviceId: input.deviceId,
    expiresAt: input.expiresAt,
    verifiedOffline: false,
  };
  await saveStoredLicenseReceipt({
    ...verified,
    receipt: input.receipt,
    verifiedAt: new Date().toISOString(),
  });
  return verified;
}

export function getCurrentRedirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function buildPatreonAuthorizeUrl(): { url: string | null; error?: string } {
  const apiUrl = getConfiguredLicenseApiUrl();
  if (!apiUrl) {
    return {
      url: null,
      error: 'License verification endpoint (VITE_LICENSE_API_URL) is not configured yet.',
    };
  }
  const clientId = getConfiguredPatreonClientId();
  if (!clientId) {
    return {
      url: null,
      error: 'Patreon OAuth (VITE_PATREON_CLIENT_ID) is not configured yet.',
    };
  }
  const state = generateRandomState();
  try {
    window.sessionStorage.setItem(OAUTH_STATE_SS_KEY, state);
  } catch {
    return {
      url: null,
      error: 'Session storage is unavailable in this browser context. Use a license key instead.',
    };
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: getCurrentRedirectUri(),
    scope: 'identity identity.memberships',
    state,
  });
  return { url: `https://www.patreon.com/oauth2/authorize?${params.toString()}` };
}

export interface PatreonCallbackPayload {
  code?: string;
  stateValid: boolean;
  error?: string;
  redirectUri: string;
}

export function consumePatreonOAuthCallback(): PatreonCallbackPayload | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const oauthError = params.get('error');
  const oauthErrorDesc = params.get('error_description');
  if (!code && !oauthError) return null;

  // Strip OAuth params from URL immediately
  params.delete('code');
  params.delete('state');
  params.delete('error');
  params.delete('error_description');
  const remaining = params.toString();
  const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  const redirectUri = getCurrentRedirectUri();

  let expectedState: string | null = null;
  try {
    expectedState = window.sessionStorage.getItem(OAUTH_STATE_SS_KEY);
    window.sessionStorage.removeItem(OAUTH_STATE_SS_KEY);
  } catch {
    expectedState = null;
  }

  if (oauthError) {
    return {
      stateValid: false,
      error: oauthErrorDesc || `Patreon sign-in failed (${oauthError}).`,
      redirectUri,
    };
  }

  if (!state || !expectedState || !constantTimeEqual(state, expectedState)) {
    return {
      stateValid: false,
      error: 'Patreon OAuth state check failed. Please start the Patreon sign-in again.',
      redirectUri,
    };
  }

  return {
    code: code || undefined,
    stateValid: true,
    redirectUri,
  };
}

interface ServerVerifyResponse {
  valid?: boolean;
  method?: 'key' | 'patreon' | 'admin';
  tier?: string;
  keyHint?: string;
  deviceId?: string;
  receipt?: string;
  expiresAt?: string;
  code?: string;
  error?: string;
}

async function postToLicenseEndpoint(
  payload: Record<string, unknown>,
  deviceId: string,
): Promise<{ status: number; data: ServerVerifyResponse } | { errorResult: LicenseVerifyResult }> {
  const apiUrl = getConfiguredLicenseApiUrl();
  if (!apiUrl) {
    return {
      errorResult: {
        valid: false,
        code: 'API_NOT_CONFIGURED',
        error:
          'License verification endpoint (VITE_LICENSE_API_URL) is not configured yet. Deploy /api/verify-license.ts and set VITE_LICENSE_API_URL to activate licenses.',
      },
    };
  }

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, deviceId }),
    });
    let data: ServerVerifyResponse = {};
    try {
      data = (await res.json()) as ServerVerifyResponse;
    } catch {
      data = {};
    }
    return { status: res.status, data };
  } catch {
    return {
      errorResult: {
        valid: false,
        code: 'NETWORK_ERROR',
        error:
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'You are offline. Connect to the internet once to verify your Patreon license on this device.'
            : 'Could not reach the license verification endpoint. Check VITE_LICENSE_API_URL and CORS settings.',
      },
    };
  }
}

async function finalizeServerResponse(
  status: number,
  data: ServerVerifyResponse,
  deviceId: string,
): Promise<LicenseVerifyResult> {
  if (status === 200 && data.valid === true && typeof data.receipt === 'string' && data.receipt.length > 0) {
    const verified: VerifiedLicense = {
      method: data.method === 'patreon' ? 'patreon' : data.method === 'admin' ? 'admin' : 'key',
      tier: data.tier || 'Scholar OS Member',
      keyHint: data.keyHint || '••••',
      deviceId,
      expiresAt: data.expiresAt || new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
      verifiedOffline: false,
    };
    await saveStoredLicenseReceipt({
      ...verified,
      receipt: data.receipt,
      verifiedAt: new Date().toISOString(),
    });
    return { valid: true, license: verified };
  }

  if (status === 401 || status === 403) {
    await clearStoredLicenseReceipt();
  }

  return {
    valid: false,
    code: data.code || (status === 403 ? 'DEVICE_MISMATCH' : status === 401 ? 'INVALID_LICENSE' : 'VERIFY_FAILED'),
    error:
      data.error ||
      (status === 403
        ? 'This license key is already locked to another device.'
        : status === 401
        ? 'Invalid or expired license.'
        : `License verification failed (HTTP ${status}).`),
  };
}

export async function verifyLicenseKey(
  licenseKey: string,
  deviceId: string,
): Promise<LicenseVerifyResult> {
  const checked = validateLicenseKeyInput(licenseKey);
  if (!checked.valid) {
    return { valid: false, code: 'INVALID_KEY_FORMAT', error: checked.error };
  }
  const resp = await postToLicenseEndpoint({ licenseKey: checked.normalized }, deviceId);
  if ('errorResult' in resp) return resp.errorResult;
  return finalizeServerResponse(resp.status, resp.data, deviceId);
}

export async function verifyPatreonOAuthCode(
  patreonCode: string,
  redirectUri: string,
  deviceId: string,
): Promise<LicenseVerifyResult> {
  if (!patreonCode.trim()) {
    return { valid: false, code: 'MISSING_CODE', error: 'Patreon authorization code is missing.' };
  }
  const resp = await postToLicenseEndpoint(
    { patreonCode: patreonCode.trim(), redirectUri },
    deviceId,
  );
  if ('errorResult' in resp) return resp.errorResult;
  return finalizeServerResponse(resp.status, resp.data, deviceId);
}

/**
 * Checks whether a previously verified server-signed receipt exists for this
 * device. When online, always re-verifies against the backend endpoint.
 */
export async function recheckStoredLicense(deviceId: string): Promise<LicenseVerifyResult> {
  const stored = await loadStoredLicenseReceipt();
  if (!stored) {
    return { valid: false, code: 'NO_LICENSE' };
  }

  const decoded = decodeReceiptPayloadForOfflineCheck(stored.receipt);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!decoded || decoded.deviceId !== deviceId || decoded.exp <= nowSec) {
    await clearStoredLicenseReceipt();
    return { valid: false, code: 'RECEIPT_INVALID' };
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    return {
      valid: true,
      license: {
        method: decoded.method,
        tier: decoded.tier,
        keyHint: decoded.keyHint,
        deviceId,
        expiresAt: new Date(decoded.exp * 1000).toISOString(),
        verifiedOffline: true,
      },
    };
  }

  if (decoded.method === 'admin') {
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: stored.receipt, deviceId }),
      });
      let data: ServerVerifyResponse = {};
      try {
        data = (await res.json()) as ServerVerifyResponse;
      } catch {
        data = {};
      }
      return finalizeServerResponse(res.status, data, deviceId);
    } catch {
      return { valid: false, code: 'NETWORK_ERROR', error: 'Could not verify admin session with the server.' };
    }
  }

  const apiUrl = getConfiguredLicenseApiUrl();
  if (!apiUrl) {
    // Fail closed when online without a verification endpoint
    return { valid: false, code: 'API_NOT_CONFIGURED' };
  }

  const resp = await postToLicenseEndpoint({ receipt: stored.receipt }, deviceId);
  if ('errorResult' in resp) {
    return resp.errorResult;
  }
  return finalizeServerResponse(resp.status, resp.data, deviceId);
}
