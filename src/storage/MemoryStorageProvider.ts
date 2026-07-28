import type { StorageProvider } from './StorageProvider'

/** In-memory provider for unit tests and ephemeral sessions. */
export class MemoryStorageProvider implements StorageProvider {
  private readonly store = new Map<string, ArrayBuffer>()

  async get(id: string): Promise<ArrayBuffer | null> {
    return this.store.get(id) ?? null
  }

  async put(id: string, data: ArrayBuffer): Promise<void> {
    this.store.set(id, data.slice(0))
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id)
  }

  async list(prefix: string): Promise<string[]> {
    return [...this.store.keys()].filter((key) => key.startsWith(prefix)).sort()
  }

  clear(): void {
    this.store.clear()
  }
}
