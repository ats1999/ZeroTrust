import { describe, expect, it, beforeEach } from 'vitest'
import { MemoryStorageProvider } from '@/storage/MemoryStorageProvider'
import { EncryptedStorageProvider } from '@/storage/EncryptedStorageProvider'
import { VaultEngine } from '@/vault/VaultEngine'
import { emptyDocument } from '@/models'
import {
  createVaultCrypto,
  encryptBytes,
  decryptBytes,
  utf8Encode,
  utf8Decode,
  unlockVaultKeyWithRecovery,
  RECOVERY_CODE_COUNT,
} from '@/crypto'

describe('crypto', () => {
  it('round-trips AES-GCM payload', async () => {
    const { vaultKey } = await createVaultCrypto('test-password-123')
    const encrypted = await encryptBytes(vaultKey, utf8Encode('secret text'))
    const plain = await decryptBytes(vaultKey, encrypted)
    expect(utf8Decode(plain)).toBe('secret text')
  })

  it(`creates exactly ${RECOVERY_CODE_COUNT} recovery codes that unlock the vault key`, async () => {
    const { header, vaultKey, recoveryCodes } = await createVaultCrypto('test-password-123')
    expect(header.recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT)
    expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT)
    expect(new Set(recoveryCodes).size).toBe(RECOVERY_CODE_COUNT)
    for (const code of recoveryCodes) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
      const fromRecovery = await unlockVaultKeyWithRecovery(code, header)
      expect(fromRecovery).toEqual(vaultKey)
    }
  })
})

describe('VaultEngine', () => {
  let engine: VaultEngine

  beforeEach(async () => {
    const memory = new MemoryStorageProvider()
    const encrypted = new EncryptedStorageProvider(memory)
    engine = new VaultEngine(encrypted, 'device-test')
    await engine.createVault('test-password-123', 'Test Vault')
  })

  it('starts with no folders for a new vault', async () => {
    const snap = await engine.load()
    expect(snap.vault.formatVersion).toBe(1)
    expect(snap.vault.crypto.formatVersion).toBe(1)
    expect(snap.folders).toHaveLength(0)
  })

  it('creates a new immutable version on each save', async () => {
    const personal = await engine.createFolder('Personal')
    const { secret } = await engine.createSecret(personal.id, 'Passport')
    await engine.saveSecret(secret.id, {
      title: 'Passport',
      content: emptyDocument('Number X123'),
    })
    await engine.saveSecret(secret.id, {
      title: 'Passport',
      content: emptyDocument('Number X999'),
    })
    // initial version from createSecret + 2 saves
    const history = await engine.listHistory(secret.id)
    expect(history).toHaveLength(3)
    const current = await engine.getEffectiveVersion(secret.id)
    expect(current.content).toEqual(emptyDocument('Number X999'))
  })

  it('restore copies a historical version into a new current version', async () => {
    const personal = await engine.createFolder('Personal')
    const { secret } = await engine.createSecret(personal.id, 'Bank')
    await engine.saveSecret(secret.id, { content: emptyDocument('v1') })
    const v1 = await engine.getEffectiveVersion(secret.id)
    await engine.saveSecret(secret.id, { content: emptyDocument('v2') })
    const history = await engine.listHistory(secret.id)
    expect(history.length).toBeGreaterThanOrEqual(3)
    await engine.restoreVersion(secret.id, v1.id)
    const after = await engine.listHistory(secret.id)
    expect(after.length).toBe(history.length + 1)
    const current = await engine.getEffectiveVersion(secret.id)
    expect(current.content).toEqual(emptyDocument('v1'))
  })

  it('trashes and permanently deletes', async () => {
    const personal = await engine.createFolder('Personal')
    const { secret } = await engine.createSecret(personal.id, 'Temp')
    await engine.setSecretStatus(secret.id, 'trashed')
    expect((await engine.getSecret(secret.id)).status).toBe('trashed')
    await engine.permanentlyDeleteSecret(secret.id)
    await expect(engine.getSecret(secret.id)).rejects.toThrow()
  })
})

describe('VaultEngine recovery', () => {
  it('unlocks with any of the five recovery codes', async () => {
    const memory = new MemoryStorageProvider()
    const encrypted = new EncryptedStorageProvider(memory)
    const eng = new VaultEngine(encrypted, 'device-test')
    const { recoveryCodes } = await eng.createVault('test-password-123', 'Recovery Vault')
    expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT)
    eng.lock()
    await eng.unlockWithRecovery(recoveryCodes[2]!)
    const snap = await eng.load()
    expect(snap.vault.name).toBe('Recovery Vault')
  })
})

describe('VaultEngine security', () => {
  it('changes master password and unlocks with the new one', async () => {
    const memory = new MemoryStorageProvider()
    const encrypted = new EncryptedStorageProvider(memory)
    const eng = new VaultEngine(encrypted, 'device-test')
    await eng.createVault('old-password-123', 'Security Vault')
    await eng.changeMasterPassword('old-password-123', 'new-password-456')
    eng.lock()
    await eng.unlock('new-password-456')
    await expect(eng.unlock('old-password-123')).rejects.toThrow()
  })

  it('regenerates recovery codes and invalidates old ones', async () => {
    const memory = new MemoryStorageProvider()
    const encrypted = new EncryptedStorageProvider(memory)
    const eng = new VaultEngine(encrypted, 'device-test')
    const { recoveryCodes: original } = await eng.createVault('test-password-123', 'Recovery')
    const newCodes = await eng.regenerateRecoveryCodes('test-password-123')
    expect(newCodes).toHaveLength(RECOVERY_CODE_COUNT)
    eng.lock()
    await expect(eng.unlockWithRecovery(original[0]!)).rejects.toThrow()
    await eng.unlockWithRecovery(newCodes[1]!)
  })
})
