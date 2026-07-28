import { createContext, useContext } from 'react'

export type AttachmentActions = {
  getBlob: (attachmentId: string) => Promise<ArrayBuffer | null>
  onRemove: (attachmentId: string) => void
  readOnly: boolean
}

export const AttachmentContext = createContext<AttachmentActions | null>(null)

export function useAttachmentActions(): AttachmentActions {
  const ctx = useContext(AttachmentContext)
  if (!ctx) {
    return {
      getBlob: async () => null,
      onRemove: () => undefined,
      readOnly: true,
    }
  }
  return ctx
}
