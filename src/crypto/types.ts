/** Public vault header stored unencrypted so unlock can run. */
export type KdfParams = {
  algorithm: 'argon2id'
  salt: string // base64
  memorySize: number
  iterations: number
  parallelism: number
  hashLength: number
}

export type WrappedKey = {
  ciphertext: string // base64
  nonce: string // base64
}

export type RecoveryCrypto = {
  kdf: KdfParams
  encryptedVaultKey: WrappedKey
}

export type RecoveryCodeEntry = {
  id: string
  kdf: KdfParams
  encryptedVaultKey: WrappedKey
}

export type VaultCryptoHeader = {
  formatVersion: 1
  kdf: KdfParams
  encryptedVaultKey: WrappedKey
  /** Legacy single recovery wrap (vaults created before multi-code support). */
  recovery?: RecoveryCrypto
  /** Five independent recovery wraps — any one unlocks the vault. */
  recoveryCodes?: RecoveryCodeEntry[]
}

export type EncryptedPayload = {
  formatVersion: 1
  nonce: string // base64
  ciphertext: string // base64
}

export type VaultKeyBytes = Uint8Array

export const DEFAULT_KDF: Omit<KdfParams, 'salt'> = {
  algorithm: 'argon2id',
  memorySize: 19456,
  iterations: 2,
  parallelism: 1,
  hashLength: 32,
}
