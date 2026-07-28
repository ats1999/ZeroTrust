import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { FolderPane } from '@/components/FolderPane'
import { SecretListPane } from '@/components/SecretListPane'
import { EditorPane } from '@/components/EditorPane'
import { useIsDesktop } from '@/utils/useIsDesktop'
import { useVault } from '@/vault/VaultContext'

export function VaultPage() {
  const isDesktop = useIsDesktop()
  const { ready, error, folders } = useVault()
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams<{ folderId?: string; secretId?: string }>()
  const [search, setSearch] = useSearchParams()

  const trashMode =
    location.pathname.startsWith('/trash') || search.get('view') === 'trash'
  const folderId = trashMode ? null : (params.folderId ?? search.get('folder'))
  const secretId = params.secretId ?? search.get('secret')

  if (error) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-6">
        <p className="text-sm text-danger">{error}</p>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <p className="font-display text-2xl text-accent">ZeroTrust</p>
      </div>
    )
  }

  if (folderId && folderId !== 'trash' && !folders.some((f) => f.id === folderId)) {
    return <Navigate to="/" replace />
  }

  const selectFolder = (id: string) => {
    if (isDesktop) {
      setSearch({ folder: id })
    } else {
      navigate(`/folders/${id}`)
    }
  }

  const selectTrash = () => {
    if (isDesktop) {
      setSearch({ view: 'trash' })
    } else {
      navigate('/trash')
    }
  }

  const selectSecret = (id: string) => {
    if (isDesktop) {
      const next = new URLSearchParams(search)
      next.set('secret', id)
      if (trashMode) next.set('view', 'trash')
      else if (folderId) next.set('folder', folderId)
      setSearch(next)
    } else if (trashMode) {
      navigate(`/trash/secrets/${id}`)
    } else if (folderId) {
      navigate(`/folders/${folderId}/secrets/${id}`)
    }
  }

  if (isDesktop) {
    return (
      <div className="grid h-dvh grid-cols-[240px_280px_1fr] overflow-hidden bg-canvas [&>*]:min-h-0 [&>*]:overflow-hidden">
        <FolderPane
          selectedFolderId={folderId}
          trashSelected={trashMode}
          onSelectFolder={selectFolder}
          onSelectTrash={selectTrash}
          onFolderDeleted={() => {
            if (isDesktop) setSearch({})
            else navigate('/')
          }}
          onSelectSecret={(id, folder) => {
            if (isDesktop) {
              setSearch({ folder, secret: id })
            } else {
              navigate(`/folders/${folder}/secrets/${id}`)
            }
          }}
        />
        <SecretListPane
          folderId={folderId}
          trashMode={trashMode}
          selectedSecretId={secretId}
          onSelectSecret={selectSecret}
        />
        <EditorPane
          secretId={secretId}
          onTrashed={() => {
            const next = new URLSearchParams(search)
            next.delete('secret')
            setSearch(next)
          }}
        />
      </div>
    )
  }

  // Mobile: route-driven full screens
  if (secretId) {
    return (
      <div className="h-dvh overflow-hidden">
        <EditorPane
          secretId={secretId}
          showBack
          onBack={() => {
            if (trashMode) navigate('/trash')
            else if (folderId) navigate(`/folders/${folderId}`)
            else navigate('/')
          }}
          onTrashed={() => {
            if (trashMode) navigate('/trash')
            else if (folderId) navigate(`/folders/${folderId}`)
            else navigate('/')
          }}
        />
      </div>
    )
  }

  if (trashMode || folderId) {
    return (
      <div className="h-dvh overflow-hidden">
        <SecretListPane
          folderId={folderId}
          trashMode={trashMode}
          selectedSecretId={null}
          onSelectSecret={selectSecret}
          showBack
          onBack={() => navigate('/')}
        />
      </div>
    )
  }

  return (
    <div className="h-dvh overflow-hidden">
      <FolderPane
        selectedFolderId={null}
        trashSelected={false}
        onSelectFolder={selectFolder}
        onSelectTrash={selectTrash}
        onSelectSecret={(id, folder) => navigate(`/folders/${folder}/secrets/${id}`)}
        onFolderDeleted={() => navigate('/')}
      />
    </div>
  )
}
