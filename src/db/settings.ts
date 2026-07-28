import { createId, decodeJson, encodeJson } from '@/utils/id'
import type { AppSettings } from '@/models'
import type { StorageProvider } from '@/storage'

const SETTINGS_KEY = 'sync/settings'
const DEVICE_KEY = 'sync/device-id'

export async function getOrCreateDeviceId(storage: StorageProvider): Promise<string> {
  const existing = await storage.get(DEVICE_KEY)
  if (existing) return decodeJson<{ id: string }>(existing).id
  const id = createId()
  await storage.put(DEVICE_KEY, encodeJson({ id }))
  return id
}

export async function loadSettings(storage: StorageProvider): Promise<AppSettings> {
  const deviceId = await getOrCreateDeviceId(storage)
  const buf = await storage.get(SETTINGS_KEY)
  if (!buf) {
    return { driveEnabled: false, deviceId }
  }
  const parsed = decodeJson<Partial<AppSettings>>(buf)
  return {
    driveEnabled: Boolean(parsed.driveEnabled),
    deviceId,
  }
}

export async function saveSettings(
  storage: StorageProvider,
  settings: AppSettings,
): Promise<void> {
  await storage.put(SETTINGS_KEY, encodeJson(settings))
}
