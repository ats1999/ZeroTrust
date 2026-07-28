import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, Trash2, RotateCcw, History, Save } from 'lucide-react'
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
    restoreSecret,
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
  /** When set, editor shows this historical checkpoint read-only (no restore). */
  const [viewingVersion, setViewingVersion] = useState<SecretVersion | null>(null)

  const isViewingHistory = viewingVersion !== null
  const displayTitle = isViewingHistory ? viewingVersion.title : title
  const displayContent = isViewingHistory ? viewingVersion.content : content

  // Load the current saved version into local editor state when the secret changes.
  useEffect(() => {
    if (!secret || !liveVersion) {
      setTitle('')
      setContent(null)
      setViewingVersion(null)
      return
    }
    setTitle(liveVersion.title)
    setContent(liveVersion.content)
    setHistoryOpen(false)
    setViewingVersion(null)
    // Reload only when switching secrets or the saved version changes (after Save).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secret?.id, liveVersion?.id])

  // Unsaved changes exist when the editor state differs from the saved version.
  const hasUnsavedChanges =
    !isViewingHistory &&
    secret != null &&
    secret.status !== 'trashed' &&
    liveVersion != null &&
    content != null &&
    (title !== liveVersion.title ||
      JSON.stringify(content) !== JSON.stringify(liveVersion.content))

  const handleSave = useCallback(async () => {
    if (!secret || isViewingHistory || !content) return
    setSaving(true)
    try {
      await saveSecret(secret.id, {
        title,
        content,
        attachmentIds: attachmentIdsFromDocument(content),
      })
    } finally {
      setSaving(false)
    }
  }, [secret, isViewingHistory, content, title, saveSecret])

  const openHistory = async () => {
    if (!secret) return
    setHistory(await listHistory(secret.id))
    setHistoryOpen(true)
  }

  const handleAttach = useCallback(
    async (file: File) => {
      if (!secret || isViewingHistory) return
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
    },
    [secret, isViewingHistory, addAttachment],
  )

  const handleRemoveAttachment = useCallback(
    (attachmentId: string) => {
      if (!secret || isViewingHistory) return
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
    [secret, isViewingHistory],
  )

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
            if (!isViewingHistory) setTitle(e.target.value)
          }}
          readOnly={isViewingHistory}
          className="min-w-0 flex-1 bg-transparent font-display text-xl text-ink outline-none placeholder:text-muted read-only:text-muted"
          placeholder="Title"
        />
        {!isViewingHistory && secret.status !== 'trashed' && (
          <>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!hasUnsavedChanges || saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-sm text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              title="Save"
            >
              <Save className="size-4" />
              Save
            </button>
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
        ) : secret.status === 'trashed' ? (
          <>
            <button
              type="button"
              onClick={() => void restoreSecret(secret.id)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-ink hover:bg-panel-hover"
            >
              <RotateCcw className="size-4" />
              Restore
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Permanently delete this secret, all versions, and unreferenced attachments?',
                  )
                ) {
                  void permanentlyDeleteSecret(secret.id).then(() => onTrashed?.())
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-danger hover:bg-panel-hover"
            >
              Delete forever
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void trashSecret(secret.id).then(() => onTrashed?.())}
            className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
            title="Move to trash"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </header>

      {isViewingHistory && (
        <div className="border-b border-edge bg-panel px-4 py-2 text-xs text-muted">
          Viewing version from {new Date(viewingVersion.createdAt).toLocaleString()} — read only
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <SecretEditor
            content={displayContent}
            onChange={(doc) => {
              if (!isViewingHistory) setContent(doc)
            }}
            onAttach={handleAttach}
            getAttachmentBlob={getAttachmentBlob}
            onRemoveAttachment={handleRemoveAttachment}
            readOnly={isViewingHistory || secret.status === 'trashed'}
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
