import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleVerifyLicenseRequest,
  type LicenseBinding,
  type LicenseBindingStore,
  type VerifyLicenseEnv,
} from '../../api/verify-license';
import {
  buildWhatsAppUrl,
  decodeReceiptPayloadForOfflineCheck,
  DEFAULT_LICENSE_API_URL,
  DEFAULT_WHATSAPP_NUMBER,
  getConfiguredLicenseApiUrl,
  isValidDeviceId,
  maskDeviceId,
  validateLicenseApiUrl,
  validateLicenseKeyInput,
} from './license';
import {
  generateLocalReply,
  initLocalModel,
  isLocalAiLicensed,
  setLocalAiLicenseChecker,
} from './localLlm';

function createMemoryStore(): LicenseBindingStore {
  const map = new Map<string, LicenseBinding>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async createIfAbsent(key, binding) {
      const existing = map.get(key);
      if (existing) return { created: false, existing };
      map.set(key, binding);
      return { created: true, existing: null };
    },
  };
}

function makeEnv(overrides: Partial<VerifyLicenseEnv> = {}): VerifyLicenseEnv {
  return {
    LICENSE_SIGNING_SECRET: 'test-signing-secret-at-least-32-chars-long',
    LICENSE_ALLOWED_ORIGIN: 'https://scholar.example.com',
    LICENSE_KEYS: 'SCHOLAR-2026-ALPHA, SCHOLAR-2026-BETA',
    PATREON_CLIENT_ID: 'patreon-client-123',
    PATREON_CLIENT_SECRET: 'patreon-secret-456',
    PATREON_REDIRECT_URI: 'https://scholar.example.com/',
    PATREON_CAMPAIGN_ID: 'camp-99',
    ...overrides,
  };
}

function postReq(
  body: unknown,
  origin = 'https://scholar.example.com',
): Request {
  return new Request('https://license.example.com/verify-license', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
    },
    body: JSON.stringify(body),
  });
}

test('verify-license API: binds key to first device, allows repeat on same device, rejects second device with 403', async () => {
  const store = createMemoryStore();
  const env = makeEnv();
  const deviceA = '11111111-aaaa-4bbb-8ccc-111111111111';
  const deviceB = '22222222-aaaa-4bbb-8ccc-222222222222';

  // First activation (lowercase + spaces normalized)
  const r1 = await handleVerifyLicenseRequest(
    postReq({ licenseKey: '  scholar-2026-alpha  ', deviceId: deviceA }),
    env,
    store,
  );
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('Access-Control-Allow-Origin'), 'https://scholar.example.com');
  const d1 = (await r1.json()) as { valid: boolean; receipt: string; keyHint: string };
  assert.equal(d1.valid, true);
  assert.equal(d1.keyHint, '••••-LPHA');
  assert.ok(d1.receipt.includes('.'));

  // Same device re-verification with key succeeds
  const r2 = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'SCHOLAR-2026-ALPHA', deviceId: deviceA }),
    env,
    store,
  );
  assert.equal(r2.status, 200);

  // Second device with same key gets HTTP 403
  const r3 = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'SCHOLAR-2026-ALPHA', deviceId: deviceB }),
    env,
    store,
  );
  assert.equal(r3.status, 403);
  const d3 = (await r3.json()) as { valid: boolean; code: string };
  assert.equal(d3.valid, false);
  assert.equal(d3.code, 'DEVICE_MISMATCH');

  // Invalid key gets HTTP 401
  const r4 = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'SCHOLAR-WRONG-KEY', deviceId: deviceA }),
    env,
    store,
  );
  assert.equal(r4.status, 401);
  assert.equal(((await r4.json()) as { code: string }).code, 'INVALID_KEY');

  // Receipt re-verification succeeds on Device A
  const r5 = await handleVerifyLicenseRequest(
    postReq({ receipt: d1.receipt, deviceId: deviceA }),
    env,
    store,
  );
  assert.equal(r5.status, 200);

  // Receipt fails on Device B with 403
  const r6 = await handleVerifyLicenseRequest(
    postReq({ receipt: d1.receipt, deviceId: deviceB }),
    env,
    store,
  );
  assert.equal(r6.status, 403);

  // Tampered receipt fails with 401
  const tampered = `${d1.receipt.slice(0, -4)}XXXX`;
  const r7 = await handleVerifyLicenseRequest(
    postReq({ receipt: tampered, deviceId: deviceA }),
    env,
    store,
  );
  assert.equal(r7.status, 401);
});

test('verify-license API: rejects invalid deviceId, disallowed CORS origin, and supports SHA-256 key hashes', async () => {
  const store = createMemoryStore();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode('HASHED-PATREON-KEY-9'),
  );
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const env = makeEnv({ LICENSE_KEYS: '', LICENSE_KEY_HASHES: hex });

  const badOrigin = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'HASHED-PATREON-KEY-9', deviceId: '11111111-aaaa-4bbb-8ccc-111111111111' }, 'https://evil.example.com'),
    env,
    store,
  );
  assert.equal(badOrigin.status, 403);
  assert.equal(badOrigin.headers.get('Access-Control-Allow-Origin'), null);

  const badDevice = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'HASHED-PATREON-KEY-9', deviceId: 'short' }),
    env,
    store,
  );
  assert.equal(badDevice.status, 400);

  const okHash = await handleVerifyLicenseRequest(
    postReq({ licenseKey: 'hashed-patreon-key-9', deviceId: '11111111-aaaa-4bbb-8ccc-111111111111' }),
    env,
    store,
  );
  assert.equal(okHash.status, 200);
});

test('verify-license API: Patreon OAuth validates redirectUri, patron_status, campaign, and 1-device lock', async () => {
  const store = createMemoryStore();
  const env = makeEnv();
  const deviceA = 'aaaaaaaa-1111-4222-8333-aaaaaaaaaaaa';
  const deviceB = 'bbbbbbbb-1111-4222-8333-bbbbbbbbbbbb';

  const makePatreonFetch = (status: 'active_patron' | 'former_patron', campaignId = 'camp-99'): typeof fetch =>
    (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/oauth2/token')) {
        return new Response(JSON.stringify({ access_token: 'tok-xyz' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          data: { id: 'patron-user-7' },
          included: [
            {
              type: 'member',
              attributes: { patron_status: status },
              relationships: { campaign: { data: { id: campaignId } } },
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

  // Redirect mismatch rejected
  const badRedirect = await handleVerifyLicenseRequest(
    postReq({ patreonCode: 'abc', redirectUri: 'https://evil.example.com/', deviceId: deviceA }),
    env,
    store,
    makePatreonFetch('active_patron'),
  );
  assert.equal(badRedirect.status, 400);

  // Former patron rejected
  const inactive = await handleVerifyLicenseRequest(
    postReq({ patreonCode: 'abc', redirectUri: 'https://scholar.example.com/', deviceId: deviceA }),
    env,
    store,
    makePatreonFetch('former_patron'),
  );
  assert.equal(inactive.status, 403);

  // Active patron unlocks Device A
  const ok = await handleVerifyLicenseRequest(
    postReq({ patreonCode: 'abc', redirectUri: 'https://scholar.example.com/', deviceId: deviceA }),
    env,
    store,
    makePatreonFetch('active_patron'),
  );
  assert.equal(ok.status, 200);
  const okData = (await ok.json()) as { receipt: string };
  const decoded = decodeReceiptPayloadForOfflineCheck(okData.receipt);
  assert.equal(decoded?.deviceId, deviceA);
  assert.equal(decoded?.method, 'patreon');

  // Same patron on Device B gets 403
  const second = await handleVerifyLicenseRequest(
    postReq({ patreonCode: 'abc2', redirectUri: 'https://scholar.example.com/', deviceId: deviceB }),
    env,
    store,
    makePatreonFetch('active_patron'),
  );
  assert.equal(second.status, 403);
});

test('client license helpers & Local AI license gate', async () => {
  assert.equal(isValidDeviceId('11111111-aaaa-4bbb-8ccc-111111111111'), true);
  assert.equal(isValidDeviceId('bad id!'), false);
  assert.equal(maskDeviceId('11111111-aaaa-4bbb-8ccc-9999'), '11111111…9999');

  assert.equal(validateLicenseKeyInput('  ab-12345  ').valid, true);
  assert.equal(validateLicenseKeyInput('123').valid, false);

  assert.equal(validateLicenseApiUrl('https://worker.example.dev/verify'), 'https://worker.example.dev/verify');
  assert.equal(validateLicenseApiUrl('/api/verify-license'), '/api/verify-license');
  assert.equal(validateLicenseApiUrl('javascript:alert(1)'), null);
  assert.equal(validateLicenseApiUrl('//evil.example.com/x'), null);
  assert.equal(validateLicenseApiUrl('/api/../secret'), null);
  assert.equal(validateLicenseApiUrl(''), null);
  assert.equal(getConfiguredLicenseApiUrl(), DEFAULT_LICENSE_API_URL);

  const waUrl = buildWhatsAppUrl('Hi! Buy & invest?');
  assert.ok(waUrl.startsWith(`https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=`));
  assert.equal(decodeURIComponent(waUrl.split('?text=')[1]), 'Hi! Buy & invest?');

  // Local AI must refuse execution when unlicensed
  setLocalAiLicenseChecker(() => false);
  assert.equal(isLocalAiLicensed(), false);
  await assert.rejects(() => initLocalModel(), /Patreon license/i);
  await assert.rejects(() => generateLocalReply('Hello'), /Patreon license/i);
});
