import type { StorageProvider } from './StorageProvider'

/**
 * Reads come from the local cache; writes go to the remote (Drive) FIRST, then
 * the local cache. Drive is the source of truth — if the remote write fails the
 * local cache is left untouched, so a failed save is simply not applied.
 */
export class MirrorStorageProvider implements StorageProvider {
  private readonly local: StorageProvider
  private readonly remote: StorageProvider

  constructor(local: StorageProvider, remote: StorageProvider) {
    this.local = local
    this.remote = remote
  }

  get(id: string): Promise<ArrayBuffer | null> {
    return this.local.get(id)
  }

  list(prefix: string): Promise<string[]> {
    return this.local.list(prefix)
  }

  async put(id: string, data: ArrayBuffer): Promise<void> {
    await this.remote.put(id, data)
    await this.local.put(id, data)
  }

  async delete(id: string): Promise<void> {
    await this.remote.delete(id)
    await this.local.delete(id)
  }
}
