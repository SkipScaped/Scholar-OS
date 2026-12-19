import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEFAULT_WORKSPACE_PREFS,
  getRequestedWorkspaceScopes,
  type WorkspaceTogglePrefs,
} from '../utils/academicProfile';
import {
  detectAuthProvider,
  formatFirebaseAuthError,
  isUserEmailVerified,
  normalizeEmailInput,
  sanitizeDisplayName,
} from '../utils/authHelpers';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export const WORKSPACE_SCOPES = getRequestedWorkspaceScopes(DEFAULT_WORKSPACE_PREFS);

let cachedWorkspaceAccessToken: string | null = null;
const knownAccountDocUids = new Set<string>();

function getActionCodeSettings() {
  if (typeof window === 'undefined' || !window.location?.origin) return undefined;
  if (!window.location.origin.startsWith('http')) return undefined;
  return {
    url: `${window.location.origin}/`,
    handleCodeInApp: false,
  };
}

export const initAuthState = (
  onChange: (user: User | null, workspaceToken: string | null) => void,
) => {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedWorkspaceAccessToken = null;
      knownAccountDocUids.clear();
    }
    onChange(user, user ? cachedWorkspaceAccessToken : null);
  });
};

export const signInWithGoogle = async (
  workspacePrefs: WorkspaceTogglePrefs = DEFAULT_WORKSPACE_PREFS,
): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  const provider = new GoogleAuthProvider();
  for (const scope of getRequestedWorkspaceScopes(workspacePrefs)) {
    provider.addScope(scope);
  }
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedWorkspaceAccessToken = credential?.accessToken ?? null;
  return {
    user: result.user,
    accessToken: cachedWorkspaceAccessToken,
  };
};

export const signInWithMicrosoft = async (): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  const provider = new OAuthProvider('microsoft.com');
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  provider.addScope('openid');
  provider.addScope('profile');
  provider.addScope('email');
  provider.addScope('User.Read');
  const result = await signInWithPopup(auth, provider);
  const credential = OAuthProvider.credentialFromResult(result);
  return {
    user: result.user,
    accessToken: credential?.accessToken ?? null,
  };
};

export interface EmailSignUpResult {
  user: User;
  verificationSent: boolean;
  verificationError?: string;
}

export const signUpWithEmailPassword = async (
  email: string,
  password: string,
  displayName?: string,
): Promise<EmailSignUpResult> => {
  const normalizedEmail = normalizeEmailInput(email);
  const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  const cleanName = sanitizeDisplayName(displayName ?? '');
  if (cleanName) {
    try {
      await updateProfile(credential.user, { displayName: cleanName });
    } catch {
      // Non-fatal; display name is still persisted locally and in Firestore once verified.
    }
  }
  try {
    await sendEmailVerification(credential.user, getActionCodeSettings());
    return { user: credential.user, verificationSent: true };
  } catch (err) {
    return {
      user: credential.user,
      verificationSent: false,
      verificationError: formatFirebaseAuthError(
        err,
        'Account created, but we could not send the verification email yet. Click Resend below.',
      ),
    };
  }
};

export const signInWithEmailPassword = async (
  email: string,
  password: string,
): Promise<User> => {
  const normalizedEmail = normalizeEmailInput(email);
  const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  return credential.user;
};

export const requestPasswordReset = async (email: string): Promise<void> => {
  const normalizedEmail = normalizeEmailInput(email);
  await sendPasswordResetEmail(auth, normalizedEmail, getActionCodeSettings());
};

export const resendVerificationEmail = async (): Promise<void> => {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sign in first to request a verification email.');
  }
  if (current.emailVerified) return;
  await sendEmailVerification(current, getActionCodeSettings());
};

export const reloadCurrentUser = async (): Promise<User | null> => {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  // Force-refresh ID token so Firestore security rules immediately observe email_verified: true.
  await current.getIdToken(true);
  return auth.currentUser;
};

export const getWorkspaceAccessToken = (): string | null => cachedWorkspaceAccessToken;

export const logOut = async () => {
  cachedWorkspaceAccessToken = null;
  knownAccountDocUids.clear();
  await signOut(auth);
};

function isNotFoundFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'not-found';
}

/**
 * Persists only minimal account identity fields (no personal notes/study data).
 * Study data stays strictly in IndexedDB or the user's own Google Drive.
 */
export async function saveUserAccountToFirestore(
  user: User,
  displayName?: string,
): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return false;
  if (!isUserEmailVerified(user)) return false;
  if (!user.email) return false;

  const uid = user.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const mutableFields = {
    email: normalizeEmailInput(user.email),
    displayName: sanitizeDisplayName(displayName || user.displayName || ''),
    authProvider: detectAuthProvider(user),
    emailVerified: Boolean(user.emailVerified || isUserEmailVerified(user)),
  };

  if (knownAccountDocUids.has(uid)) {
    try {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      if (!isNotFoundFirestoreError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      knownAccountDocUids.delete(uid);
    }
  }

  let existsSnap = false;
  try {
    const snap = await getDoc(ref);
    existsSnap = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (existsSnap) {
    try {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
      knownAccountDocUids.add(uid);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  try {
    await setDoc(ref, {
      uid,
      ...mutableFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    knownAccountDocUids.add(uid);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export type CommunityAppCategory =
  | 'Math'
  | 'Science'
  | 'Productivity'
  | 'Notes'
  | 'Games'
  | 'Utilities';

export type CommunityAppLanguage = 'scholarscript' | 'quanta';

export type CommunityAppIconKey =
  | 'calculator'
  | 'flask'
  | 'cards'
  | 'timer'
  | 'gamepad'
  | 'note'
  | 'code'
  | 'bolt'
  | 'compass'
  | 'sparkles';

export interface CommunityAppRecord {
  id: string;
  name: string;
  version: string;
  description: string;
  category: CommunityAppCategory;
  language: CommunityAppLanguage;
  iconKey: CommunityAppIconKey;
  accent: string;
  tags: string[];
  permissions: Array<'storage' | 'notes'>;
  source: string;
  authorUid: string;
  authorName: string;
  downloadsCount: number;
  status: 'published' | 'hidden';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PublishCommunityAppInput {
  name: string;
  version: string;
  description: string;
  category: CommunityAppCategory;
  language: CommunityAppLanguage;
  iconKey: CommunityAppIconKey;
  accent: string;
  tags: string[];
  permissions: Array<'storage' | 'notes'>;
  source: string;
  authorName?: string;
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function makeCommunityAppId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'app';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `comm_${slug}_${rand}`;
}

export async function listCommunityApps(maxItems = 50): Promise<CommunityAppRecord[]> {
  const capped = Math.max(1, Math.min(50, Math.floor(maxItems)));
  const path = 'communityApps';
  try {
    const q = query(
      collection(db, 'communityApps'),
      where('status', '==', 'published'),
      limit(capped),
    );
    const snap = await getDocs(q);
    const items: CommunityAppRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      items.push({
        id: docSnap.id,
        name: typeof d.name === 'string' ? d.name : 'Untitled App',
        version: typeof d.version === 'string' ? d.version : '1.0.0',
        description: typeof d.description === 'string' ? d.description : '',
        category: (d.category as CommunityAppCategory) || 'Utilities',
        language: d.language === 'quanta' ? 'quanta' : 'scholarscript',
        iconKey: (d.iconKey as CommunityAppIconKey) || 'code',
        accent: typeof d.accent === 'string' ? d.accent : 'from-sky-500 to-indigo-600',
        tags: Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === 'string').slice(0, 6) : [],
        permissions: Array.isArray(d.permissions)
          ? d.permissions.filter((p): p is 'storage' | 'notes' => p === 'storage' || p === 'notes')
          : [],
        source: typeof d.source === 'string' ? d.source : '',
        authorUid: typeof d.authorUid === 'string' ? d.authorUid : '',
        authorName: typeof d.authorName === 'string' ? d.authorName : 'Scholar Member',
        downloadsCount: typeof d.downloadsCount === 'number' ? d.downloadsCount : 0,
        status: d.status === 'hidden' ? 'hidden' : 'published',
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    });
    // Sort client-side by newest first so no composite index is required.
    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function publishCommunityApp(
  user: User,
  input: PublishCommunityAppInput,
): Promise<CommunityAppRecord> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Sign in to publish an app to the Community Store.');
  }
  if (!isUserEmailVerified(user)) {
    throw new Error('Verify your email address first before publishing to the Community Store.');
  }

  const cleanName = input.name.trim().slice(0, 48);
  const cleanDesc = input.description.trim().slice(0, 260);
  const cleanVersion = (input.version.trim() || '1.0.0').slice(0, 16);
  const cleanSource = input.source.slice(0, 100000);
  if (!cleanName || !cleanDesc || !cleanSource.trim()) {
    throw new Error('App name, description, and source code are required.');
  }

  const id = makeCommunityAppId(cleanName);
  const path = `communityApps/${id}`;
  const cleanTags = input.tags
    .map((t) => t.trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 6);
  const cleanPerms = Array.from(
    new Set(input.permissions.filter((p): p is 'storage' | 'notes' => p === 'storage' || p === 'notes')),
  ).slice(0, 4);
  const authorName =
    sanitizeDisplayName(input.authorName || user.displayName || user.email?.split('@')[0] || 'Scholar Member') ||
    'Scholar Member';

  const docData = {
    id,
    name: cleanName,
    version: cleanVersion,
    description: cleanDesc,
    category: input.category,
    language: input.language,
    iconKey: input.iconKey,
    accent: (input.accent.trim() || 'from-sky-500 to-indigo-600').slice(0, 80),
    tags: cleanTags,
    permissions: cleanPerms,
    source: cleanSource,
    authorUid: user.uid,
    authorName,
    downloadsCount: 0,
    status: 'published' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'communityApps', id), docData);
    const now = Date.now();
    return {
      ...docData,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function incrementCommunityAppDownload(appId: string): Promise<void> {
  if (!auth.currentUser || !isUserEmailVerified(auth.currentUser)) return;
  const path = `communityApps/${appId}`;
  try {
    await updateDoc(doc(db, 'communityApps', appId), {
      downloadsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCommunityApp(appId: string): Promise<void> {
  if (!auth.currentUser || !isUserEmailVerified(auth.currentUser)) {
    throw new Error('Sign in with a verified account to delete this app.');
  }
  const path = `communityApps/${appId}`;
  try {
    await deleteDoc(doc(db, 'communityApps', appId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in to sync your workspace.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
