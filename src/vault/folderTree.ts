import type { Folder } from '@/models'

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/** Flat one-level folder list (no nesting). */
export function listFolders(folders: Folder[]): Folder[] {
  return sortByName(folders)
}

export function folderLabel(folders: Folder[], folderId: string): string {
  return folders.find((f) => f.id === folderId)?.name ?? ''
}
