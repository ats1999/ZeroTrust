import type { StorageProvider } from './StorageProvider'
import {
  decryptBytes,
  encryptBytes,
  bytesToBuffer,
  bufferToBytes,
  type EncryptedPayload,
  type VaultKeyBytes,
} from '@/crypto'
import { decodeJson, encodeJson } from '@/utils/id'

/**
 * Encrypts object payloads before writing to the underlying provider.
 * The vault crypto header (`vault/meta`) must stay plaintext — do not wrap that path.
 */
export class EncryptedStorageProvider implements StorageProvider {
  private vaultKey: VaultKeyBytes | null
  private readonly inner: StorageProvider
  private readonly plaintextPrefixes: string[]

  constructor(
    inner: StorageProvider,
    vaultKey: VaultKeyBytes | null = null,
    plaintextPrefixes: string[] = ['vault/meta', 'sync/'],
  ) {
    this.inner = inner
    this.vaultKey = vaultKey
    this.plaintextPrefixes = plaintextPrefixes
  }

  setVaultKey(key: VaultKeyBytes | null): void {
    if (this.vaultKey) this.vaultKey.fill(0)
    this.vaultKey = key
  }

  clearVaultKey(): void {
    this.setVaultKey(null)
  }

  private isPlaintext(id: string): boolean {
    return this.plaintextPrefixes.some((p) => id === p || id.startsWith(p))
  }

  async get(id: string): Promise<ArrayBuffer | null> {
    const raw = await this.inner.get(id)
    if (!raw) return null
    if (this.isPlaintext(id)) return raw
    if (!this.vaultKey) throw new Error('Vault is locked')
    const payload = decodeJson<EncryptedPayload>(raw)
    const plain = await decryptBytes(this.vaultKey, payload)
    return bytesToBuffer(plain)
  }

  async put(id: string, data: ArrayBuffer): Promise<void> {
    if (this.isPlaintext(id)) {
      await this.inner.put(id, data)
      return
    }
    if (!this.vaultKey) throw new Error('Vault is locked')
    const encrypted = await encryptBytes(this.vaultKey, bufferToBytes(data))
    await this.inner.put(id, encodeJson(encrypted))
  }

  async delete(id: string): Promise<void> {
    await this.inner.delete(id)
  }

  async list(prefix: string): Promise<string[]> {
    return this.inner.list(prefix)
  }

  /** Encrypt raw binary (attachments) with chunk framing for large files. */
  async putBinary(id: string, data: ArrayBuffer): Promise<void> {
    if (!this.vaultKey) throw new Error('Vault is locked')
    const CHUNK = 512 * 1024
    const bytes = bufferToBytes(data)
    const chunks: EncryptedPayload[] = []
    for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      const slice = bytes.subarray(offset, Math.min(offset + CHUNK, bytes.length))
      chunks.push(await encryptBytes(this.vaultKey, slice))
    }
    await this.inner.put(
      id,
      encodeJson({
        formatVersion: 1 as const,
        kind: 'chunked' as const,
        chunks,
      }),
    )
  }

  async getBinary(id: string): Promise<ArrayBuffer | null> {
    const raw = await this.inner.get(id)
    if (!raw) return null
    if (!this.vaultKey) throw new Error('Vault is locked')
    const envelope = decodeJson<{
      formatVersion: 1
      kind: 'chunked'
      chunks: EncryptedPayload[]
    }>(raw)
    const parts: Uint8Array[] = []
    let total = 0
    for (const chunk of envelope.chunks) {
      const part = await decryptBytes(this.vaultKey, chunk)
      parts.push(part)
      total += part.length
    }
    const out = new Uint8Array(total)
    let offset = 0
    for (const part of parts) {
      out.set(part, offset)
      offset += part.length
    }
    return bytesToBuffer(out)
  }
}
