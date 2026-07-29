import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, Trash2, History, Save, Loader2, Pencil } from 'lucide-react'
import type { SecretVersion, TiptapDocument } from '@/models'
import { SecretEditor } from '@/editor/SecretEditor'
import { attachmentIdsFromDocument } from '@/editor/attachmentIds'
import { revokeCachedAttachmentUrl } from '@/editor/attachmentBlobCache'
import { useVault } from '@/vault/VaultContext'

type EditorPaneProps = {
  secretId: string | null
  onBack?: () => void
  showBack?: boolean
  onTrashed?: () => void
}

export function EditorPane({ secretId, onBack, showBack, onTrashed }: EditorPaneProps) {
  const {
    secrets,
    getEffectiveVersion,
    saveSecret,
    trashSecret,
    permanentlyDeleteSecret,
    addAttachment,
    getAttachmentBlob,
    listHistory,
  } = useVault()

  const secret = secretId ? secrets.find((s) => s.id === secretId) : null
  const liveVersion = secretId ? getEffectiveVersion(secretId) : null

  const [title, setTitle] = useState('')
  const [content, setContent] = useState<TiptapDocument | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [history, setHistory] = useState<SecretVersion[]>([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [trashing, setTrashing] = useState(false)
  const [uploadingFile, setUploadingFile] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  /** When set, editor shows this historical checkpoint read-only (no restore). */
  const [viewingVersion, setViewingVersion] = useState<SecretVersion | null>(null)

  const isTrashed = secret?.status === 'trashed'
  const isViewingHistory = viewingVersion !== null
  const displayTitle = isViewingHistory ? viewingVersion.title : title
  const displayContent = isViewingHistory ? viewingVersion.content : content
  const canEdit = !isViewingHistory && !isTrashed && editing

  // Load the current saved version into local editor state when the secret changes.
  useEffect(() => {
    if (!secret || !liveVersion) {
      setTitle('')
      setContent(null)
      setViewingVersion(null)
      setEditing(false)
      return
    }
    setTitle(liveVersion.title)
    setContent(liveVersion.content)
    setHistoryOpen(false)
    setViewingVersion(null)
    setEditing(false)
    // Reload only when switching secrets or the saved version changes (after Save).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secret?.id, liveVersion?.id])

  // Unsaved changes exist when the editor state differs from the saved version.
  const hasUnsavedChanges =
    canEdit &&
    secret != null &&
    liveVersion != null &&
    content != null &&
    (title !== liveVersion.title ||
      JSON.stringify(content) !== JSON.stringify(liveVersion.content))

  const handleSave = useCallback(async () => {
    if (!secret || !canEdit || !content) return
    setSaving(true)
    try {
      await saveSecret(secret.id, {
        title,
        content,
        attachmentIds: attachmentIdsFromDocument(content),
      })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }, [secret, canEdit, content, title, saveSecret])

  const openHistory = async () => {
    if (!secret) return
    setHistory(await listHistory(secret.id))
    setHistoryOpen(true)
  }

  const handleAttach = useCallback(
    async (file: File) => {
      if (!secret || !canEdit) return
      setUploadingFile(file.name)
      try {
        const attachment = await addAttachment(secret.id, file)
        setContent((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            content: [
              ...(prev.content ?? []),
              {
                type: 'attachment',
                attrs: {
                  attachmentId: attachment.id,
                  filename: attachment.filename,
                  mimeType: attachment.mimeType,
                  size: attachment.size,
                },
              },
            ],
          }
        })
      } catch (err) {
        window.alert(
          err instanceof Error
            ? err.message
            : 'Failed to attach file. Connect Google Drive when prompted on first sync.',
        )
      } finally {
        setUploadingFile(null)
      }
    },
    [secret, canEdit, addAttachment],
  )

  const handleRemoveAttachment = useCallback(
    (attachmentId: string) => {
      if (!secret || !canEdit) return
      revokeCachedAttachmentUrl(attachmentId)
      setContent((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          content: (prev.content ?? []).filter(
            (node) =>
              !(node.type === 'attachment' && node.attrs?.attachmentId === attachmentId),
          ),
        }
      })
    },
    [secret, canEdit],
  )

  const handleTrash = async () => {
    if (!secret) return
    if (
      !window.confirm(
        'Move this secret to trash? You can restore it from Trash or delete it permanently later.',
      )
    ) {
      return
    }
    setTrashing(true)
    try {
      await trashSecret(secret.id)
      onTrashed?.()
    } finally {
      setTrashing(false)
    }
  }

  const handleDeleteForever = async () => {
    if (!secret) return
    if (
      !window.confirm(
        'Permanently delete this secret, all versions, and unreferenced attachments?',
      )
    ) {
      return
    }
    setDeleting(true)
    try {
      await permanentlyDeleteSecret(secret.id)
      onTrashed?.()
    } finally {
      setDeleting(false)
    }
  }

  if (!secretId || !secret || !liveVersion || !displayContent) {
    return (
      <section className="flex h-full items-center justify-center bg-canvas px-6">
        <p className="text-sm text-muted">Select a secret to edit</p>
      </section>
    )
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas">
      <header className="flex shrink-0 items-center gap-2 border-b border-edge px-3 py-2">
        {showBack && (
          <button
            type="button"
            onClick={() => onBack?.()}
            className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </button>
        )}
        <input
          value={displayTitle}
          onChange={(e) => {
            if (canEdit) setTitle(e.target.value)
          }}
          readOnly={!canEdit}
          className="min-w-0 flex-1 bg-transparent font-display text-xl text-ink outline-none placeholder:text-muted read-only:text-muted"
          placeholder="Title"
        />
        {!isViewingHistory && !isTrashed && (
          <>
            {!editing ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-edge px-2.5 py-1.5 text-sm text-ink hover:bg-panel-hover"
                title="Edit"
              >
                <Pencil className="size-4" />
                Edit
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!hasUnsavedChanges || saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-sm text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
                title="Save"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {saving ? 'Saving…' : 'Save'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void openHistory()}
              className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
              title="History"
            >
              <History className="size-4" />
            </button>
          </>
        )}
        {isViewingHistory ? (
          <button
            type="button"
            onClick={() => setViewingVersion(null)}
            className="rounded-md bg-accent px-2.5 py-1.5 text-sm text-accent-fg hover:bg-accent-hover"
          >
            Back to current
          </button>
        ) : isTrashed ? (
          <button
            type="button"
            onClick={() => void handleDeleteForever()}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-danger hover:bg-panel-hover disabled:opacity-50"
          >
            {deleting && <Loader2 className="size-4 animate-spin" />}
            {deleting ? 'Deleting…' : 'Delete forever'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleTrash()}
            disabled={trashing}
            className="inline-flex items-center gap-1.5 rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink disabled:opacity-50"
            title="Move to trash"
          >
            {trashing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Trash2 className="size-4" />
            )}
          </button>
        )}
      </header>

      {isViewingHistory && (
        <div className="border-b border-edge bg-panel px-4 py-2 text-xs text-muted">
          Viewing version from {new Date(viewingVersion.createdAt).toLocaleString()} — read only
        </div>
      )}

      {!canEdit && !isViewingHistory && !isTrashed && (
        <div className="border-b border-edge bg-panel px-4 py-2 text-xs text-muted">
          Viewing — click Edit to make changes
        </div>
      )}

      {uploadingFile && (
        <div className="flex shrink-0 items-center gap-2 border-b border-edge bg-panel px-4 py-2 text-sm text-muted">
          <Loader2 className="size-4 animate-spin text-accent" />
          Uploading {uploadingFile}…
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <SecretEditor
            content={displayContent}
            onChange={(doc) => {
              if (canEdit) setContent(doc)
            }}
            onAttach={handleAttach}
            getAttachmentBlob={getAttachmentBlob}
            onRemoveAttachment={handleRemoveAttachment}
            readOnly={!canEdit}
            attaching={uploadingFile != null}
          />
        </div>
        {historyOpen && !isViewingHistory && (
          <aside className="w-64 shrink-0 overflow-y-auto border-l border-edge bg-panel p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-medium">History</h3>
              <button
                type="button"
                className="text-xs text-muted hover:text-ink"
                onClick={() => setHistoryOpen(false)}
              >
                Close
              </button>
            </div>
            <ul className="space-y-1">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="w-full rounded-md px-2 py-2 text-left text-sm hover:bg-panel-hover"
                    onClick={() => {
                      setViewingVersion(item)
                      setHistoryOpen(false)
                    }}
                  >
                    <div className="text-ink">{item.title}</div>
                    <div className="text-[11px] text-muted">
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </section>
  )
}
