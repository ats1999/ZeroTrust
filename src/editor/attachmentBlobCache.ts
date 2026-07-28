/** Stable object URLs so attachment previews survive autosave re-renders. */
const urls = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()

export async function getCachedAttachmentUrl(
  attachmentId: string,
  mimeType: string,
  getBlob: (id: string) => Promise<ArrayBuffer | null>,
): Promise<string | null> {
  const cached = urls.get(attachmentId)
  if (cached) return cached

  const pending = inflight.get(attachmentId)
  if (pending) return pending

  const load = (async () => {
    const buf = await getBlob(attachmentId)
    if (!buf) return null
    const blob = new Blob([new Uint8Array(buf)], {
      type: mimeType || 'application/octet-stream',
    })
    const url = URL.createObjectURL(blob)
    urls.set(attachmentId, url)
    return url
  })().finally(() => {
    inflight.delete(attachmentId)
  })

  inflight.set(attachmentId, load)
  return load
}

export function revokeCachedAttachmentUrl(attachmentId: string): void {
  const url = urls.get(attachmentId)
  if (!url) return
  URL.revokeObjectURL(url)
  urls.delete(attachmentId)
}

export function clearAttachmentUrlCache(): void {
  for (const url of urls.values()) URL.revokeObjectURL(url)
  urls.clear()
  inflight.clear()
}
