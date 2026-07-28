import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'

type LockScreenProps = {
  mode: 'create' | 'unlock'
  vaultName?: string
  busy?: boolean
  error?: string | null
  onSubmit: (password: string, vaultName?: string) => Promise<void>
  onReset?: () => Promise<void>
}

export function LockScreen({
  mode,
  vaultName,
  busy,
  error,
  onSubmit,
  onReset,
}: LockScreenProps) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [name, setName] = useState(vaultName ?? 'Vault')
  const [localError, setLocalError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLocalError(null)
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters')
      return
    }
    if (mode === 'create' && password !== confirm) {
      setLocalError('Passwords do not match')
      return
    }
    try {
      await onSubmit(password, name)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unlock failed')
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-6">
      <div className="w-full max-w-md">
        <h1 className="font-display text-4xl tracking-tight text-accent">ZeroTrust</h1>
        <p className="mt-2 text-sm text-muted">
          {mode === 'create'
            ? 'Create your encrypted personal vault. Your master password never leaves this device.'
            : 'Enter your master password to unlock.'}
        </p>
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 space-y-4">
          {mode === 'create' && (
            <label className="block text-sm">
              <span className="text-muted">Vault name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-edge bg-surface px-3 py-2 text-ink outline-none focus:border-accent"
              />
            </label>
          )}
          <label className="block text-sm">
            <span className="text-muted">Master password</span>
            <input
              type="password"
              autoFocus
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-surface px-3 py-2 text-ink outline-none focus:border-accent"
            />
          </label>
          {mode === 'create' && (
            <label className="block text-sm">
              <span className="text-muted">Confirm password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1 w-full rounded-md border border-edge bg-surface px-3 py-2 text-ink outline-none focus:border-accent"
              />
            </label>
          )}
          {(localError || error) && (
            <p className="text-sm text-danger">{localError || error}</p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy
              ? mode === 'create'
                ? 'Creating vault…'
                : 'Unlocking…'
              : mode === 'create'
                ? 'Create vault'
                : 'Unlock'}
          </button>
        </form>
        {onReset && mode === 'unlock' && (
          <button
            type="button"
            disabled={busy}
            className="mt-4 w-full text-center text-xs text-muted underline hover:text-ink"
            onClick={() => {
              if (
                window.confirm(
                  'Delete all local vault data on this device? This cannot be undone.',
                )
              ) {
                void onReset()
              }
            }}
          >
            Reset local vault…
          </button>
        )}
      </div>
    </div>
  )
}
