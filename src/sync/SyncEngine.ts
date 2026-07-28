import type { StorageProvider } from '@/storage/StorageProvider'
import { createId, decodeJson, encodeJson, now } from '@/utils/id'

export type ObjectRevision = {
  objectId: string
  revisionId: string
  updatedAt: number
  deviceId: string
  path: string
}

export type ConflictRecord = {
  objectId: string
  path: string
  local: ObjectRevision
  remote: ObjectRevision
  localData: ArrayBuffer
  remoteData: ArrayBuffer
}

/**
 * Syncs encrypted blobs between local cache and remote (Drive).
 * Payloads stay encrypted — this layer only moves ArrayBuffers.
 */
export class SyncEngine {
  local: StorageProvider
  remote: StorageProvider
  deviceId: string

  constructor(local: StorageProvider, remote: StorageProvider, deviceId: string) {
    this.local = local
    this.remote = remote
    this.deviceId = deviceId
  }

  async pushPull(): Promise<ConflictRecord[]> {
    const conflicts: ConflictRecord[] = []
    const localKeys = new Set([
      ...(await this.local.list('folders/')),
      ...(await this.local.list('secrets/')),
      ...(await this.local.list('versions/')),
      ...(await this.local.list('attachments/')),
      'vault/meta',
    ])
    const remoteKeys = new Set([
      ...(await this.remote.list('folders/')),
      ...(await this.remote.list('secrets/')),
      ...(await this.remote.list('versions/')),
      ...(await this.remote.list('attachments/')),
      'vault/meta',
    ])
    const allKeys = new Set([...localKeys, ...remoteKeys])

    for (const path of allKeys) {
      if (path.startsWith('sync/')) continue
      const localData = await this.local.get(path)
      const remoteData = await this.remote.get(path)
      const localRev = await this.readRevision(this.local, path)
      const remoteRev = await this.readRevision(this.remote, path)

      if (localData && !remoteData) {
        await this.remote.put(path, localData)
        if (localRev) await this.writeRevision(this.remote, path, localRev)
        continue
      }
      if (remoteData && !localData) {
        await this.local.put(path, remoteData)
        if (remoteRev) await this.writeRevision(this.local, path, remoteRev)
        continue
      }
      if (!localData || !remoteData) continue

      if (localRev && remoteRev && localRev.revisionId === remoteRev.revisionId) {
        continue
      }

      if (localRev && remoteRev && localRev.revisionId !== remoteRev.revisionId) {
        conflicts.push({
          objectId: localRev.objectId,
          path,
          local: localRev,
          remote: remoteRev,
          localData,
          remoteData,
        })
        continue
      }

      if ((localRev?.updatedAt ?? 0) >= (remoteRev?.updatedAt ?? 0)) {
        await this.remote.put(path, localData)
      } else {
        await this.local.put(path, remoteData)
      }
    }

    return conflicts
  }

  async resolveKeepLocal(conflict: ConflictRecord): Promise<void> {
    await this.remote.put(conflict.path, conflict.localData)
    await this.writeRevision(this.remote, conflict.path, {
      ...conflict.local,
      revisionId: createId(),
      updatedAt: now(),
      deviceId: this.deviceId,
    })
    await this.writeRevision(this.local, conflict.path, {
      ...conflict.local,
      revisionId: createId(),
      updatedAt: now(),
      deviceId: this.deviceId,
    })
  }

  async resolveKeepRemote(conflict: ConflictRecord): Promise<void> {
    await this.local.put(conflict.path, conflict.remoteData)
    await this.writeRevision(this.local, conflict.path, {
      ...conflict.remote,
      revisionId: createId(),
      updatedAt: now(),
      deviceId: this.deviceId,
    })
    await this.writeRevision(this.remote, conflict.path, {
      ...conflict.remote,
      revisionId: createId(),
      updatedAt: now(),
      deviceId: this.deviceId,
    })
  }

  async resolveKeepBoth(conflict: ConflictRecord): Promise<void> {
    if (conflict.path.startsWith('secrets/')) {
      const forkId = createId()
      const forkPath = `secrets/${forkId}`
      await this.local.put(forkPath, conflict.remoteData)
      await this.remote.put(forkPath, conflict.remoteData)
      await this.writeRevision(this.local, forkPath, {
        objectId: forkId,
        revisionId: createId(),
        updatedAt: now(),
        deviceId: this.deviceId,
        path: forkPath,
      })
    }
    await this.resolveKeepLocal(conflict)
  }

  revisionPath(path: string): string {
    return `sync/rev/${path}`
  }

  async readRevision(store: StorageProvider, path: string): Promise<ObjectRevision | null> {
    const buf = await store.get(this.revisionPath(path))
    if (!buf) return null
    return decodeJson<ObjectRevision>(buf)
  }

  async writeRevision(store: StorageProvider, path: string, rev: ObjectRevision): Promise<void> {
    await store.put(this.revisionPath(path), encodeJson({ ...rev, path }))
  }
}
