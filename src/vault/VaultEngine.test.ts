import { describe, expect, it, beforeEach } from 'vitest'
import { MemoryStorageProvider } from '@/storage/MemoryStorageProvider'
import { EncryptedStorageProvider } from '@/storage/EncryptedStorageProvider'
import { VaultEngine } from '@/vault/VaultEngine'
import { emptyDocument } from '@/models'
import { createVaultCrypto, encryptBytes, decryptBytes, utf8Encode, utf8Decode } from '@/crypto'

describe('crypto', () => {
  it('round-trips AES-GCM payload', async () => {
    const { vaultKey } = await createVaultCrypto('test-password-123')
    const encrypted = await encryptBytes(vaultKey, utf8Encode('secret text'))
    const plain = await decryptBytes(vaultKey, encrypted)
    expect(utf8Decode(plain)).toBe('secret text')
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
