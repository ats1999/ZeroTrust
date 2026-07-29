const REPO_URL = 'https://github.com/ats1999/ZeroTrust'

export function GitHubLink({ className = '' }: { className?: string }) {
  return (
    <a
      href={REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`text-xs text-muted underline hover:text-ink ${className}`}
    >
      View source on GitHub
    </a>
  )
}
