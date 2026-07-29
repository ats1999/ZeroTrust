import {
  emptyDocument,
  type Attachment,
  type Folder,
  type Secret,
  type SecretStatus,
  type SecretVersion,
  type TiptapDocument,
  type Vault,
} from '@/models'
import type { EncryptedStorageProvider } from '@/storage/EncryptedStorageProvider'
import {
  createRecoveryCodeWraps,
  createVaultCrypto,
  hasRecoveryCodes,
  rewrapVaultKeyWithPassword,
  unlockVaultKey,
  unlockVaultKeyWithRecovery,
  type VaultKeyBytes,
} from '@/crypto'
import { createId, decodeJson, encodeJson, now } from '@/utils/id'

const PATHS = {
  vault: 'vault/meta',
  folder: (id: string) => `folders/${id}`,
  secret: (id: string) => `secrets/${id}`,
  version: (id: string) => `versions/${id}`,
  attachmentMeta: (id: string) => `attachments/${id}.meta`,
  attachmentBlob: (id: string) => `attachments/${id}`,
} as const

export type VaultSnapshot = {
  vault: Vault
  folders: Folder[]
  secrets: Secret[]
  versions: Record<string, SecretVersion>
  attachments: Record<string, Attachment>
}

export class VaultEngine {
  private readonly storage: EncryptedStorageProvider
  private deviceId: string

  constructor(storage: EncryptedStorageProvider, deviceId: string) {
    this.storage = storage
    this.deviceId = deviceId
  }

  setDeviceId(deviceId: string): void {
    this.deviceId = deviceId
  }

  async exists(): Promise<boolean> {
    return (await this.storage.get(PATHS.vault)) !== null
  }

  /** True when vault/meta includes a usable crypto header (post Phase 5). */
  async hasCryptoHeader(): Promise<boolean> {
    const buf = await this.storage.get(PATHS.vault)
    if (!buf) return false
    try {
      const vault = decodeJson<Partial<Vault>>(buf)
      return Boolean(vault.crypto?.kdf?.salt && vault.crypto.encryptedVaultKey)
    } catch {
      return false
    }
  }

  async resetLocalData(): Promise<void> {
    this.storage.clearVaultKey()
    const keys = [
      ...(await this.storage.list('')),
    ]
    for (const key of keys) {
      await this.storage.delete(key)
    }
  }

  async createVault(
    password: string,
    vaultName = 'Vault',
  ): Promise<{ vaultKey: VaultKeyBytes; recoveryCodes: string[]; snapshot: VaultSnapshot }> {
    if (await this.exists()) {
      throw new Error('Vault already exists')
    }
    const { header, vaultKey, recoveryCodes } = await createVaultCrypto(password)
    this.storage.setVaultKey(vaultKey)
    const ts = now()
    const vault: Vault = {
      id: createId(),
      name: vaultName,
      formatVersion: 1,
      crypto: header,
      createdAt: ts,
      updatedAt: ts,
    }
    await this.storage.put(PATHS.vault, encodeJson(vault))
    return { vaultKey, recoveryCodes, snapshot: await this.load() }
  }

  async unlock(password: string): Promise<VaultKeyBytes> {
    const vault = await this.readVaultMeta()
    if (!vault.crypto?.kdf) {
      throw new Error(
        'This vault is from an older app version and cannot be unlocked. Reset the vault to create a new encrypted one.',
      )
    }
    const vaultKey = await unlockVaultKey(password, vault.crypto)
    this.storage.setVaultKey(vaultKey)
    return vaultKey
  }

  async unlockWithRecovery(recoveryCode: string): Promise<VaultKeyBytes> {
    const vault = await this.readVaultMeta()
    if (!vault.crypto || !hasRecoveryCodes(vault.crypto)) {
      throw new Error('This vault has no recovery code')
    }
    const vaultKey = await unlockVaultKeyWithRecovery(recoveryCode, vault.crypto)
    this.storage.setVaultKey(vaultKey)
    return vaultKey
  }

  async changeMasterPassword(currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters')
    }
    const { vault, vaultKey } = await this.verifyMasterPassword(currentPassword)
    const { kdf, encryptedVaultKey } = await rewrapVaultKeyWithPassword(vaultKey, newPassword)
    vault.crypto = {
      ...vault.crypto,
      kdf,
      encryptedVaultKey,
    }
    await this.storage.put(PATHS.vault, encodeJson(vault))
    this.storage.setVaultKey(vaultKey)
    await this.touchVault()
  }

  async regenerateRecoveryCodes(currentPassword: string): Promise<string[]> {
    const { vault, vaultKey } = await this.verifyMasterPassword(currentPassword)
    const { recoveryCodes, recoveryCodesMeta } = await createRecoveryCodeWraps(vaultKey)
    const { recovery: _legacy, ...cryptoRest } = vault.crypto
    vault.crypto = {
      ...cryptoRest,
      recoveryCodes: recoveryCodesMeta,
    }
    await this.storage.put(PATHS.vault, encodeJson(vault))
    this.storage.setVaultKey(vaultKey)
    await this.touchVault()
    return recoveryCodes
  }

  lock(): void {
    this.storage.clearVaultKey()
  }

  async load(): Promise<VaultSnapshot> {
    const vault = await this.readVaultMeta()
    let folders = await this.loadAll<Folder>('folders/')
    folders = await this.flattenFoldersIfNeeded(folders)
    const secrets = await this.loadAll<Secret>('secrets/')
    const versionList = await this.loadAll<SecretVersion>('versions/')
    const attachmentList = await this.loadAll<Attachment>('attachments/')
    const versions: Record<string, SecretVersion> = {}
    for (const v of versionList) versions[v.id] = v
    const attachments: Record<string, Attachment> = {}
    for (const a of attachmentList) {
      if (a.id) attachments[a.id] = a
    }
    // attachment metas are stored as attachments/{id}.meta — filter list may include blobs
    const metaKeys = (await this.storage.list('attachments/')).filter((k) => k.endsWith('.meta'))
    for (const key of metaKeys) {
      const buf = await this.storage.get(key)
      if (!buf) continue
      const meta = decodeJson<Attachment>(buf)
      attachments[meta.id] = meta
    }
    return { vault, folders, secrets, versions, attachments }
  }

  /** One-level folders only — rewrite any legacy nested parentId to null. */
  private async flattenFoldersIfNeeded(folders: Folder[]): Promise<Folder[]> {
    const out: Folder[] = []
    for (const folder of folders) {
      if (folder.parentId == null) {
        out.push(folder)
        continue
      }
      const flat: Folder = {
        ...folder,
        parentId: null,
        updatedAt: now(),
        revisionId: createId(),
        deviceId: this.deviceId,
      }
      await this.storage.put(PATHS.folder(folder.id), encodeJson(flat))
      out.push(flat)
    }
    return out
  }

  async createFolder(name: string): Promise<Folder> {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Folder name is required')
    const ts = now()
    const folder: Folder = {
      id: createId(),
      name: trimmed,
      parentId: null,
      createdAt: ts,
      updatedAt: ts,
      revisionId: createId(),
      deviceId: this.deviceId,
    }
    await this.storage.put(PATHS.folder(folder.id), encodeJson(folder))
    await this.touchVault()
    return folder
  }

  async renameFolder(folderId: string, name: string): Promise<Folder> {
    const folder = await this.getFolder(folderId)
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Folder name is required')
    const updated: Folder = {
      ...folder,
      name: trimmed,
      updatedAt: now(),
      revisionId: createId(),
      deviceId: this.deviceId,
    }
    await this.storage.put(PATHS.folder(folderId), encodeJson(updated))
    await this.touchVault()
    return updated
  }

  async deleteFolder(folderId: string): Promise<void> {
    const snapshot = await this.load()
    if (snapshot.secrets.some((s) => s.folderId === folderId && s.status === 'active')) {
      throw new Error('Move or trash secrets in this folder first')
    }
    await this.storage.delete(PATHS.folder(folderId))
    await this.touchVault()
  }

  async createSecret(
    folderId: string,
    title = 'Untitled',
  ): Promise<{ secret: Secret; version: SecretVersion }> {
    await this.getFolder(folderId)
    const ts = now()
    const secretId = createId()
    const versionId = createId()
    const checkpoint: SecretVersion = {
      id: versionId,
      secretId,
      title: title.trim() || 'Untitled',
      content: emptyDocument(),
      attachmentIds: [],
      createdAt: ts,
      kind: 'checkpoint',
    }
    const secret: Secret = {
      id: secretId,
      folderId,
      currentVersionId: versionId,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
      revisionId: createId(),
      deviceId: this.deviceId,
    }
    await this.storage.put(PATHS.version(versionId), encodeJson(checkpoint))
    await this.storage.put(PATHS.secret(secretId), encodeJson(secret))
    await this.touchVault()
    return { secret, version: checkpoint }
  }

  /**
   * Explicit save: freezes the given content into a new immutable version and
   * points the secret at it. Called only when the user clicks Save.
   */
  async saveSecret(
    secretId: string,
    patch: { title?: string; content?: TiptapDocument; attachmentIds?: string[] },
  ): Promise<SecretVersion> {
    const secret = await this.getSecret(secretId)
    const current = await this.getVersion(secret.currentVersionId)
    const checkpoint: SecretVersion = {
      id: createId(),
      secretId,
      title: patch.title !== undefined ? patch.title.trim() || 'Untitled' : current.title,
      content: patch.content ?? current.content,
      attachmentIds: patch.attachmentIds ?? [...current.attachmentIds],
      createdAt: now(),
      kind: 'checkpoint',
    }
    await this.storage.put(PATHS.version(checkpoint.id), encodeJson(checkpoint))
    const updatedSecret: Secret = {
      ...secret,
      currentVersionId: checkpoint.id,
      updatedAt: now(),
      revisionId: createId(),
      deviceId: this.deviceId,
    }
    await this.storage.put(PATHS.secret(secretId), encodeJson(updatedSecret))
    await this.touchVault()
    return checkpoint
  }

  /** Restore historical version by copying its content into a new current version. */
  async restoreVersion(secretId: string, versionId: string): Promise<SecretVersion> {
    const source = await this.getVersion(versionId)
    if (source.secretId !== secretId) throw new Error('Version does not belong to secret')
    return this.saveSecret(secretId, {
      title: source.title,
      content: source.content,
      attachmentIds: [...source.attachmentIds],
    })
  }

  async listHistory(secretId: string): Promise<SecretVersion[]> {
    const all = await this.loadAll<SecretVersion>('versions/')
    return all
      .filter((v) => v.secretId === secretId && v.kind === 'checkpoint')
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  async setSecretStatus(secretId: string, status: SecretStatus): Promise<Secret> {
    const secret = await this.getSecret(secretId)
    const updated: Secret = {
      ...secret,
      status,
      updatedAt: now(),
      revisionId: createId(),
      deviceId: this.deviceId,
    }
    await this.storage.put(PATHS.secret(secretId), encodeJson(updated))
    await this.touchVault()
    return updated
  }

  async permanentlyDeleteSecret(secretId: string): Promise<void> {
    const snapshot = await this.load()
    const secret = snapshot.secrets.find((s) => s.id === secretId)
    if (!secret) return

    const relatedVersions = Object.values(snapshot.versions).filter((v) => v.secretId === secretId)
    const attachmentIds = new Set<string>()
    for (const v of relatedVersions) {
      for (const a of v.attachmentIds) attachmentIds.add(a)
    }

    for (const v of relatedVersions) await this.storage.delete(PATHS.version(v.id))
    await this.storage.delete(PATHS.secret(secretId))

    const remaining = await this.load()
    const stillUsed = new Set<string>()
    for (const v of Object.values(remaining.versions)) {
      for (const a of v.attachmentIds) stillUsed.add(a)
    }
    for (const attachmentId of attachmentIds) {
      if (stillUsed.has(attachmentId)) continue
      await this.storage.delete(PATHS.attachmentMeta(attachmentId))
      await this.storage.delete(PATHS.attachmentBlob(attachmentId))
    }
    await this.touchVault()
  }

  /**
   * Stores an attachment's bytes + metadata. The attachment is only linked to
   * the secret when the editor includes it in the content and the user saves.
   */
  async addAttachment(
    _secretId: string,
    file: { filename: string; mimeType: string; data: ArrayBuffer },
  ): Promise<Attachment> {
    const attachment: Attachment = {
      id: createId(),
      filename: file.filename,
      mimeType: file.mimeType,
      size: file.data.byteLength,
      createdAt: now(),
    }
    await this.storage.put(PATHS.attachmentMeta(attachment.id), encodeJson(attachment))
    await this.storage.putBinary(PATHS.attachmentBlob(attachment.id), file.data)
    return attachment
  }

  async getAttachmentBlob(attachmentId: string): Promise<ArrayBuffer | null> {
    return this.storage.getBinary(PATHS.attachmentBlob(attachmentId))
  }

  async getFolder(folderId: string): Promise<Folder> {
    const buf = await this.storage.get(PATHS.folder(folderId))
    if (!buf) throw new Error(`Folder not found: ${folderId}`)
    return decodeJson<Folder>(buf)
  }

  async getSecret(secretId: string): Promise<Secret> {
    const buf = await this.storage.get(PATHS.secret(secretId))
    if (!buf) throw new Error(`Secret not found: ${secretId}`)
    return decodeJson<Secret>(buf)
  }

  async getVersion(versionId: string): Promise<SecretVersion> {
    const buf = await this.storage.get(PATHS.version(versionId))
    if (!buf) throw new Error(`Version not found: ${versionId}`)
    return decodeJson<SecretVersion>(buf)
  }

  /** Content shown in the editor: the secret's current saved version. */
  async getEffectiveVersion(secretId: string): Promise<SecretVersion> {
    const secret = await this.getSecret(secretId)
    return this.getVersion(secret.currentVersionId)
  }

  private async verifyMasterPassword(
    currentPassword: string,
  ): Promise<{ vault: Vault; vaultKey: VaultKeyBytes }> {
    const vault = await this.readVaultMeta()
    try {
      const vaultKey = await unlockVaultKey(currentPassword, vault.crypto)
      return { vault, vaultKey }
    } catch (err) {
      if (err instanceof Error && /OperationError|decrypt|unwrap/i.test(err.message)) {
        throw new Error('Incorrect master password')
      }
      throw err
    }
  }

  private async readVaultMeta(): Promise<Vault> {
    const buf = await this.storage.get(PATHS.vault)
    if (!buf) throw new Error('Vault not initialized')
    return decodeJson<Vault>(buf)
  }

  private async loadAll<T>(prefix: string): Promise<T[]> {
    const keys = await this.storage.list(prefix)
    const items: T[] = []
    for (const key of keys) {
      if (prefix === 'attachments/' && !key.endsWith('.meta')) continue
      const buf = await this.storage.get(key)
      if (buf) items.push(decodeJson<T>(buf))
    }
    return items
  }

  private async touchVault(): Promise<void> {
    const vault = await this.readVaultMeta()
    vault.updatedAt = now()
    await this.storage.put(PATHS.vault, encodeJson(vault))
  }
}
