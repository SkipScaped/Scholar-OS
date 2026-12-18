/**
 * Minimal serverless 1-device license & Patreon OAuth verification endpoint
 * for Scholar OS. Uses only standard Web Fetch & Web Crypto APIs so it deploys
 * cleanly to Cloudflare Workers, Supabase Edge Functions, or Deno Deploy.
 *
 * ---------------------------------------------------------------------------
 * Required secrets / env vars (set on your Worker or Edge Function, NEVER in Vite):
 *   LICENSE_SIGNING_SECRET   Random 32+ char secret for HMAC-SHA256 receipts
 *   LICENSE_ALLOWED_ORIGIN   Exact frontend origin (comma-separated for multiple)
 *   LICENSE_KEYS             Comma-separated valid Patreon license keys (trimmed,
 *                            matched case-insensitively) — OR use LICENSE_KEY_HASHES
 *   LICENSE_KEY_HASHES       Comma-separated lowercase SHA-256 hex digests of
 *                            uppercased, trimmed license keys
 *
 * Persistent binding store (configure ONE):
 *   Option A — Cloudflare Workers KV:
 *     Bind a KV namespace named `LICENSE_KV`.
 *     (Note: KV is eventually consistent; for strict atomic concurrency across
 *     simultaneous first-device activations, use Option B or a Durable Object.)
 *
 *   Option B — Supabase Postgres (recommended for strict atomic first-device lock):
 *     SUPABASE_URL=https://<project-ref>.supabase.co
 *     SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
 *     SQL:
 *       create table if not exists public.license_bindings (
 *         binding_key text primary key,
 *         device_id text not null,
 *         method text not null check (method in ('key', 'patreon')),
 *         key_hint text not null default '',
 *         bound_at timestamptz not null default now()
 *       );
 *       alter table public.license_bindings enable row level security;
 *       -- No anon policies needed; service role accesses this table server-side.
 *
 * Optional Patreon OAuth callback verification:
 *   PATREON_CLIENT_ID        Patreon OAuth v2 client ID
 *   PATREON_CLIENT_SECRET    Patreon OAuth v2 client secret
 *   PATREON_REDIRECT_URI     Exact registered redirect URI
 *   PATREON_CAMPAIGN_ID      Optional Patreon campaign ID to require membership in
 *
 * Supabase Edge Function entrypoint wrapper (supabase/functions/verify-license/index.ts):
 *   import { handleVerifyLicenseRequest } from './verify-license.ts';
 *   Deno.serve((req) => handleVerifyLicenseRequest(req, Deno.env.toObject()));
 * ---------------------------------------------------------------------------
 */

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export interface VerifyLicenseEnv {
  LICENSE_SIGNING_SECRET?: string;
  LICENSE_ALLOWED_ORIGIN?: string;
  LICENSE_KEYS?: string;
  LICENSE_KEY_HASHES?: string;
  LICENSE_TTL_SECONDS?: string;
  LICENSE_KV?: KVNamespaceLike;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  PATREON_CLIENT_ID?: string;
  PATREON_CLIENT_SECRET?: string;
  PATREON_REDIRECT_URI?: string;
  PATREON_CAMPAIGN_ID?: string;
}

export interface LicenseBinding {
  bindingKey: string;
  deviceId: string;
  method: 'key' | 'patreon';
  keyHint: string;
  boundAt: string;
}

export interface LicenseBindingStore {
  get(bindingKey: string): Promise<LicenseBinding | null>;
  createIfAbsent(
    bindingKey: string,
    binding: LicenseBinding,
  ): Promise<{ created: boolean; existing: LicenseBinding | null }>;
}

interface ReceiptPayload {
  v: 1;
  sub: string;
  deviceId: string;
  method: 'key' | 'patreon';
  tier: string;
  keyHint: string;
  iat: number;
  exp: number;
}

const DEVICE_ID_RE = /^[A-Za-z0-9_-]{16,128}$/;
const MAX_BODY_BYTES = 8192;
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return new Uint8Array(digest);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function signReceipt(payload: ReceiptPayload, secret: string): Promise<string> {
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64)));
  return `${payloadB64}.${toBase64Url(sig)}`;
}

async function verifyReceipt(token: string, secret: string): Promise<ReceiptPayload | null> {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const sigBytes = fromBase64Url(parts[1]);
  const payloadBytes = fromBase64Url(parts[0]);
  if (!sigBytes || !payloadBytes) return null;

  const key = await importHmacKey(secret);
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, textEncoder.encode(parts[0])),
  );
  if (!timingSafeEqualBytes(sigBytes, expectedSig)) return null;

  try {
    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as Partial<ReceiptPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.deviceId !== 'string' ||
      (parsed.method !== 'key' && parsed.method !== 'patreon') ||
      typeof parsed.tier !== 'string' ||
      typeof parsed.keyHint !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed as ReceiptPayload;
  } catch {
    return null;
  }
}

function buildCorsHeaders(request: Request, env: VerifyLicenseEnv): {
  allowed: boolean;
  headers: Record<string, string>;
} {
  const origin = request.headers.get('Origin');
  const rawAllowed = String(env.LICENSE_ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
  };

  if (!origin) {
    return { allowed: true, headers: base };
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  if (rawAllowed.length === 0) {
    // Same-origin browsers omit or match own host; never emit wildcard `*`
    try {
      const reqUrl = new URL(request.url);
      if (reqUrl.origin === normalizedOrigin) {
        return { allowed: true, headers: { ...base, 'Access-Control-Allow-Origin': normalizedOrigin, Vary: 'Origin' } };
      }
    } catch {
      // fall through
    }
    return { allowed: false, headers: base };
  }

  if (rawAllowed.includes(normalizedOrigin)) {
    return {
      allowed: true,
      headers: { ...base, 'Access-Control-Allow-Origin': normalizedOrigin, Vary: 'Origin' },
    };
  }

  return { allowed: false, headers: { ...base, Vary: 'Origin' } };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

function createKvStore(kv: KVNamespaceLike): LicenseBindingStore {
  return {
    async get(bindingKey) {
      const raw = await kv.get(`license:${bindingKey}`);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as LicenseBinding;
      } catch {
        return null;
      }
    },
    async createIfAbsent(bindingKey, binding) {
      const existing = await this.get(bindingKey);
      if (existing) return { created: false, existing };
      await kv.put(`license:${bindingKey}`, JSON.stringify(binding));
      return { created: true, existing: null };
    },
  };
}

function createSupabaseStore(supabaseUrl: string, serviceRoleKey: string): LicenseBindingStore {
  const base = supabaseUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(base);
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
    throw new Error('SUPABASE_URL must use HTTPS.');
  }

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  interface SupabaseRow {
    binding_key: string;
    device_id: string;
    method: 'key' | 'patreon';
    key_hint: string;
    bound_at: string;
  }

  const toBinding = (row: SupabaseRow): LicenseBinding => ({
    bindingKey: row.binding_key,
    deviceId: row.device_id,
    method: row.method,
    keyHint: row.key_hint || '',
    boundAt: row.bound_at,
  });

  return {
    async get(bindingKey) {
      const url = `${base}/rest/v1/license_bindings?binding_key=eq.${encodeURIComponent(bindingKey)}&select=binding_key,device_id,method,key_hint,bound_at&limit=1`;
      const res = await fetch(url, { headers });
      if (!res.ok) {
        throw new Error(`Supabase license lookup failed (${res.status}).`);
      }
      const rows = (await res.json()) as SupabaseRow[];
      return rows[0] ? toBinding(rows[0]) : null;
    },
    async createIfAbsent(bindingKey, binding) {
      const url = `${base}/rest/v1/license_bindings`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'return=representation,resolution=ignore-duplicates',
        },
        body: JSON.stringify({
          binding_key: bindingKey,
          device_id: binding.deviceId,
          method: binding.method,
          key_hint: binding.keyHint,
          bound_at: binding.boundAt,
        }),
      });
      if (res.status === 409) {
        const existing = await this.get(bindingKey);
        return { created: false, existing };
      }
      if (!res.ok) {
        throw new Error(`Supabase license bind failed (${res.status}).`);
      }
      const rows = (await res.json()) as SupabaseRow[];
      if (rows[0] && rows[0].device_id === binding.deviceId) {
        return { created: true, existing: null };
      }
      const existing = await this.get(bindingKey);
      return { created: false, existing };
    },
  };
}

function resolveStore(env: VerifyLicenseEnv): LicenseBindingStore | null {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  if (env.LICENSE_KV) {
    return createKvStore(env.LICENSE_KV);
  }
  return null;
}

async function isAuthorizedLicenseKey(
  keyHash: Uint8Array,
  env: VerifyLicenseEnv,
): Promise<{ configured: boolean; matched: boolean }> {
  const plainKeys = String(env.LICENSE_KEYS || '')
    .split(',')
    .map((k) => k.trim().toUpperCase())
    .filter((k) => k.length >= 6);
  const hashKeys = String(env.LICENSE_KEY_HASHES || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^[0-9a-f]{64}$/.test(h));

  if (plainKeys.length === 0 && hashKeys.length === 0) {
    return { configured: false, matched: false };
  }

  let matched = false;
  for (const candidate of plainKeys) {
    const candidateHash = await sha256Bytes(candidate);
    if (timingSafeEqualBytes(keyHash, candidateHash)) {
      matched = true;
    }
  }
  for (const hex of hashKeys) {
    const candidateHash = hexToBytes(hex);
    if (candidateHash && timingSafeEqualBytes(keyHash, candidateHash)) {
      matched = true;
    }
  }
  return { configured: true, matched };
}

async function verifyPatreonAuthorization(
  code: string,
  redirectUri: string,
  env: VerifyLicenseEnv,
  fetchFn: typeof fetch,
): Promise<
  | { ok: true; patreonUserId: string; tier: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const clientId = String(env.PATREON_CLIENT_ID || '').trim();
  const clientSecret = String(env.PATREON_CLIENT_SECRET || '').trim();
  const allowedRedirect = String(env.PATREON_REDIRECT_URI || '').trim();
  if (!clientId || !clientSecret || !allowedRedirect) {
    return {
      ok: false,
      status: 503,
      code: 'PATREON_NOT_CONFIGURED',
      error: 'Patreon OAuth is not configured on the license server.',
    };
  }
  if (redirectUri.trim() !== allowedRedirect) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_REDIRECT_URI',
      error: 'Redirect URI does not match the configured Patreon callback.',
    };
  }

  const form = new URLSearchParams({
    code: code.trim(),
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: allowedRedirect,
  });
  const tokenRes = await fetchFn('https://www.patreon.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!tokenRes.ok) {
    return {
      ok: false,
      status: 401,
      code: 'PATREON_TOKEN_FAILED',
      error: 'Could not verify Patreon authorization code. Please sign in with Patreon again.',
    };
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return {
      ok: false,
      status: 401,
      code: 'PATREON_TOKEN_MISSING',
      error: 'Patreon did not return an access token.',
    };
  }

  const identityUrl =
    'https://www.patreon.com/api/oauth2/v2/identity?include=memberships.campaign&fields%5Bmember%5D=patron_status,currently_entitled_amount_cents';
  const idRes = await fetchFn(identityUrl, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!idRes.ok) {
    return {
      ok: false,
      status: 401,
      code: 'PATREON_IDENTITY_FAILED',
      error: 'Could not read Patreon membership status.',
    };
  }

  const idData = (await idRes.json()) as {
    data?: { id?: string };
    included?: Array<{
      type?: string;
      attributes?: { patron_status?: string; currently_entitled_amount_cents?: number };
      relationships?: { campaign?: { data?: { id?: string } } };
    }>;
  };
  const patreonUserId = idData.data?.id;
  if (!patreonUserId) {
    return {
      ok: false,
      status: 401,
      code: 'PATREON_IDENTITY_FAILED',
      error: 'Patreon account ID missing.',
    };
  }

  const requiredCampaign = String(env.PATREON_CAMPAIGN_ID || '').trim();
  const activeMember = (idData.included || []).find((item) => {
    if (item.type !== 'member') return false;
    if (item.attributes?.patron_status !== 'active_patron') return false;
    if (requiredCampaign && item.relationships?.campaign?.data?.id !== requiredCampaign) {
      return false;
    }
    return true;
  });

  if (!activeMember) {
    return {
      ok: false,
      status: 403,
      code: 'PATREON_INACTIVE',
      error: 'No active Patreon membership found for this account.',
    };
  }

  return { ok: true, patreonUserId, tier: 'Patreon Member' };
}

async function issueBoundResponse(
  store: LicenseBindingStore,
  bindingKey: string,
  deviceId: string,
  method: 'key' | 'patreon',
  keyHint: string,
  tier: string,
  secret: string,
  ttlSeconds: number,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const existing = await store.get(bindingKey);
  if (existing && existing.deviceId !== deviceId) {
    return jsonResponse(
      403,
      {
        valid: false,
        code: 'DEVICE_MISMATCH',
        error: 'This license key is already locked to another device.',
      },
      corsHeaders,
    );
  }

  if (!existing) {
    const attempt = await store.createIfAbsent(bindingKey, {
      bindingKey,
      deviceId,
      method,
      keyHint,
      boundAt: new Date().toISOString(),
    });
    if (!attempt.created && attempt.existing && attempt.existing.deviceId !== deviceId) {
      return jsonResponse(
        403,
        {
          valid: false,
          code: 'DEVICE_MISMATCH',
          error: 'This license key is already locked to another device.',
        },
        corsHeaders,
      );
    }
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + ttlSeconds;
  const receipt = await signReceipt(
    {
      v: 1,
      sub: bindingKey,
      deviceId,
      method,
      tier,
      keyHint,
      iat: nowSec,
      exp,
    },
    secret,
  );

  return jsonResponse(
    200,
    {
      valid: true,
      method,
      tier,
      keyHint,
      deviceId,
      receipt,
      expiresAt: new Date(exp * 1000).toISOString(),
    },
    corsHeaders,
  );
}

export async function handleVerifyLicenseRequest(
  request: Request,
  env: VerifyLicenseEnv,
  injectedStore?: LicenseBindingStore,
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  const cors = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    if (!cors.allowed) {
      return jsonResponse(403, { valid: false, code: 'ORIGIN_NOT_ALLOWED', error: 'Origin not allowed.' }, cors.headers);
    }
    return new Response(null, { status: 204, headers: cors.headers });
  }

  if (!cors.allowed) {
    return jsonResponse(403, { valid: false, code: 'ORIGIN_NOT_ALLOWED', error: 'Origin not allowed.' }, cors.headers);
  }

  if (request.method !== 'POST') {
    return jsonResponse(405, { valid: false, code: 'METHOD_NOT_ALLOWED', error: 'Use POST.' }, cors.headers);
  }

  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse(413, { valid: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request body too large.' }, cors.headers);
  }

  const signingSecret = String(env.LICENSE_SIGNING_SECRET || '').trim();
  if (signingSecret.length < 16) {
    return jsonResponse(
      503,
      { valid: false, code: 'SERVER_MISCONFIGURED', error: 'LICENSE_SIGNING_SECRET is not configured.' },
      cors.headers,
    );
  }

  let store: LicenseBindingStore | null = injectedStore ?? null;
  if (!store) {
    try {
      store = resolveStore(env);
    } catch (err) {
      return jsonResponse(
        503,
        {
          valid: false,
          code: 'STORE_MISCONFIGURED',
          error: err instanceof Error ? err.message : 'License store misconfigured.',
        },
        cors.headers,
      );
    }
  }
  if (!store) {
    return jsonResponse(
      503,
      { valid: false, code: 'STORE_NOT_CONFIGURED', error: 'No license binding store (KV or Supabase) is configured.' },
      cors.headers,
    );
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse(400, { valid: false, code: 'INVALID_BODY', error: 'Unable to read request body.' }, cors.headers);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse(413, { valid: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request body too large.' }, cors.headers);
  }

  let body: {
    deviceId?: unknown;
    licenseKey?: unknown;
    patreonCode?: unknown;
    redirectUri?: unknown;
    receipt?: unknown;
  };
  try {
    body = JSON.parse(rawText) as typeof body;
  } catch {
    return jsonResponse(400, { valid: false, code: 'INVALID_JSON', error: 'Request body must be valid JSON.' }, cors.headers);
  }

  const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
  if (!DEVICE_ID_RE.test(deviceId)) {
    return jsonResponse(
      400,
      { valid: false, code: 'INVALID_DEVICE_ID', error: 'A valid persistent deviceId is required.' },
      cors.headers,
    );
  }

  const parsedTtl = Number(env.LICENSE_TTL_SECONDS || DEFAULT_TTL_SECONDS);
  const ttlSeconds =
    Number.isFinite(parsedTtl) && parsedTtl >= 300 && parsedTtl <= 60 * 60 * 24 * 365
      ? Math.floor(parsedTtl)
      : DEFAULT_TTL_SECONDS;

  try {
    // Mode C: Re-verify an existing server-signed receipt
    if (typeof body.receipt === 'string' && body.receipt.trim().length > 0) {
      const verified = await verifyReceipt(body.receipt.trim(), signingSecret);
      if (!verified) {
        return jsonResponse(
          401,
          { valid: false, code: 'INVALID_RECEIPT', error: 'Saved license receipt is invalid. Please re-enter your key.' },
          cors.headers,
        );
      }
      const nowSec = Math.floor(Date.now() / 1000);
      if (verified.exp <= nowSec) {
        return jsonResponse(
          401,
          { valid: false, code: 'RECEIPT_EXPIRED', error: 'Saved license receipt expired. Please re-verify your key.' },
          cors.headers,
        );
      }
      if (verified.deviceId !== deviceId) {
        return jsonResponse(
          403,
          { valid: false, code: 'DEVICE_MISMATCH', error: 'This license is locked to a different device.' },
          cors.headers,
        );
      }
      const existing = await store.get(verified.sub);
      if (!existing) {
        return jsonResponse(
          401,
          { valid: false, code: 'LICENSE_REVOKED', error: 'License binding no longer exists. Please re-verify.' },
          cors.headers,
        );
      }
      if (existing.deviceId !== deviceId) {
        return jsonResponse(
          403,
          { valid: false, code: 'DEVICE_MISMATCH', error: 'This license key is already locked to another device.' },
          cors.headers,
        );
      }
      return issueBoundResponse(
        store,
        verified.sub,
        deviceId,
        verified.method,
        verified.keyHint,
        verified.tier,
        signingSecret,
        ttlSeconds,
        cors.headers,
      );
    }

    // Mode B: Patreon OAuth authorization code callback
    if (typeof body.patreonCode === 'string' && body.patreonCode.trim().length > 0) {
      const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';
      const patreon = await verifyPatreonAuthorization(body.patreonCode, redirectUri, env, fetchFn);
      if (!patreon.ok) {
        return jsonResponse(
          patreon.status,
          { valid: false, code: patreon.code, error: patreon.error },
          cors.headers,
        );
      }
      return issueBoundResponse(
        store,
        `patreon:${patreon.patreonUserId}`,
        deviceId,
        'patreon',
        'Patreon OAuth',
        patreon.tier,
        signingSecret,
        ttlSeconds,
        cors.headers,
      );
    }

    // Mode A: Paid Patreon license key
    if (typeof body.licenseKey === 'string' && body.licenseKey.trim().length > 0) {
      const normalizedKey = body.licenseKey.trim().toUpperCase();
      if (normalizedKey.length < 6 || normalizedKey.length > 128) {
        return jsonResponse(
          400,
          { valid: false, code: 'INVALID_KEY_FORMAT', error: 'License key must be between 6 and 128 characters.' },
          cors.headers,
        );
      }
      const keyHash = await sha256Bytes(normalizedKey);
      const check = await isAuthorizedLicenseKey(keyHash, env);
      if (!check.configured) {
        return jsonResponse(
          503,
          { valid: false, code: 'KEYS_NOT_CONFIGURED', error: 'No license keys are configured on the server.' },
          cors.headers,
        );
      }
      if (!check.matched) {
        return jsonResponse(
          401,
          { valid: false, code: 'INVALID_KEY', error: 'Invalid license key. Check your Patreon post or WhatsApp message and try again.' },
          cors.headers,
        );
      }
      const keyHashHex = bytesToHex(keyHash);
      const keyHint = normalizedKey.length >= 4 ? `••••-${normalizedKey.slice(-4)}` : '••••';
      return issueBoundResponse(
        store,
        `key:${keyHashHex}`,
        deviceId,
        'key',
        keyHint,
        'Scholar OS Member',
        signingSecret,
        ttlSeconds,
        cors.headers,
      );
    }

    return jsonResponse(
      400,
      { valid: false, code: 'MISSING_CREDENTIAL', error: 'Provide a licenseKey, patreonCode, or receipt.' },
      cors.headers,
    );
  } catch (err) {
    return jsonResponse(
      500,
      {
        valid: false,
        code: 'INTERNAL_ERROR',
        error: err instanceof Error ? err.message : 'License verification failed.',
      },
      cors.headers,
    );
  }
}

// Cloudflare Workers default export
export default {
  async fetch(request: Request, env: VerifyLicenseEnv): Promise<Response> {
    return handleVerifyLicenseRequest(request, env);
  },
};
