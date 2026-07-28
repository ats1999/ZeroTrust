import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Cloud } from 'lucide-react'
import type {
  Attachment,
  Folder,
  Secret,
  SecretVersion,
  TiptapDocument,
} from '@/models'
import {
  EncryptedStorageProvider,
  GoogleDriveProvider,
  LocalStorageProvider,
  MirrorStorageProvider,
} from '@/storage'
import { VaultEngine, type VaultSnapshot } from './VaultEngine'
import { searchVault, type SearchHit } from './search'
import { LockScreen } from '@/components/LockScreen'
import { clearAttachmentUrlCache } from '@/editor/attachmentBlobCache'
import { createId } from '@/utils/id'

type VaultContextValue = {
  unlocked: boolean
  ready: boolean
  error: string | null
  vault: VaultSnapshot['vault'] | null
  folders: Folder[]
  secrets: Secret[]
  versions: Record<string, SecretVersion>
  attachments: Record<string, Attachment>
  refresh: () => Promise<void>
  lock: () => void
  logout: () => Promise<void>
  createFolder: (name: string) => Promise<Folder>
  renameFolder: (folderId: string, name: string) => Promise<Folder>
  deleteFolder: (folderId: string) => Promise<void>
  createSecret: (
    folderId: string,
    title?: string,
  ) => Promise<{ secret: Secret; version: SecretVersion }>
  saveSecret: (
    secretId: string,
    patch: { title?: string; content?: TiptapDocument; attachmentIds?: string[] },
  ) => Promise<void>
  restoreVersion: (secretId: string, versionId: string) => Promise<void>
  listHistory: (secretId: string) => Promise<SecretVersion[]>
  trashSecret: (secretId: string) => Promise<void>
  restoreSecret: (secretId: string) => Promise<void>
  permanentlyDeleteSecret: (secretId: string) => Promise<void>
  addAttachment: (secretId: string, file: File) => Promise<Attachment>
  getAttachmentBlob: (attachmentId: string) => Promise<ArrayBuffer | null>
  getEffectiveVersion: (secretId: string) => SecretVersion | null
  search: (query: string) => SearchHit[]
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function VaultProvider({ children }: { children: ReactNode }) {
  // Drive = source of truth, local storage = cache.
  //  - reads come from local (fast, works before connecting)
  //  - writes go to Drive first, then local (write-through, no full sync)
  const boot = useMemo(() => {
    const local = new LocalStorageProvider()
    const drive = new GoogleDriveProvider()
    const mirror = new MirrorStorageProvider(local, drive)
    const encrypted = new EncryptedStorageProvider(mirror)
    const engine = new VaultEngine(encrypted, createId())
    return { local, drive, engine }
  }, [])

  const [hasVault, setHasVault] = useState<boolean | null>(null)
  // True once it's safe to show Create/Unlock — either a valid local vault was
  // found at boot, or a Drive connect+pull just finished successfully.
  const [vaultReady, setVaultReady] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  // Separate from `busy`: only true while the Connect screen's pull is running,
  // so it can show its own loading screen without affecting the password screen.
  const [pulling, setPulling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<VaultSnapshot | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  // On load: figure out whether a vault already exists in the local cache.
  // If so, skip Connect/Loading entirely and go straight to Unlock.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const exists = await boot.engine.exists()
        const ok = exists ? await boot.engine.hasCryptoHeader() : false
        if (!cancelled) {
          setHasVault(exists && ok)
          if (exists && ok) setVaultReady(true)
        }
      } catch {
        if (!cancelled) setHasVault(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [boot])

  const refresh = useCallback(async () => {
    setSnapshot(await boot.engine.load())
  }, [boot])

  const ensureConnected = useCallback(async () => {
    if (boot.drive.isConnected()) return
    await boot.drive.connect()
  }, [boot])

  // Pull the entire vault from Drive into the local cache (overwrites local).
  const pullVault = useCallback(
    async (onProgress?: (done: number, total: number) => void) => {
      for (const key of await boot.local.list('')) await boot.local.delete(key)
      const keys = await boot.drive.list('')
      onProgress?.(0, keys.length)
      let done = 0
      for (const key of keys) {
        const data = await boot.drive.get(key)
        if (data) await boot.local.put(key, data)
        done += 1
        onProgress?.(done, keys.length)
      }
    },
    [boot],
  )

  const connectAndPull = useCallback(async () => {
    setPulling(true)
    setError(null)
    setProgress({ done: 0, total: 0 })
    try {
      await ensureConnected()
      await pullVault((done, total) => setProgress({ done, total }))
      const exists = await boot.engine.exists()
      const ok = exists ? await boot.engine.hasCryptoHeader() : false
      setHasVault(exists && ok)
      // Only now — pull genuinely finished — is it safe to show Create/Unlock.
      setVaultReady(true)
      if (unlocked) await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to Google Drive')
    } finally {
      setPulling(false)
      setProgress(null)
    }
  }, [boot, ensureConnected, pullVault, refresh, unlocked])

  const lock = useCallback(() => {
    boot.engine.lock()
    clearAttachmentUrlCache()
    setUnlocked(false)
    setSnapshot(null)
  }, [boot])

  const logout = useCallback(async () => {
    setBusy(true)
    try {
      for (const key of await boot.local.list('')) await boot.local.delete(key)
      boot.drive.disconnect()
      boot.engine.lock()
      clearAttachmentUrlCache()
      setUnlocked(false)
      setVaultReady(false)
      setSnapshot(null)
      setHasVault(false)
      setError(null)
    } finally {
      setBusy(false)
    }
  }, [boot])

  const handleAuth = async (password: string, vaultName?: string) => {
    setBusy(true)
    setError(null)
    try {
      if (!hasVault) {
        await ensureConnected() // creating writes through to Drive
        await boot.engine.createVault(password, vaultName ?? 'Vault')
        setHasVault(true)
      } else {
        await boot.engine.unlock(password)
      }
      await refresh()
      setUnlocked(true)
    } catch (err) {
      const message =
        err instanceof Error && /OperationError|decrypt|unwrap/i.test(err.message)
          ? 'Incorrect master password'
          : err instanceof Error
            ? err.message
            : 'Authentication failed'
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }

  const value = useMemo<VaultContextValue>(() => {
    const ensure = () => {
      if (!snapshot) throw new Error('Vault not ready')
      return boot.engine
    }
    // Every mutation writes through to Drive, so make sure we're connected first.
    const mutate = async <T,>(fn: (engine: VaultEngine) => Promise<T>): Promise<T> => {
      const engine = ensure()
      await ensureConnected()
      const result = await fn(engine)
      await refresh()
      return result
    }

    return {
      unlocked,
      ready: unlocked && snapshot !== null,
      error,
      vault: snapshot?.vault ?? null,
      folders: snapshot?.folders ?? [],
      secrets: snapshot?.secrets ?? [],
      versions: snapshot?.versions ?? {},
      attachments: snapshot?.attachments ?? {},
      refresh,
      lock,
      logout,
      createFolder: (name) => mutate((e) => e.createFolder(name)),
      renameFolder: (folderId, name) => mutate((e) => e.renameFolder(folderId, name)),
      deleteFolder: (folderId) => mutate((e) => e.deleteFolder(folderId)),
      createSecret: (folderId, title) => mutate((e) => e.createSecret(folderId, title)),
      saveSecret: async (secretId, patch) => {
        await mutate((e) => e.saveSecret(secretId, patch))
      },
      restoreVersion: async (secretId, versionId) => {
        await mutate((e) => e.restoreVersion(secretId, versionId))
      },
      listHistory: async (secretId) => ensure().listHistory(secretId),
      trashSecret: async (secretId) => {
        await mutate((e) => e.setSecretStatus(secretId, 'trashed'))
      },
      restoreSecret: async (secretId) => {
        await mutate((e) => e.setSecretStatus(secretId, 'active'))
      },
      permanentlyDeleteSecret: async (secretId) => {
        await mutate((e) => e.permanentlyDeleteSecret(secretId))
      },
      addAttachment: async (secretId, file) => {
        const data = await file.arrayBuffer()
        return mutate((e) =>
          e.addAttachment(secretId, {
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            data,
          }),
        )
      },
      getAttachmentBlob: async (attachmentId) => ensure().getAttachmentBlob(attachmentId),
      getEffectiveVersion: (secretId) => {
        if (!snapshot) return null
        const secret = snapshot.secrets.find((s) => s.id === secretId)
        return (secret ? snapshot.versions[secret.currentVersionId] : null) ?? null
      },
      search: (query) => {
        if (!snapshot) return []
        return searchVault({
          query,
          folders: snapshot.folders,
          secrets: snapshot.secrets,
          versions: snapshot.versions,
          attachments: snapshot.attachments,
        })
      },
    }
  }, [boot, ensureConnected, error, lock, logout, refresh, snapshot, unlocked])

  if (!boot.drive.isConfigured()) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <p className="font-display text-2xl text-accent">ZeroTrust</p>
        <p className="max-w-sm text-sm text-muted">
          Google Drive is required. Set <code className="text-ink">VITE_GOOGLE_CLIENT_ID</code> in
          your environment to continue.
        </p>
      </div>
    )
  }

  if (hasVault === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <p className="font-display text-2xl text-accent">ZeroTrust</p>
      </div>
    )
  }

  if (!unlocked) {
    // Pulling from Drive → dedicated loading screen with progress, nothing else.
    if (pulling) {
      const pct = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
          <p className="font-display text-2xl text-accent">ZeroTrust</p>
          <div className="w-64 max-w-full">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-edge">
              <div
                className="h-full bg-accent transition-[width] duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">Loading vault… {pct}%</p>
          </div>
        </div>
      )
    }

    // No usable local vault yet → must connect to pull before create/unlock.
    if (!vaultReady) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
          <p className="font-display text-2xl text-accent">ZeroTrust</p>
          <p className="max-w-sm text-sm text-muted">
            Connect your Google Drive to load your vault onto this device.
          </p>
          <button
            type="button"
            onClick={() => void connectAndPull()}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            <Cloud className="size-4" />
            Connect Google Drive
          </button>
          {error && <p className="max-w-sm text-xs text-danger">{error}</p>}
        </div>
      )
    }

    return (
      <LockScreen
        mode={hasVault ? 'unlock' : 'create'}
        busy={busy}
        error={error}
        onSubmit={handleAuth}
        onReset={hasVault ? logout : undefined}
      />
    )
  }

  return (
    <VaultContext.Provider value={value}>
      <div className="h-full min-h-0">{children}</div>
    </VaultContext.Provider>
  )
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext)
  if (!ctx) throw new Error('useVault must be used within VaultProvider')
  return ctx
}
