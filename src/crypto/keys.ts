import { unwrapVaultKey, wrapVaultKey } from './encrypt'
import { createKdfParams, deriveKek } from './kdf'
import { generateRecoveryCode, normalizeRecoveryCode, RECOVERY_CODE_COUNT } from './recovery'
import { randomBytes } from './bytes'
import type { KdfParams, RecoveryCodeEntry, VaultCryptoHeader, VaultKeyBytes, WrappedKey } from './types'

export function generateVaultKey(): VaultKeyBytes {
  return randomBytes(32)
}

export async function createRecoveryCodeWraps(vaultKey: VaultKeyBytes): Promise<{
  recoveryCodes: string[]
  recoveryCodesMeta: RecoveryCodeEntry[]
}> {
  const recoveryCodes: string[] = []
  const recoveryCodesMeta: RecoveryCodeEntry[] = []

  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    const recoveryCode = generateRecoveryCode()
    const recoveryKdf = createKdfParams()
    const recoveryKek = await deriveKek(normalizeRecoveryCode(recoveryCode), recoveryKdf)
    const encryptedRecoveryVaultKey = await wrapVaultKey(recoveryKek, vaultKey)
    recoveryKek.fill(0)
    recoveryCodes.push(recoveryCode)
    recoveryCodesMeta.push({
      id: String(i + 1),
      kdf: recoveryKdf,
      encryptedVaultKey: encryptedRecoveryVaultKey,
    })
  }

  return { recoveryCodes, recoveryCodesMeta }
}

export async function rewrapVaultKeyWithPassword(
  vaultKey: VaultKeyBytes,
  newPassword: string,
): Promise<{ kdf: KdfParams; encryptedVaultKey: WrappedKey }> {
  const kdf = createKdfParams()
  const kek = await deriveKek(newPassword, kdf)
  try {
    const encryptedVaultKey = await wrapVaultKey(kek, vaultKey)
    return { kdf, encryptedVaultKey }
  } finally {
    kek.fill(0)
  }
}

export async function createVaultCrypto(password: string): Promise<{
  header: VaultCryptoHeader
  vaultKey: VaultKeyBytes
  recoveryCodes: string[]
}> {
  const kdf = createKdfParams()
  const kek = await deriveKek(password, kdf)
  const vaultKey = generateVaultKey()
  const encryptedVaultKey = await wrapVaultKey(kek, vaultKey)
  kek.fill(0)

  const { recoveryCodes, recoveryCodesMeta } = await createRecoveryCodeWraps(vaultKey)

  return {
    header: {
      formatVersion: 1,
      kdf,
      encryptedVaultKey,
      recoveryCodes: recoveryCodesMeta,
    },
    vaultKey,
    recoveryCodes,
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

function recoveryEntries(header: VaultCryptoHeader): RecoveryCodeEntry[] {
  if (header.recoveryCodes?.length) return header.recoveryCodes
  if (header.recovery) {
    return [
      {
        id: 'legacy',
        kdf: header.recovery.kdf,
        encryptedVaultKey: header.recovery.encryptedVaultKey,
      },
    ]
  }
  return []
}

export function hasRecoveryCodes(header: VaultCryptoHeader): boolean {
  return recoveryEntries(header).length > 0
}

export async function unlockVaultKeyWithRecovery(
  recoveryCode: string,
  header: VaultCryptoHeader,
): Promise<VaultKeyBytes> {
  const entries = recoveryEntries(header)
  if (entries.length === 0) {
    throw new Error('This vault has no recovery code')
  }

  const normalized = normalizeRecoveryCode(recoveryCode)
  let lastError: unknown
  for (const entry of entries) {
    const kek = await deriveKek(normalized, entry.kdf)
    try {
      return await unwrapVaultKey(kek, entry.encryptedVaultKey)
    } catch (err) {
      lastError = err
    } finally {
      kek.fill(0)
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Incorrect recovery code')
}
