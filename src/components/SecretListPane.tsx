import { useState } from 'react'
import { FilePlus2, ChevronLeft, Loader2 } from 'lucide-react'
import { useVault } from '@/vault/VaultContext'

type SecretListPaneProps = {
  folderId: string | null
  trashMode: boolean
  selectedSecretId: string | null
  onSelectSecret: (secretId: string) => void
  onBack?: () => void
  showBack?: boolean
}

export function SecretListPane({
  folderId,
  trashMode,
  selectedSecretId,
  onSelectSecret,
  onBack,
  showBack,
}: SecretListPaneProps) {
  const { folders, secrets, versions, createSecret, saveSecret } = useVault()
  const [creating, setCreating] = useState(false)
  const [renamingSecretId, setRenamingSecretId] = useState<string | null>(null)

  const folder = folderId ? folders.find((f) => f.id === folderId) : null
  const title = trashMode ? 'Trash' : (folder?.name ?? 'Select a folder')

  const visible = secrets
    .filter((s) => {
      if (trashMode) return s.status === 'trashed'
      return s.status === 'active' && s.folderId === folderId
    })
    .map((s) => ({
      secret: s,
      title: versions[s.currentVersionId]?.title ?? 'Untitled',
    }))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))

  const handleCreate = async () => {
    if (!folderId || trashMode) return
    const name = window.prompt('Secret name')
    if (!name?.trim()) return
    setCreating(true)
    try {
      const created = await createSecret(folderId, name.trim())
      onSelectSecret(created.secret.id)
    } finally {
      setCreating(false)
    }
  }

  const handleRename = async (secretId: string, currentTitle: string) => {
    if (trashMode) return
    const name = window.prompt('Rename secret', currentTitle)
    if (!name?.trim() || name.trim() === currentTitle) return
    setRenamingSecretId(secretId)
    try {
      await saveSecret(secretId, { title: name.trim() })
    } finally {
      setRenamingSecretId(null)
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden border-r border-edge bg-surface">
      <header className="flex items-center gap-2 border-b border-edge px-3 py-3">
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-lg text-ink">{title}</h2>
          <p className="text-xs text-muted">
            {visible.length} {visible.length === 1 ? 'secret' : 'secrets'}
          </p>
        </div>
        {!trashMode && folderId && (
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-sm text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FilePlus2 className="size-4" />
            )}
            {creating ? 'Creating…' : 'Secret'}
          </button>
        )}
      </header>

      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {!trashMode && !folderId && (
          <li className="px-3 py-8 text-center text-sm text-muted">Choose a folder</li>
        )}
        {visible.length === 0 && (trashMode || folderId) && (
          <li className="px-3 py-8 text-center text-sm text-muted">
            {trashMode ? 'Trash is empty' : 'No secrets yet'}
          </li>
        )}
        {visible.map(({ secret, title: secretTitle }) => {
          const selected = selectedSecretId === secret.id
          const renaming = renamingSecretId === secret.id
          return (
            <li key={secret.id}>
              <button
                type="button"
                onClick={() => onSelectSecret(secret.id)}
                onDoubleClick={() => void handleRename(secret.id, secretTitle)}
                disabled={renaming}
                className={`mb-0.5 flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm transition disabled:opacity-50 ${
                  selected
                    ? 'bg-accent/15 text-ink ring-1 ring-accent/30'
                    : 'text-ink hover:bg-panel-hover'
                }`}
              >
                {renaming && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted" />}
                <span className="truncate">{secretTitle}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
