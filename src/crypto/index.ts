export type { EncryptedPayload, KdfParams, VaultCryptoHeader, VaultKeyBytes, WrappedKey } from './types'
export { DEFAULT_KDF } from './types'
export { createKdfParams, deriveKek } from './kdf'
export {
  createRecoveryCodeWraps,
  createVaultCrypto,
  generateVaultKey,
  hasRecoveryCodes,
  rewrapVaultKeyWithPassword,
  unlockVaultKey,
  unlockVaultKeyWithRecovery,
} from './keys'
export {
  generateRecoveryCode,
  isValidRecoveryCodeFormat,
  normalizeRecoveryCode,
  RECOVERY_CODE_COUNT,
} from './recovery'
export { encryptBytes, decryptBytes, wrapVaultKey, unwrapVaultKey } from './encrypt'
export {
  base64ToBytes,
  bytesToBase64,
  bytesToBuffer,
  bufferToBytes,
  copyBytes,
  randomBytes,
  utf8Decode,
  utf8Encode,
} from './bytes'
