const urlByAttachmentId = new Map<string, string>()
const inflight = new Map<string, Promise<string>>()

export async function getOrCreateAttachmentObjectUrl(
  attachmentId: string,
  mimeType: string,
  getBlob: (id: string) => Promise<ArrayBuffer | null>,
): Promise<string> {
  const cached = urlByAttachmentId.get(attachmentId)
  if (cached) return cached

  const pending = inflight.get(attachmentId)
  if (pending) return pending

  const load = (async () => {
    const buf = await getBlob(attachmentId)
    if (!buf) throw new Error('Attachment not found')
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(buf)], {
        type: mimeType || 'application/octet-stream',
      }),
    )
    urlByAttachmentId.set(attachmentId, url)
    inflight.delete(attachmentId)
    return url
  })().catch((err) => {
    inflight.delete(attachmentId)
    throw err
  })

  inflight.set(attachmentId, load)
  return load
}

export function revokeAttachmentObjectUrl(attachmentId: string): void {
  const url = urlByAttachmentId.get(attachmentId)
  if (!url) return
  URL.revokeObjectURL(url)
  urlByAttachmentId.delete(attachmentId)
  inflight.delete(attachmentId)
}

export function clearAttachmentObjectUrlCache(): void {
  for (const url of urlByAttachmentId.values()) {
    URL.revokeObjectURL(url)
  }
  urlByAttachmentId.clear()
  inflight.clear()
}
