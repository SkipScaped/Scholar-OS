# Firestore Security Specification (Scholar OS)

## 1. Architecture & Data Invariants
Firebase Firestore stores **only** minimal account records and public Community App Store submissions. All private study data (notes, flashcards, schedules, files, chat history, preferences) stays locally in the user's browser IndexedDB with optional backup to the user's own Google Drive (`scholar-os-backup.json` via `drive.file`).

1. **Default-Deny Safety Net**: Every unspecified path (including `/users/{userId}/workspaces/*` and `/test/connection`) returns `PERMISSION_DENIED` for both reads and writes.
2. **Verified Owner Isolation (`/users/{userId}`)**: Holds only `uid`, `email`, `displayName`, `authProvider`, `emailVerified`, `createdAt`, and `updatedAt`. Only an authenticated user whose `request.auth.uid == userId` AND `request.auth.token.email_verified == true` may `get`, `create`, `update`, or `delete` their own document. Collection `list` is forbidden (`allow list: if false`).
3. **Community App Store (`/communityApps/{appId}`)**:
   - `get`: Publicly readable when `status == 'published'`; hidden drafts readable only by `authorUid` or an admin.
   - `list`: Requires `status == 'published'` AND bounded pagination (`request.query.limit != null && request.query.limit <= 50`).
   - `create`: Verified users only; `authorUid == request.auth.uid`, `downloadsCount == 0`, `status == 'published'`, `language in ['scholarscript', 'quanta']`, and `permissions.hasOnly(['storage', 'notes'])`.
   - `update`: Verified users only; keeps `id`, `authorUid`, and `createdAt` immutable, requires `updatedAt == request.time`, and restricts edits to one of three explicit actions: `isAppOwnerEditAction()` (author edits code/metadata without changing `downloadsCount`), `isAppDownloadIncrementAction()` (`+1` `downloadsCount` on a published app), or `isAdmin()`.
   - `delete`: Only the verified `authorUid` or an admin.
4. **No Self-Assigned Roles / Ghost Fields**: Every `create` and `update` validates exact required + allowed keys (`hasAll` + `hasOnly`) and explicit `affectedKeys().hasOnly(...)` allowlists.
5. **Immutable Identity & Server Timestamps**: `uid`, `id`, `authorUid`, and `createdAt` cannot change after creation. `createdAt` (on create) and `updatedAt` (on create & update) must strictly equal `request.time`.
6. **Path Variable Hardening & Bounded Strings**: `{userId}` and `{appId}` must pass `isValidId` (`^[a-zA-Z0-9_\-]+$`, length `1..128`). Every string field and list enforces explicit `.size()` bounds.

## 2. Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read or write of `/users/alice` -> denied by `isVerifiedUser()`.
2. Unverified email write to `/users/alice` or `/communityApps/app-1` -> denied by `isVerifiedUser()`.
3. Cross-user read/write `/users/bob` as `alice` -> denied by `isOwner(userId)`.
4. User collection enumeration (`list /users`) -> denied by `allow list: if false`.
5. Unbounded or hidden-app `list /communityApps` -> denied by `existing().status == 'published' && request.query.limit <= 50`.
6. Ghost/shadow field injection (`isAdmin: true`, `role: 'admin'`) -> denied by `hasOnly(...)` and `affectedKeys().hasOnly(...)`.
7. Author spoofing (`authorUid: 'bob'` as `alice`) or pre-inflated `downloadsCount: 9999` on create -> denied by `incoming().authorUid == request.auth.uid && incoming().downloadsCount == 0`.
8. Arbitrary download count jump (`downloadsCount: existing + 50`) -> denied by `incoming().downloadsCount == existing().downloadsCount + 1`.
9. Client-forged timestamp or mutating `createdAt` / `uid` / `authorUid` -> denied by `request.time` and immutability checks.
10. ID poisoning (200-char or `$bad/id`) or oversized string (`source > 100000`) -> denied by `isValidId` and `isValidString`.
11. Disallowed app permission (`permissions: ['canvas', 'admin']`) -> denied by `perms.hasOnly(['storage', 'notes'])`.
12. Legacy workspace snapshot writes to `/users/alice/workspaces/primary` -> denied by global default-deny rule.
