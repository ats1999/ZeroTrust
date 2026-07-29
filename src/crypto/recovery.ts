import { randomBytes, bytesToBase64 } from './bytes'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Every vault gets exactly this many recovery codes at creation. */
export const RECOVERY_CODE_COUNT = 5

/** Generates a human-readable recovery code (e.g. ABCD-EFGH-IJKL-MNOP). */
export function generateRecoveryCode(): string {
  const raw = randomBytes(16)
  const chars: string[] = []
  for (let i = 0; i < 16; i++) {
    chars.push(ALPHABET[raw[i]! % ALPHABET.length]!)
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase()
}

export function isValidRecoveryCodeFormat(code: string): boolean {
  const normalized = normalizeRecoveryCode(code)
  return /^[A-Z2-9]{16}$/.test(normalized)
}

/** For tests — deterministic encoding helper. */
export function recoveryCodeFromBytes(bytes: Uint8Array): string {
  const b64 = bytesToBase64(bytes.slice(0, 16)).replace(/[^A-Z2-9]/gi, 'X').toUpperCase()
  const padded = (b64 + 'AAAAAAAAAAAAAAAA').slice(0, 16)
  return `${padded.slice(0, 4)}-${padded.slice(4, 8)}-${padded.slice(8, 12)}-${padded.slice(12, 16)}`
}
