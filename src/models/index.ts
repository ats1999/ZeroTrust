import type { VaultCryptoHeader } from '@/crypto'

/** TipTap JSON document. */
export type TiptapDocument = {
  type: 'doc'
  content?: TiptapNode[]
}

export type TiptapNode = {
  type: string
  attrs?: Record<string, unknown>
  content?: TiptapNode[]
  marks?: { type: string; attrs?: Record<string, unknown> }[]
  text?: string
}

export type SecretStatus = 'active' | 'trashed'

export interface Vault {
  id: string
  name: string
  formatVersion: number
  crypto: VaultCryptoHeader
  createdAt: number
  updatedAt: number
}

export interface Folder {
  id: string
  name: string
  parentId: string | null
  createdAt: number
  updatedAt: number
  revisionId: string
  deviceId: string
}

export interface Secret {
  id: string
  folderId: string
  currentVersionId: string
  status: SecretStatus
  createdAt: number
  updatedAt: number
  revisionId: string
  deviceId: string
}

export interface SecretVersion {
  id: string
  secretId: string
  title: string
  content: TiptapDocument
  attachmentIds: string[]
  createdAt: number
  /** Working copies are mutable; checkpoints are immutable. */
  kind: 'working' | 'checkpoint'
}

export interface Attachment {
  id: string
  filename: string
  mimeType: string
  size: number
  createdAt: number
}

export interface AppSettings {
  driveEnabled: boolean
  deviceId: string
}

export interface SyncConflict {
  objectId: string
  objectType: 'secret' | 'folder'
  label: string
  localRevisionId: string
  remoteRevisionId: string
  localUpdatedAt: number
  remoteUpdatedAt: number
}

export function emptyDocument(paragraphText = ''): TiptapDocument {
  if (!paragraphText) {
    return { type: 'doc', content: [{ type: 'paragraph' }] }
  }
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: paragraphText }],
      },
    ],
  }
}

export function documentToPlainText(doc: TiptapDocument): string {
  const parts: string[] = []
  const walk = (nodes: TiptapNode[] | undefined) => {
    if (!nodes) return
    for (const node of nodes) {
      if (node.type === 'text' && node.text) parts.push(node.text)
      if (node.type === 'attachment' && node.attrs?.filename) {
        parts.push(String(node.attrs.filename))
      }
      walk(node.content)
      if (node.type === 'paragraph' || node.type === 'heading') parts.push('\n')
    }
  }
  walk(doc.content)
  return parts.join('').replace(/\n+$/, '')
}

export function plainTextToDocument(text: string): TiptapDocument {
  const lines = text.split('\n')
  return {
    type: 'doc',
    content: lines.map((line) =>
      line
        ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
        : { type: 'paragraph' },
    ),
  }
}
