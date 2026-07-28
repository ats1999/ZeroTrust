import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { StorageProvider } from './StorageProvider'

interface ZeroTrustDB extends DBSchema {
  blobs: {
    key: string
    value: ArrayBuffer
  }
}

const DB_NAME = 'zerotrust-local'
const DB_VERSION = 1
const STORE = 'blobs'

/**
 * Local development storage backed by IndexedDB.
 * Google Drive is intentionally not used until Phase 9.
 */
export class LocalStorageProvider implements StorageProvider {
  private dbPromise: Promise<IDBPDatabase<ZeroTrustDB>>

  constructor(dbName = DB_NAME) {
    this.dbPromise = openDB<ZeroTrustDB>(dbName, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE)
        }
      },
    })
  }

  async get(id: string): Promise<ArrayBuffer | null> {
    const db = await this.dbPromise
    const value = await db.get(STORE, id)
    return value ?? null
  }

  async put(id: string, data: ArrayBuffer): Promise<void> {
    const db = await this.dbPromise
    await db.put(STORE, data, id)
  }

  async delete(id: string): Promise<void> {
    const db = await this.dbPromise
    await db.delete(STORE, id)
  }

  async list(prefix: string): Promise<string[]> {
    const db = await this.dbPromise
    const keys = await db.getAllKeys(STORE)
    return keys.filter((key) => key.startsWith(prefix)).sort()
  }

  async clear(): Promise<void> {
    const db = await this.dbPromise
    await db.clear(STORE)
  }
}
