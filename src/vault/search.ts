import type { Folder, Secret, SecretVersion, Attachment } from '@/models'
import { documentToPlainText } from '@/models'
import { folderLabel } from './folderTree'

export type SearchHit = {
  secretId: string
  title: string
  folderId: string
  folderLabel: string
  snippet: string
}

export function searchVault(args: {
  query: string
  folders: Folder[]
  secrets: Secret[]
  versions: Record<string, SecretVersion>
  attachments: Record<string, Attachment>
}): SearchHit[] {
  const q = args.query.trim().toLowerCase()
  if (!q) return []

  const hits: SearchHit[] = []
  for (const secret of args.secrets) {
    if (secret.status !== 'active') continue
    const version = args.versions[secret.currentVersionId]
    if (!version) continue
    const folder = args.folders.find((f) => f.id === secret.folderId)
    const folderLabelText = folder ? folderLabel(args.folders, folder.id) : ''
    const attachmentNames = version.attachmentIds
      .map((id) => args.attachments[id]?.filename ?? '')
      .join(' ')
    const haystack = [
      version.title,
      documentToPlainText(version.content),
      attachmentNames,
      folderLabelText,
    ]
      .join('\n')
      .toLowerCase()
    if (!haystack.includes(q)) continue
    const plain = documentToPlainText(version.content)
    const idx = plain.toLowerCase().indexOf(q)
    const snippet =
      idx >= 0
        ? plain.slice(Math.max(0, idx - 24), idx + q.length + 40).trim()
        : plain.slice(0, 80)
    hits.push({
      secretId: secret.id,
      title: version.title,
      folderId: secret.folderId,
      folderLabel: folderLabelText,
      snippet,
    })
  }
  return hits.sort((a, b) => a.title.localeCompare(b.title))
}
