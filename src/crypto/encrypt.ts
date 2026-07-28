import { bytesToBase64, base64ToBytes, randomBytes, copyBytes } from './bytes'
import type { EncryptedPayload, VaultKeyBytes, WrappedKey } from './types'

async function importAesKey(raw: VaultKeyBytes): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', copyBytes(raw), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
}

export async function encryptBytes(
  key: VaultKeyBytes,
  plaintext: Uint8Array,
): Promise<EncryptedPayload> {
  const nonce = randomBytes(12)
  const cryptoKey = await importAesKey(key)
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: copyBytes(nonce) },
    cryptoKey,
    copyBytes(plaintext),
  )
  return {
    formatVersion: 1,
    nonce: bytesToBase64(nonce),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  }
}

export async function decryptBytes(
  key: VaultKeyBytes,
  payload: EncryptedPayload,
): Promise<Uint8Array> {
  if (payload.formatVersion !== 1) {
    throw new Error(`Unsupported crypto format: ${payload.formatVersion}`)
  }
  const cryptoKey = await importAesKey(key)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: copyBytes(base64ToBytes(payload.nonce)) },
    cryptoKey,
    copyBytes(base64ToBytes(payload.ciphertext)),
  )
  return new Uint8Array(plaintext)
}

export async function wrapVaultKey(
  kek: VaultKeyBytes,
  vaultKey: VaultKeyBytes,
): Promise<WrappedKey> {
  const encrypted = await encryptBytes(kek, vaultKey)
  return { ciphertext: encrypted.ciphertext, nonce: encrypted.nonce }
}

export async function unwrapVaultKey(
  kek: VaultKeyBytes,
  wrapped: WrappedKey,
): Promise<VaultKeyBytes> {
  return decryptBytes(kek, {
    formatVersion: 1,
    nonce: wrapped.nonce,
    ciphertext: wrapped.ciphertext,
  })
}
