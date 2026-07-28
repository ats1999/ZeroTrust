const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length)
  crypto.getRandomValues(out)
  return out
}

/** Ensure a Uint8Array backed by a plain ArrayBuffer for Web Crypto. */
export function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(bytes.length)
  out.set(bytes)
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

export function utf8Encode(value: string): Uint8Array {
  return textEncoder.encode(value)
}

export function utf8Decode(bytes: Uint8Array): string {
  return textDecoder.decode(bytes)
}

export function bufferToBytes(buffer: ArrayBuffer): Uint8Array {
  return new Uint8Array(buffer)
}

export function bytesToBuffer(bytes: Uint8Array): ArrayBuffer {
  return copyBytes(bytes).buffer
}
