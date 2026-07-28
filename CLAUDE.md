# ZeroTrust

Minimal encrypted personal vault web application.

## Core principles

* React + TypeScript + Vite
* Responsive desktop/mobile UI
* Google Drive is the storage backend (Phase 9+)
* Client-side encryption (Phase 5+)
* Server/cloud never receives plaintext vault content
* Everything stored by users is a **Secret**
* Secrets can contain rich text and attachments
* Folder hierarchy
* Permanent version history (Phase 7+)
* Trash with no automatic deletion (Phase 8+)
* Minimal UI
* No traditional application backend for V1

## Tech stack

* React, TypeScript, Vite
* Tailwind CSS
* React Router
* Lucide React
* Tiptap
* IndexedDB
* StorageProvider abstraction (Local first, Google Drive later)

## Source layout

```text
src/
├── app/
├── components/
├── pages/
├── editor/
├── vault/
├── crypto/
├── storage/
├── sync/
├── db/
├── models/
└── utils/
```

## Storage abstraction

```ts
interface StorageProvider {
  get(id: string): Promise<ArrayBuffer | null>;
  put(id: string, data: ArrayBuffer): Promise<void>;
  delete(id: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}
```

V1 development uses `LocalStorageProvider`. Later: `GoogleDriveProvider`.

## Domain model

* Vault
* Folder
* Secret
* SecretVersion
* Attachment

IDs are random/UUIDs. Never use secret names as storage identifiers.

## UI

Desktop: three panes — Folders → Secrets → Editor.

Mobile: each pane is a full screen with navigation.

No dashboards, widgets, analytics, cards, or onboarding tours.

## Phases

1. Bootstrap (Vite, Tailwind, Router, StorageProvider, LocalStorageProvider) ✅
2. Data model ✅
3. UI (folders, secrets, three-pane / mobile) ✅
4. Secret editor (Tiptap) ✅
5. Cryptography (Argon2id KEK, VaultKey, formatVersion) ✅
6. Attachments (encrypted blobs, not embedded in editor JSON) ✅
7. Versioning (working copy vs immutable history) ✅
8. Trash (status only; permanent delete with confirmation) ✅
9. Google Drive provider (opaque IDs, ciphertext only) ✅
10. IndexedDB cache + sync engine ✅
11. Sync conflicts (Keep this / other / both) ✅
12. Vault locking + inactivity lock ✅
13. Local search while unlocked ✅

## Implementation rules

* Build incrementally by phase.
* Keep business logic separate from React components.
* Do not invent cryptographic algorithms; use audited libraries.
* Do not add features not described in this document.
* Vault format is versioned (`formatVersion: 1`) from day one when crypto lands.
