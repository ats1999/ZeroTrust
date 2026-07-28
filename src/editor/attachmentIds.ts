import type { TiptapDocument, TiptapNode } from '@/models'

export function attachmentIdsFromDocument(doc: TiptapDocument): string[] {
  const ids: string[] = []
  const walk = (nodes: TiptapNode[] | undefined) => {
    if (!nodes) return
    for (const node of nodes) {
      if (node.type === 'attachment' && typeof node.attrs?.attachmentId === 'string') {
        ids.push(node.attrs.attachmentId)
      }
      walk(node.content)
    }
  }
  walk(doc.content)
  return [...new Set(ids)]
}
