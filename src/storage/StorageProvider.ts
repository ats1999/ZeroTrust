export interface StorageProvider {
  get(id: string): Promise<ArrayBuffer | null>
  put(id: string, data: ArrayBuffer): Promise<void>
  delete(id: string): Promise<void>
  list(prefix: string): Promise<string[]>
  /** Optional: invalidate any cached listing so the next read hits the source. */
  refresh?(): Promise<void>
}
