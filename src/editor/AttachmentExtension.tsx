import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Paperclip, X, Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAttachmentActions } from './AttachmentContext'
import { getCachedAttachmentUrl, revokeCachedAttachmentUrl } from './attachmentBlobCache'

function AttachmentView({ node, deleteNode }: NodeViewProps) {
  const { attachmentId, filename, mimeType, size } = node.attrs as {
    filename: string
    mimeType: string
    size: number
    attachmentId: string
  }
  const { getBlob, onRemove, readOnly } = useAttachmentActions()
  const getBlobRef = useRef(getBlob)
  getBlobRef.current = getBlob

  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setError(null)
    ;(async () => {
      try {
        const url = await getCachedAttachmentUrl(
          attachmentId,
          mimeType,
          (id) => getBlobRef.current(id),
        )
        if (cancelled) return
        if (!url) {
          setError('Could not load attachment')
          setObjectUrl(null)
          return
        }
        setObjectUrl(url)
      } catch {
        if (!cancelled) {
          setError('Could not load attachment')
          setObjectUrl(null)
        }
      }
    })()
    return () => {
      cancelled = true
      // Keep cached URL — do not revoke on unmount (autosave remounts the node view).
    }
  }, [attachmentId, mimeType])

  const isImage = mimeType.startsWith('image/')
  const isPdf = mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')

  const handleRemove = () => {
    revokeCachedAttachmentUrl(attachmentId)
    deleteNode()
    onRemove(attachmentId)
  }

  return (
    <NodeViewWrapper className="my-3" data-drag-handle>
      <div
        className="overflow-hidden rounded-md border border-edge bg-panel"
        contentEditable={false}
      >
        <div className="flex items-center gap-2 border-b border-edge px-3 py-2 text-sm">
          <Paperclip className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate font-medium text-ink">{filename}</span>
          <span className="shrink-0 text-xs text-muted">{formatSize(size)}</span>
          {objectUrl && (
            <a
              href={objectUrl}
              download={filename}
              title="Download"
              aria-label={`Download ${filename}`}
              className="rounded p-1 text-muted hover:bg-panel-hover hover:text-ink"
            >
              <Download className="size-4" />
            </a>
          )}
          {!readOnly && (
            <button
              type="button"
              title="Remove attachment"
              aria-label="Remove attachment"
              onClick={handleRemove}
              className="rounded p-1 text-muted hover:bg-panel-hover hover:text-danger"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="bg-canvas p-2">
          {error && <p className="px-2 py-4 text-center text-sm text-danger">{error}</p>}
          {!error && !objectUrl && (
            <p className="px-2 py-6 text-center text-sm text-muted">Loading…</p>
          )}
          {objectUrl && isImage && (
            <img
              src={objectUrl}
              alt={filename}
              className="mx-auto max-h-[420px] max-w-full rounded object-contain"
            />
          )}
          {objectUrl && isPdf && (
            <iframe
              title={filename}
              src={objectUrl}
              className="h-[480px] w-full rounded border border-edge bg-white"
            />
          )}
          {objectUrl && !isImage && !isPdf && (
            <p className="px-2 py-4 text-center text-sm text-muted">
              Preview not available — use Download
            </p>
          )}
        </div>
      </div>
    </NodeViewWrapper>
  )
}

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export const AttachmentExtension = Node.create({
  name: 'attachment',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      attachmentId: { default: null },
      filename: { default: 'file' },
      mimeType: { default: 'application/octet-stream' },
      size: { default: 0 },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-attachment]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-attachment': '' })]
  },
  addNodeView() {
    return ReactNodeViewRenderer(AttachmentView)
  },
})
