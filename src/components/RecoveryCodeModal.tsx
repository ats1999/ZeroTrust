import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { RECOVERY_CODE_COUNT } from '@/crypto'

type RecoveryCodeModalProps = {
  recoveryCodes: string[]
  onConfirm: () => void
  /** Shown when codes were regenerated from settings rather than at vault creation. */
  regenerated?: boolean
}

export function RecoveryCodeModal({ recoveryCodes, onConfirm, regenerated }: RecoveryCodeModalProps) {
  const [copied, setCopied] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)

  const allCodesText = recoveryCodes.join('\n')

  const handleCopyAll = async () => {
    await navigator.clipboard.writeText(allCodesText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-lg border border-edge bg-surface p-6 shadow-lg">
        <h2 className="font-display text-xl text-ink">
          {regenerated ? 'Save your new recovery codes' : 'Save your recovery codes'}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {regenerated
            ? `Your previous recovery codes no longer work. Store these ${RECOVERY_CODE_COUNT} new codes somewhere safe.`
            : `You have ${RECOVERY_CODE_COUNT} recovery codes. Store them somewhere safe — each one can unlock your vault if you forget your master password. They will not be shown again.`}
        </p>
        <ol className="mt-4 space-y-2">
          {recoveryCodes.map((code, index) => (
            <li
              key={code}
              className="flex items-center gap-2 rounded-md border border-edge bg-panel px-3 py-2"
            >
              <span className="w-5 shrink-0 text-xs text-muted">{index + 1}.</span>
              <code className="flex-1 font-mono text-sm tracking-wider text-ink">{code}</code>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => void handleCopyAll()}
          className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted underline hover:text-ink"
        >
          {copied ? <Check className="size-4 text-accent" /> : <Copy className="size-4" />}
          {copied ? 'Copied all codes' : 'Copy all codes'}
        </button>
        <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5"
          />
          <span className="text-muted">I have saved all {RECOVERY_CODE_COUNT} recovery codes</span>
        </label>
        <button
          type="button"
          disabled={!acknowledged}
          onClick={onConfirm}
          className="mt-4 w-full rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          Continue to vault
        </button>
      </div>
    </div>
  )
}
