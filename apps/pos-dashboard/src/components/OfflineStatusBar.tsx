import React, { useEffect, useState } from 'react'
import { CheckCircle2, CloudOff, RefreshCw, UploadCloud } from 'lucide-react'
import {
  getOfflineStatus,
  subscribeOfflineStatus,
  syncOfflineQueue,
  type OfflineStatusSnapshot,
} from '@mera/supabase'

export const OfflineStatusBar: React.FC = () => {
  const [status, setStatus] = useState<OfflineStatusSnapshot>(() => getOfflineStatus())
  const [syncedBanner, setSyncedBanner] = useState<number | null>(null)

  useEffect(() => {
    const unsub = subscribeOfflineStatus(setStatus)
    const onSynced = (ev: Event) => {
      const count = (ev as CustomEvent<{ syncedCount?: number }>).detail?.syncedCount || 0
      if (count > 0) {
        setSyncedBanner(count)
        window.setTimeout(() => {
          setSyncedBanner((cur) => (cur === count ? null : cur))
        }, 4000)
      }
    }
    window.addEventListener('mera-offline-synced', onSynced)
    return () => {
      unsub()
      window.removeEventListener('mera-offline-synced', onSynced)
    }
  }, [])

  const showBanner = !status.isOnline || status.pendingCount > 0 || status.syncing || syncedBanner !== null
  if (!showBanner) return null

  const isOffline = !status.isOnline
  const isSyncing = status.syncing
  const isDoneToast = status.isOnline && status.pendingCount === 0 && !isSyncing && syncedBanner !== null

  const bg = isOffline
    ? 'rgba(38, 24, 21, 0.95)'
    : isDoneToast
    ? 'rgba(6, 78, 59, 0.95)'
    : 'rgba(30, 41, 59, 0.95)'
  const border = isOffline
    ? 'rgba(245, 158, 11, 0.55)'
    : isDoneToast
    ? 'rgba(16, 185, 129, 0.55)'
    : 'rgba(96, 165, 250, 0.55)'

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 14,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9998,
        background: bg,
        color: '#FAF6F0',
        border: `1px solid ${border}`,
        borderRadius: 999,
        padding: '7px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 12,
        fontWeight: 700,
        boxShadow: '0 10px 28px rgba(0,0,0,0.38)',
        backdropFilter: 'blur(8px)',
        maxWidth: '92vw',
        whiteSpace: 'nowrap',
      }}
    >
      {isOffline ? (
        <>
          <CloudOff size={14} color="#FBBF24" style={{ flexShrink: 0 }} />
          <span>
            Mode Offline
            {status.pendingCount > 0
              ? ` · ${status.pendingCount} data menunggu sinkron`
              : ' · Data tersimpan lokal'}
          </span>
        </>
      ) : isSyncing ? (
        <>
          <RefreshCw size={14} color="#93C5FD" className="spin" style={{ flexShrink: 0 }} />
          <span>Menyinkronkan {status.pendingCount} data ke server…</span>
        </>
      ) : status.pendingCount > 0 ? (
        <>
          <UploadCloud size={14} color="#93C5FD" style={{ flexShrink: 0 }} />
          <span>{status.pendingCount} data offline siap disinkron</span>
          <button
            type="button"
            onClick={() => void syncOfflineQueue()}
            style={{
              marginLeft: 4,
              padding: '3px 9px',
              borderRadius: 999,
              border: 'none',
              background: '#2563EB',
              color: '#FFF',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sinkron
          </button>
        </>
      ) : (
        <>
          <CheckCircle2 size={14} color="#34D399" style={{ flexShrink: 0 }} />
          <span>{syncedBanner} perubahan offline berhasil disinkronkan</span>
        </>
      )}
    </div>
  )
}
