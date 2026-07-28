import { unwrapVaultKey, wrapVaultKey } from './encrypt'
import { createKdfParams, deriveKek } from './kdf'
import { randomBytes } from './bytes'
import type { VaultCryptoHeader, VaultKeyBytes } from './types'

export function generateVaultKey(): VaultKeyBytes {
  return randomBytes(32)
}

export async function createVaultCrypto(password: string): Promise<{
  header: VaultCryptoHeader
  vaultKey: VaultKeyBytes
}> {
  const kdf = createKdfParams()
  const kek = await deriveKek(password, kdf)
  const vaultKey = generateVaultKey()
  const encryptedVaultKey = await wrapVaultKey(kek, vaultKey)
  kek.fill(0)
  return {
    header: {
      formatVersion: 1,
      kdf,
      encryptedVaultKey,
    },
    vaultKey,
  }
}

export async function unlockVaultKey(
  password: string,
  header: VaultCryptoHeader,
): Promise<VaultKeyBytes> {
  const kek = await deriveKek(password, header.kdf)
  try {
    return await unwrapVaultKey(kek, header.encryptedVaultKey)
  } finally {
    kek.fill(0)
  }
}
