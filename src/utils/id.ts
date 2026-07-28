export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function now(): number {
  return Date.now()
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export function encodeJson(value: unknown): ArrayBuffer {
  return textEncoder.encode(JSON.stringify(value)).buffer
}

export function decodeJson<T>(buffer: ArrayBuffer): T {
  return JSON.parse(textDecoder.decode(buffer)) as T
}
