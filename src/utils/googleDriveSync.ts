/**
 * Private Google Drive backup & restore using the user's own Google Drive
 * via the narrow `https://www.googleapis.com/auth/drive.file` scope.
 *
 * Study data stays strictly on the user's device (IndexedDB) and optionally in
 * their own Google Drive file (`scholar-os-backup.json`). Firebase is used only
 * for authentication and optional public community app store uploads.
 */

import { stripSensitiveForSync, type ScholarState } from './storage';

const BACKUP_FILE_NAME = 'scholar-os-backup.json';
const BACKUP_MIME = 'application/json';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

async function findExistingBackupFile(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(`name = '${BACKUP_FILE_NAME}' and trashed = false`);
  const url = `${DRIVE_FILES_API}?q=${q}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('Google Drive access expired or not granted. Enable Google Drive and reconnect your Google account.');
  }
  if (!res.ok) {
    throw new Error(`Could not query Google Drive (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return data.files?.[0] ?? null;
}

export async function saveWorkspaceBackupToDrive(
  accessToken: string,
  state: ScholarState,
): Promise<{ fileId: string; modifiedTime: string }> {
  if (!accessToken) {
    throw new Error('Connect Google Drive first to back up your workspace.');
  }

  const sanitized = stripSensitiveForSync(state);
  const envelope = {
    app: 'Scholar OS',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    payload: sanitized,
  };
  const bodyJson = JSON.stringify(envelope);
  const existing = await findExistingBackupFile(accessToken);

  const metadata = existing
    ? { name: BACKUP_FILE_NAME, mimeType: BACKUP_MIME }
    : {
        name: BACKUP_FILE_NAME,
        mimeType: BACKUP_MIME,
        description: 'Private Scholar OS workspace backup (notes, flashcards, tasks, settings).',
      };

  const boundary = `scholar_os_boundary_${Date.now()}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${BACKUP_MIME}`,
    '',
    bodyJson,
    `--${boundary}--`,
  ].join('\r\n');

  const uploadUrl = existing
    ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,modifiedTime`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,modifiedTime`;

  const res = await fetch(uploadUrl, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('Google Drive write permission is missing. Reconnect with Google Drive enabled.');
  }
  if (!res.ok) {
    throw new Error(`Failed to save backup to Google Drive (HTTP ${res.status}).`);
  }
  const saved = (await res.json()) as { id: string; modifiedTime?: string };
  return {
    fileId: saved.id,
    modifiedTime: saved.modifiedTime || envelope.exportedAt,
  };
}

export async function loadWorkspaceBackupFromDrive(
  accessToken: string,
): Promise<{ payload: Partial<ScholarState>; modifiedTime: string } | null> {
  if (!accessToken) {
    throw new Error('Connect Google Drive first to restore your workspace.');
  }

  const existing = await findExistingBackupFile(accessToken);
  if (!existing) {
    return null;
  }

  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(existing.id)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('Google Drive read permission expired. Reconnect with Google Drive enabled.');
  }
  if (!res.ok) {
    throw new Error(`Failed to download backup from Google Drive (HTTP ${res.status}).`);
  }

  const parsed = (await res.json()) as {
    payload?: Partial<ScholarState>;
    exportedAt?: string;
  };
  if (!parsed || typeof parsed !== 'object' || !parsed.payload || typeof parsed.payload !== 'object') {
    throw new Error('The Drive backup file is empty or has an unexpected format.');
  }
  return {
    payload: parsed.payload,
    modifiedTime: parsed.exportedAt || existing.modifiedTime || new Date().toISOString(),
  };
}
