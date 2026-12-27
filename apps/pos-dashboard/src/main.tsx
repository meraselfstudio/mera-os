import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import OwnerDashboard from './components/owner/OwnerDashboard'
import { isOwnerSubdomainHost } from './components/owner/ownerUtils'
import './index.css'

const isOwner = isOwnerSubdomainHost()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isOwner ? <OwnerDashboard /> : <App />}
  </React.StrictMode>
)
