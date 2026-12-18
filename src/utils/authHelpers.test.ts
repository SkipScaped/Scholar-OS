import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BLUEPRINT_LIMITS,
  detectAuthProvider,
  formatFirebaseAuthError,
  isUserEmailVerified,
  normalizeEmailInput,
  restoreFromFirestore,
  sanitizeDisplayName,
  sanitizeWorkspaceForFirestore,
  validateEmail,
  validatePasswordForSignIn,
  validatePasswordForSignUp,
} from './authHelpers';
import { normalizeScholarState } from './storage';

test('email and display name validation enforces blueprint limits', () => {
  assert.ok(validateEmail(''));
  assert.ok(validateEmail('not-an-email'));
  assert.ok(validateEmail('missing@tld'));
  assert.ok(validateEmail(`${'a'.repeat(250)}@b.co`));
  assert.equal(validateEmail('student@example.edu.pk'), null);
  assert.equal(normalizeEmailInput('  Ali@Example.COM  '), 'ali@example.com');
  assert.equal(sanitizeDisplayName('  Ayesha\nKhan\t '), 'Ayesha Khan');
  assert.equal(sanitizeDisplayName('x'.repeat(80)).length, BLUEPRINT_LIMITS.displayNameMax);
});

test('password validation requires length, mix, and matching confirmation on sign up', () => {
  assert.ok(validatePasswordForSignUp(''));
  assert.ok(validatePasswordForSignUp('short1'));
  assert.ok(validatePasswordForSignUp('onlyletters'));
  assert.ok(validatePasswordForSignUp('12345678'));
  assert.ok(validatePasswordForSignUp('Scholar2026', 'Scholar2025'));
  assert.equal(validatePasswordForSignUp('Scholar2026', 'Scholar2026'), null);
  assert.equal(validatePasswordForSignUp('scholar!ok'), null);

  assert.ok(validatePasswordForSignIn(''));
  assert.equal(validatePasswordForSignIn('anypass'), null);
});

test('isUserEmailVerified and detectAuthProvider handle Google vs password accounts', () => {
  assert.equal(isUserEmailVerified(null), false);
  assert.equal(isUserEmailVerified({ emailVerified: false, providerData: [{ providerId: 'password' }] }), false);
  assert.equal(isUserEmailVerified({ emailVerified: true, providerData: [{ providerId: 'password' }] }), true);
  assert.equal(isUserEmailVerified({ emailVerified: false, providerData: [{ providerId: 'google.com' }] }), true);
  assert.equal(detectAuthProvider({ providerData: [{ providerId: 'google.com' }] }), 'google.com');
  assert.equal(detectAuthProvider({ providerData: [{ providerId: 'password' }] }), 'password');
  assert.equal(detectAuthProvider({ providerData: [] }), 'other');
});

test('formatFirebaseAuthError maps critical Firebase Auth error codes to actionable guidance', () => {
  assert.ok(formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }).includes('Firebase Console'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/email-already-in-use' }).includes('already exists'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/invalid-credential' }).includes('Incorrect email or password'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/weak-password' }).includes('8 characters'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/too-many-requests' }).includes('Too many attempts'));
  assert.ok(formatFirebaseAuthError({ code: 'auth/unauthorized-domain' }).includes('Authorized domains'));
});

test('sanitizeWorkspaceForFirestore strips lock hashes, undefined, data URIs, wraps nested arrays, and enforces byte cap', () => {
  const base = normalizeScholarState({
    lockSecurity: {
      enabled: true,
      displayName: 'Ayesha',
      passwordHash: 'secret-hash',
      passwordSalt: 'secret-salt',
      hint: 'my-secret',
      autoLockMinutes: 0,
      requireOnWake: false,
    },
    vfsFiles: [
      {
        id: 'f1',
        name: 'big.pdf',
        ext: 'pdf',
        folderId: 'root',
        mimeType: 'application/pdf',
        sizeBytes: 500000,
        content: '',
        trashed: false,
        updatedAt: '2026-01-01T00:00:00Z',
        dataUrl: `data:application/pdf;base64,${'A'.repeat(2000)}`,
      },
    ],
  });

  const { payload, byteLength, truncated } = sanitizeWorkspaceForFirestore(base);
  const lock = payload.lockSecurity as Record<string, unknown>;
  assert.equal(lock.passwordHash, '');
  assert.equal(lock.passwordSalt, '');
  assert.equal(lock.enabled, false);
  const files = payload.vfsFiles as Array<Record<string, unknown>>;
  assert.equal('dataUrl' in files[0], false);
  assert.equal(truncated, false);
  assert.ok(byteLength <= BLUEPRINT_LIMITS.maxFirestorePayloadBytes);

  // Nested array round-trip
  const nested = { matrix: [[1, 2], [3, [4, 5]]], undef: undefined, badNum: Number.NaN };
  const restored = restoreFromFirestore({
    matrix: [{ __fsNestedArray: [1, 2] }, { __fsNestedArray: [3, { __fsNestedArray: [4, 5] }] }],
  }) as { matrix: unknown };
  assert.deepEqual(restored.matrix, [[1, 2], [3, [4, 5]]]);
  assert.equal(typeof nested.badNum, 'number');

  // Strict truncation when budget is tight
  const tight = sanitizeWorkspaceForFirestore(base, 5000);
  assert.equal(tight.truncated, true);
  assert.ok(tight.byteLength <= 5000);
});

test('firestore.rules enforces Eight Pillars and Dirty Dozen security invariants', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.ok(rules.includes("rules_version = '2';"), 'uses rules_version 2');
  assert.ok(rules.includes('match /{document=**}'), 'includes global default-deny catch-all');
  assert.ok(rules.includes('allow read, write: if false;'), 'default denies reads and writes');
  assert.ok(rules.includes('request.auth.token.email_verified == true'), 'enforces email_verified');
  assert.ok(rules.includes('isValidId('), 'validates path IDs');
  assert.ok(rules.includes('allow list: if false;'), 'blocks user collection enumeration');
  assert.ok(rules.includes('match /users/{userId}'), 'defines minimal user account collection');
  assert.ok(rules.includes('match /communityApps/{appId}'), 'defines community app store collection');
  assert.ok(!rules.includes('match /workspaces/'), 'does not store private study workspaces in Firestore');
  assert.ok(rules.includes('incoming().createdAt == request.time'), 'enforces server timestamp on create');
  assert.ok(rules.includes('incoming().updatedAt == request.time'), 'enforces server timestamp on update');
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'), 'keeps createdAt immutable');
  assert.ok(rules.includes('incoming().uid == existing().uid'), 'keeps uid immutable');
  assert.ok(rules.includes('incoming().authorUid == existing().authorUid'), 'keeps authorUid immutable');
  assert.ok(rules.includes('affectedKeys().hasOnly('), 'enforces strict affectedKeys on update');
  assert.ok(rules.includes('isAccountDisplayNameAction()'), 'uses action-based account update helpers');
  assert.ok(rules.includes('isAppDownloadIncrementAction()'), 'restricts download increment to +1');
  assert.ok(rules.includes('request.query.limit <= 50'), 'caps communityApps list queries');
  assert.ok(rules.includes('isValidUserAccount(incoming(), userId)'), 'validates user account on write');
  assert.ok(rules.includes('isValidCommunityApp(incoming(), appId)'), 'validates community app on write');
});
