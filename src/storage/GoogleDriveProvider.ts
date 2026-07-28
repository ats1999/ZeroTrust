import type { StorageProvider } from './StorageProvider'

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string
            scope: string
            callback: (resp: { access_token?: string; error?: string }) => void
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void }
        }
      }
    }
  }
}

type DriveFile = {
  id: string
  name: string
  mimeType?: string
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'
const APP_FOLDER = 'ZeroTrustVault'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'

/**
 * Google Drive StorageProvider. Requires `VITE_GOOGLE_CLIENT_ID`.
 * All object names are opaque IDs — never secret titles.
 */
export class GoogleDriveProvider implements StorageProvider {
  private accessToken: string | null = null
  private rootFolderId: string | null = null
  private readonly clientId: string
  private pathToFileId = new Map<string, string>()
  private indexBuilt = false
  /** In-memory (RAM, not persisted) cache of blob contents to avoid re-reading Drive. */
  private contentCache = new Map<string, ArrayBuffer>()

  constructor(clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '') {
    this.clientId = clientId
  }

  isConfigured(): boolean {
    return Boolean(this.clientId)
  }

  isConnected(): boolean {
    return Boolean(this.accessToken)
  }

  async connect(): Promise<void> {
    if (!this.clientId) {
      throw new Error('Set VITE_GOOGLE_CLIENT_ID to enable Google Drive')
    }
    await this.loadGis()
    this.accessToken = await this.requestToken()
    this.rootFolderId = await this.ensureAppFolder()
    await this.rebuildIndex()
  }

  disconnect(): void {
    this.accessToken = null
    this.rootFolderId = null
    this.pathToFileId.clear()
    this.contentCache.clear()
    this.indexBuilt = false
  }

  /** Drop cached index + contents so the next read hits Drive (e.g. before a pull). */
  async refresh(): Promise<void> {
    this.indexBuilt = false
    this.contentCache.clear()
    await this.ensureIndex()
  }

  async get(id: string): Promise<ArrayBuffer | null> {
    this.assertReady()
    const cached = this.contentCache.get(id)
    if (cached) return cached
    const fileId = this.pathToFileId.get(id) ?? (await this.findFileId(id))
    if (!fileId) return null
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: this.authHeaders(),
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Drive get failed: ${res.status}`)
    const buf = await res.arrayBuffer()
    this.contentCache.set(id, buf)
    return buf
  }

  async put(id: string, data: ArrayBuffer): Promise<void> {
    this.assertReady()
    const existing = this.pathToFileId.get(id) ?? (await this.findFileId(id))
    if (existing) {
      const res = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${existing}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            ...this.authHeaders(),
            'Content-Type': 'application/octet-stream',
          },
          body: data,
        },
      )
      if (!res.ok) throw new Error(`Drive update failed: ${res.status}`)
      this.contentCache.set(id, data)
      return
    }
    const meta = {
      name: id,
      parents: [this.rootFolderId!],
      mimeType: 'application/octet-stream',
      appProperties: { vaultPath: id },
    }
    const boundary = 'zerotrust_boundary'
    const metaPart = JSON.stringify(meta)
    const body = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n`,
        `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
        data,
        `\r\n--${boundary}--`,
      ],
      { type: `multipart/related; boundary=${boundary}` },
    )
    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
      {
        method: 'POST',
        headers: this.authHeaders(),
        body,
      },
    )
    if (!res.ok) throw new Error(`Drive create failed: ${res.status}`)
    const file = (await res.json()) as DriveFile
    this.pathToFileId.set(id, file.id)
    this.contentCache.set(id, data)
  }

  async delete(id: string): Promise<void> {
    this.assertReady()
    const fileId = this.pathToFileId.get(id) ?? (await this.findFileId(id))
    if (!fileId) return
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'DELETE',
      headers: this.authHeaders(),
    })
    if (!res.ok && res.status !== 404) throw new Error(`Drive delete failed: ${res.status}`)
    this.pathToFileId.delete(id)
    this.contentCache.delete(id)
  }

  async list(prefix: string): Promise<string[]> {
    this.assertReady()
    await this.ensureIndex()
    return [...this.pathToFileId.keys()].filter((k) => k.startsWith(prefix)).sort()
  }

  private async ensureIndex(): Promise<void> {
    if (!this.indexBuilt) await this.rebuildIndex()
  }

  private assertReady(): void {
    if (!this.accessToken || !this.rootFolderId) {
      throw new Error('Google Drive is not connected')
    }
  }

  private authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.accessToken}` }
  }

  private async loadGis(): Promise<void> {
    if (window.google?.accounts?.oauth2) return
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Failed to load Google Identity Services'))
      document.head.appendChild(script)
    })
  }

  private requestToken(): Promise<string> {
    return new Promise((resolve, reject) => {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: SCOPE,
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error ?? 'OAuth failed'))
            return
          }
          resolve(resp.access_token)
        },
      })
      client.requestAccessToken({ prompt: '' })
    })
  }

  private async ensureAppFolder(): Promise<string> {
    const q = encodeURIComponent(
      `name='${APP_FOLDER}' and mimeType='${FOLDER_MIME}' and trashed=false`,
    )
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name)`,
      { headers: this.authHeaders() },
    )
    if (!res.ok) throw new Error('Failed to query Drive folder')
    const data = (await res.json()) as { files: DriveFile[] }
    if (data.files[0]) return data.files[0].id

    const create = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { ...this.authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: APP_FOLDER, mimeType: FOLDER_MIME }),
    })
    if (!create.ok) throw new Error('Failed to create Drive folder')
    const folder = (await create.json()) as DriveFile
    return folder.id
  }

  private async rebuildIndex(): Promise<void> {
    this.pathToFileId.clear()
    this.indexBuilt = true
    let pageToken: string | undefined
    do {
      const params = new URLSearchParams({
        q: `'${this.rootFolderId}' in parents and trashed=false`,
        fields: 'nextPageToken,files(id,name,appProperties)',
        pageSize: '1000',
      })
      if (pageToken) params.set('pageToken', pageToken)
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
        headers: this.authHeaders(),
      })
      if (!res.ok) throw new Error('Failed to list Drive files')
      const data = (await res.json()) as {
        nextPageToken?: string
        files: (DriveFile & { appProperties?: { vaultPath?: string } })[]
      }
      for (const file of data.files) {
        const path =
          file.appProperties?.vaultPath ??
          decodeURIComponent(file.name)
        this.pathToFileId.set(path, file.id)
      }
      pageToken = data.nextPageToken
    } while (pageToken)
  }

  private async findFileId(path: string): Promise<string | null> {
    await this.ensureIndex()
    return this.pathToFileId.get(path) ?? null
  }
}
