import { useMemo, useState } from 'react'
import { FolderPlus, Trash2, Lock, Search, LogOut, Loader2, Settings } from 'lucide-react'
import { listFolders } from '@/vault/folderTree'
import { useVault } from '@/vault/VaultContext'
import { SecuritySettingsModal } from '@/components/SecuritySettingsModal'

type FolderPaneProps = {
  selectedFolderId: string | null
  trashSelected: boolean
  onSelectFolder: (folderId: string) => void
  onSelectTrash: () => void
  onSelectSecret?: (secretId: string, folderId: string) => void
  onFolderDeleted?: () => void
}

export function FolderPane({
  selectedFolderId,
  trashSelected,
  onSelectFolder,
  onSelectTrash,
  onSelectSecret,
  onFolderDeleted,
}: FolderPaneProps) {
  const {
    folders,
    vault,
    createFolder,
    renameFolder,
    deleteFolder,
    lock,
    search,
    logout,
    changeMasterPassword,
    regenerateRecoveryCodes,
  } = useVault()

  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [securityOpen, setSecurityOpen] = useState(false)
  const tree = listFolders(folders)
  const hits = useMemo(() => search(query), [search, query])

  const handleCreate = async () => {
    const name = window.prompt('Folder name')
    if (!name?.trim()) return
    setCreating(true)
    try {
      const folder = await createFolder(name)
      onSelectFolder(folder.id)
    } finally {
      setCreating(false)
    }
  }

  const handleRename = async (folderId: string, currentName: string) => {
    const name = window.prompt('Rename folder', currentName)
    if (!name?.trim() || name.trim() === currentName) return
    setRenamingFolderId(folderId)
    try {
      await renameFolder(folderId, name)
    } finally {
      setRenamingFolderId(null)
    }
  }

  const handleDelete = async (folderId: string, folderName: string) => {
    if (
      !window.confirm(
        `Delete folder “${folderName}”? It must be empty (no active secrets).`,
      )
    ) {
      return
    }
    try {
      await deleteFolder(folderId)
      if (selectedFolderId === folderId) onFolderDeleted?.()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not delete folder')
    }
  }

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden border-r border-edge bg-panel">
      <header className="shrink-0 border-b border-edge px-4 py-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-display text-xl tracking-tight text-ink">
              {vault?.name ?? 'Vault'}
            </p>
            <p className="mt-0.5 text-xs text-muted">ZeroTrust</p>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setSecurityOpen(true)}
              className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
              title="Security settings"
            >
              <Settings className="size-4" />
            </button>
            <button
              type="button"
              onClick={lock}
              className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
              title="Lock vault"
            >
              <Lock className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Log out and remove this vault from this device?')) {
                  void logout()
                }
              }}
              className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
              title="Log out"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 rounded-md border border-edge bg-surface px-2 py-1.5">
          <Search className="size-3.5 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
      </header>


      {query.trim() ? (
        <ul className="min-h-0 flex-1 overflow-y-auto p-2">
          {hits.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">No matches</li>
          )}
          {hits.map((hit) => (
            <li key={hit.secretId}>
              <button
                type="button"
                className="mb-0.5 w-full rounded-md px-3 py-2 text-left hover:bg-panel-hover"
                onClick={() => onSelectSecret?.(hit.secretId, hit.folderId)}
              >
                <div className="truncate text-sm text-ink">{hit.title}</div>
                <div className="truncate text-[11px] text-muted">{hit.folderLabel}</div>
                <div className="truncate text-[11px] text-muted">{hit.snippet}</div>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-0.5">
            {tree.map((folder) => {
              const selected = !trashSelected && selectedFolderId === folder.id
              const renaming = renamingFolderId === folder.id
              return (
                <li key={folder.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSelectFolder(folder.id)}
                    onDoubleClick={() => void handleRename(folder.id, folder.name)}
                    disabled={renaming}
                    className={`flex w-full items-center gap-2 rounded-md px-3 py-2 pr-8 text-left text-sm transition disabled:opacity-50 ${
                      selected
                        ? 'bg-accent text-accent-fg'
                        : 'text-ink hover:bg-panel-hover'
                    }`}
                  >
                    {renaming && (
                      <Loader2
                        className={`size-3.5 shrink-0 animate-spin ${selected ? 'text-accent-fg' : 'text-muted'}`}
                      />
                    )}
                    {folder.name}
                  </button>
                  <button
                    type="button"
                    title={`Delete ${folder.name}`}
                    aria-label={`Delete ${folder.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      void handleDelete(folder.id, folder.name)
                    }}
                    className={`absolute top-1/2 right-1 -translate-y-1/2 rounded p-1 opacity-0 transition group-hover:opacity-100 focus:opacity-100 ${
                      selected
                        ? 'text-accent-fg/80 hover:bg-accent-hover'
                        : 'text-muted hover:bg-panel-hover hover:text-danger'
                    }`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      )}

      <div className="shrink-0 space-y-1 border-t border-edge p-2">
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={creating}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-ink hover:bg-panel-hover disabled:opacity-50"
        >
          {creating ? (
            <Loader2 className="size-4 shrink-0 animate-spin" />
          ) : (
            <FolderPlus className="size-4 shrink-0" />
          )}
          {creating ? 'Creating…' : 'Folder'}
        </button>
        <button
          type="button"
          onClick={onSelectTrash}
          className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition ${
            trashSelected ? 'bg-accent text-accent-fg' : 'text-ink hover:bg-panel-hover'
          }`}
        >
          <Trash2 className="size-4 shrink-0" />
          Trash
        </button>
      </div>

      {securityOpen && (
        <SecuritySettingsModal
          onClose={() => setSecurityOpen(false)}
          onChangePassword={changeMasterPassword}
          onRegenerateRecoveryCodes={regenerateRecoveryCodes}
        />
      )}
    </aside>
  )
}
