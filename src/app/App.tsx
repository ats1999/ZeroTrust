import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { VaultProvider } from '@/vault/VaultContext'
import { VaultPage } from '@/pages/VaultPage'

export function App() {
  return (
    <VaultProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<VaultPage />} />
          <Route path="/trash" element={<VaultPage />} />
          <Route path="/trash/secrets/:secretId" element={<VaultPage />} />
          <Route path="/folders/:folderId" element={<VaultPage />} />
          <Route path="/folders/:folderId/secrets/:secretId" element={<VaultPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </VaultProvider>
  )
}
