import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { licenseBindings, licenseKeys, scholarStateSnapshots, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: displayName ?? null })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: displayName ?? null },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getScholarSnapshot(uid: string) {
  try {
    const rows = await db
      .select({
        payload: scholarStateSnapshots.payload,
        updatedAt: scholarStateSnapshots.updatedAt,
      })
      .from(scholarStateSnapshots)
      .innerJoin(users, eq(scholarStateSnapshots.userId, users.id))
      .where(eq(users.uid, uid));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to read scholar snapshot:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveScholarSnapshot(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  payload: unknown,
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const result = await db
      .insert(scholarStateSnapshots)
      .values({ userId: user.id, payload })
      .onConflictDoUpdate({
        target: scholarStateSnapshots.userId,
        set: { payload, updatedAt: new Date() },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to save scholar snapshot:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function mergeScholarSnapshotPatch(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  sanitizedPatch: Record<string, unknown>,
) {
  try {
    const existing = await getScholarSnapshot(uid);
    const base =
      existing && existing.payload && typeof existing.payload === 'object' && !Array.isArray(existing.payload)
        ? (existing.payload as Record<string, unknown>)
        : {};
    const merged = { ...base, ...sanitizedPatch };
    return await saveScholarSnapshot(uid, email, displayName, merged);
  } catch (error) {
    console.error('Failed to merge scholar snapshot patch:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function findActiveLicenseKeyHash(keyHash: string): Promise<string | null> {
  const rows = await db
    .select({ keyHash: licenseKeys.keyHash })
    .from(licenseKeys)
    .where(and(eq(licenseKeys.keyHash, keyHash), eq(licenseKeys.revoked, false)))
    .limit(1);
  return rows[0]?.keyHash ?? null;
}

export async function isLicenseKeyRevoked(keyHash: string): Promise<boolean> {
  const rows = await db
    .select({ revoked: licenseKeys.revoked })
    .from(licenseKeys)
    .where(eq(licenseKeys.keyHash, keyHash))
    .limit(1);
  return rows[0]?.revoked === true;
}

export async function hasAnyActiveLicenseKeys(): Promise<boolean> {
  const rows = await db
    .select({ keyHash: licenseKeys.keyHash })
    .from(licenseKeys)
    .where(eq(licenseKeys.revoked, false))
    .limit(1);
  return rows.length > 0;
}

export async function getLicenseBinding(bindingKey: string) {
  const rows = await db
    .select({
      bindingKey: licenseBindings.bindingKey,
      deviceId: licenseBindings.deviceId,
      method: licenseBindings.method,
      keyHint: licenseBindings.keyHint,
      boundAt: licenseBindings.boundAt,
    })
    .from(licenseBindings)
    .where(eq(licenseBindings.bindingKey, bindingKey))
    .limit(1);
  return rows[0] ?? null;
}

export async function createLicenseBindingIfAbsent(input: {
  bindingKey: string;
  deviceId: string;
  method: 'key' | 'patreon';
  keyHint: string;
}) {
  const inserted = await db
    .insert(licenseBindings)
    .values({
      bindingKey: input.bindingKey,
      deviceId: input.deviceId,
      method: input.method,
      keyHint: input.keyHint,
    })
    .onConflictDoNothing({ target: licenseBindings.bindingKey })
    .returning();
  if (inserted.length > 0) {
    return { created: true, existing: null };
  }
  const existing = await getLicenseBinding(input.bindingKey);
  return { created: false, existing };
}
