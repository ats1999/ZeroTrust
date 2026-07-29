import { useState, type FormEvent } from 'react'
import { Loader2, X } from 'lucide-react'
import { RECOVERY_CODE_COUNT } from '@/crypto'

type SecuritySettingsModalProps = {
  onClose: () => void
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>
  onRegenerateRecoveryCodes: (currentPassword: string) => Promise<string[]>
}

export function SecuritySettingsModal({
  onClose,
  onChangePassword,
  onRegenerateRecoveryCodes,
}: SecuritySettingsModalProps) {
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState(false)
  const [recoveryError, setRecoveryError] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [recoveryPassword, setRecoveryPassword] = useState('')

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordSuccess(false)
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match')
      return
    }
    setPasswordBusy(true)
    try {
      await onChangePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordSuccess(true)
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not change password')
    } finally {
      setPasswordBusy(false)
    }
  }

  const handleRegenerate = async (e: FormEvent) => {
    e.preventDefault()
    setRecoveryError(null)
    if (
      !window.confirm(
        `Generate ${RECOVERY_CODE_COUNT} new recovery codes? All previous recovery codes will stop working immediately.`,
      )
    ) {
      return
    }
    setRecoveryBusy(true)
    try {
      await onRegenerateRecoveryCodes(recoveryPassword)
      setRecoveryPassword('')
      onClose()
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Could not regenerate codes')
    } finally {
      setRecoveryBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-edge bg-surface p-6 shadow-lg">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-ink">Security</h2>
            <p className="mt-1 text-sm text-muted">Manage your master password and recovery codes.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted hover:bg-panel-hover hover:text-ink"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3 border-b border-edge pb-6">
          <h3 className="text-sm font-medium text-ink">Change master password</h3>
          <label className="block text-sm">
            <span className="text-muted">Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-panel px-3 py-2 text-ink outline-none focus:border-accent"
            />
          </label>
          <label className="block text-sm">
            <span className="text-muted">New password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-panel px-3 py-2 text-ink outline-none focus:border-accent"
            />
          </label>
          <label className="block text-sm">
            <span className="text-muted">Confirm new password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-panel px-3 py-2 text-ink outline-none focus:border-accent"
            />
          </label>
          {passwordError && <p className="text-sm text-danger">{passwordError}</p>}
          {passwordSuccess && (
            <p className="text-sm text-accent">Master password updated successfully.</p>
          )}
          <button
            type="submit"
            disabled={passwordBusy || !currentPassword || !newPassword}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-3 py-2 text-sm text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {passwordBusy && <Loader2 className="size-4 animate-spin" />}
            {passwordBusy ? 'Updating…' : 'Update password'}
          </button>
        </form>

        <form onSubmit={(e) => void handleRegenerate(e)} className="mt-6 space-y-3">
          <h3 className="text-sm font-medium text-ink">Recovery codes</h3>
          <p className="text-sm text-muted">
            Generate {RECOVERY_CODE_COUNT} new recovery codes if you lost yours or want fresh ones.
            Each code unlocks the vault without your master password.
          </p>
          <label className="block text-sm">
            <span className="text-muted">Current master password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={recoveryPassword}
              onChange={(e) => setRecoveryPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-panel px-3 py-2 text-ink outline-none focus:border-accent"
            />
          </label>
          {recoveryError && <p className="text-sm text-danger">{recoveryError}</p>}
          <button
            type="submit"
            disabled={recoveryBusy || !recoveryPassword}
            className="inline-flex items-center gap-2 rounded-md border border-edge px-3 py-2 text-sm text-ink hover:bg-panel-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {recoveryBusy && <Loader2 className="size-4 animate-spin" />}
            {recoveryBusy ? 'Generating…' : `Generate ${RECOVERY_CODE_COUNT} new recovery codes`}
          </button>
        </form>
      </div>
    </div>
  )
}
