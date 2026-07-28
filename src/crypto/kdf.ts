import { argon2id } from 'hash-wasm'
import { DEFAULT_KDF, type KdfParams, type VaultKeyBytes } from './types'
import { bytesToBase64, base64ToBytes, randomBytes } from './bytes'

export async function deriveKek(password: string, kdf: KdfParams): Promise<VaultKeyBytes> {
  const salt = base64ToBytes(kdf.salt)
  const hash = await argon2id({
    password,
    salt,
    parallelism: kdf.parallelism,
    iterations: kdf.iterations,
    memorySize: kdf.memorySize,
    hashLength: kdf.hashLength,
    outputType: 'binary',
  })
  return new Uint8Array(hash)
}

export function createKdfParams(): KdfParams {
  return {
    ...DEFAULT_KDF,
    salt: bytesToBase64(randomBytes(16)),
  }
}
