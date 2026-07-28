# ZeroTrust

Encrypted personal vault. See [CLAUDE.md](./CLAUDE.md) for architecture and phases.

## Develop

```bash
npm install
npm run dev
```

Google Drive is required (it is the only storage backend — there is no local-only
mode). Create `.env.local`:

```bash
VITE_GOOGLE_CLIENT_ID=your-oauth-client-id.apps.googleusercontent.com
```

## Encryption architecture

Everything except the vault's crypto header is encrypted **on-device** before it
is ever written to disk or to Google Drive. Drive and the local IndexedDB cache
only ever see ciphertext and opaque IDs — never plaintext content, the master
password, or the raw vault key.

### Key hierarchy

```
master password  (never stored, never leaves the device)
       │  Argon2id (per-vault random salt)
       ▼
      KEK  (key-encryption key, in memory only)
       │  AES-256-GCM  wrap
       ▼
  encryptedVaultKey  (stored in vault/meta)
       │  AES-256-GCM  unwrap (needs KEK)
       ▼
   Vault Key  (DEK, in memory only — encrypts/decrypts everything else)
```

The password never directly encrypts data. It derives a **KEK** (key-encryption
key) via Argon2id, which only unwraps a separate, randomly generated **Vault
Key** (the actual data-encryption key). This indirection means the vault key
itself never changes — only its wrapping — which is what would let a future
"change master password" feature re-wrap one small key instead of
re-encrypting the whole vault.

- **KDF:** Argon2id, `memorySize: 19456 KiB`, `iterations: 2`, `parallelism: 1`,
  16-byte random salt per vault (`src/crypto/kdf.ts`).
- **Vault Key:** random 256 bits (`crypto.getRandomValues`), generated once per
  vault (`src/crypto/keys.ts`).
- **Wrap/unwrap and all content encryption:** AES-256-GCM via Web Crypto
  (`crypto.subtle`), a fresh random 12-byte nonce per encryption call
  (`src/crypto/encrypt.ts`). GCM is authenticated — corrupted or tampered
  ciphertext fails to decrypt rather than returning garbage.

### What's plaintext vs encrypted

`vault/meta` is the one object stored without content encryption, because
unlocking needs to read it before any key exists. It only holds:

- `formatVersion`, KDF params (algorithm, salt, iterations, …)
- `encryptedVaultKey` — the wrapped Vault Key (itself AES-GCM ciphertext, so
  this file leaks no usable key material on its own)

Every other object (folders, secrets, versions, attachment metadata) is
encrypted with the Vault Key before being handed to storage
(`EncryptedStorageProvider`, `src/storage/EncryptedStorageProvider.ts`) as a
JSON envelope:

```json
{ "formatVersion": 1, "nonce": "<base64>", "ciphertext": "<base64>" }
```

### Attachments (chunked)

Attachment bytes are too large to encrypt as one buffer, so they're split into
512 KiB chunks, each independently AES-GCM encrypted with its own nonce, and
stored as one envelope:

```json
{ "formatVersion": 1, "kind": "chunked", "chunks": [ { "nonce": "...", "ciphertext": "..." }, ... ] }
```

Reading an attachment decrypts each chunk and concatenates them back in order.

### Create / unlock flow

**Create vault:** generate a random salt → derive KEK from the chosen password
→ generate a random Vault Key → wrap it with the KEK → write
`{formatVersion, kdf, encryptedVaultKey}` to `vault/meta` → zero the KEK bytes.

**Unlock:** read `vault/meta` → re-derive the KEK from the entered password and
stored salt/params → attempt to unwrap `encryptedVaultKey`. A wrong password
fails GCM authentication during unwrap, which the UI reports as "Incorrect
master password." On success the Vault Key is held only in memory for the
session; **Lock** zeroes it out (`vaultKey.fill(0)`).

### Storage path

```
VaultEngine
   → EncryptedStorageProvider   (encrypts/decrypts with the in-memory Vault Key)
      → MirrorStorageProvider   (writes: Google Drive first, then local cache)
         → GoogleDriveProvider  (source of truth)
         → LocalStorageProvider (IndexedDB cache; reads are served from here)
```

Reads are served from the local IndexedDB cache; writes go to Drive first and
only land in the local cache after Drive confirms them, so Drive is always the
authoritative copy. See [CLAUDE.md](./CLAUDE.md) for the rest of the app
architecture.

## Check

```bash
npm run lint
npm run typecheck
npm test
npm run build
```