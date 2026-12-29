import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import OwnerDashboard from './components/owner/OwnerDashboard'
import { isOwnerSubdomainHost } from './components/owner/ownerUtils'
import { OfflineStatusBar } from './components/OfflineStatusBar'
import './index.css'

// Register Offline-First Service Worker (caches app shell & static assets for offline use)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[Méra OS] Service Worker registration skipped:', err)
    })
  })
}

const isOwner = isOwnerSubdomainHost()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isOwner ? <OwnerDashboard /> : <App />}
    <OfflineStatusBar />
  </React.StrictMode>
)
