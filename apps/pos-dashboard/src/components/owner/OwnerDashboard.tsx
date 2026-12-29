import React, { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Banknote,
  Delete,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Settings,
  Sun,
  Users,
} from 'lucide-react'
import MembersBoard from '../MembersBoard'
import { CafeFinanceView } from '../cafe/CafeFinanceView'
import { OwnerOverviewView } from './OwnerOverviewView'
import { OwnerPayrollView } from './OwnerPayrollView'
import { OwnerSettingsView } from './OwnerSettingsView'
import { OwnerStudioFinanceView } from './OwnerStudioFinanceView'
import { sha256Hex } from './ownerUtils'
import './ownerDashboard.css'

type OwnerTab = 'overview' | 'finance' | 'attendance' | 'members' | 'settings'
type FinanceSubTab = 'studio_finance' | 'hause_finance'
type AttendanceSubTab = 'payroll' | 'live_board'

const OWNER_PIN_LENGTH = 4
const OWNER_AUTH_STORAGE_KEY = 'mera_owner_auth_v1'

const NAV_ITEMS: Array<{ key: OwnerTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { key: 'overview', label: 'Business Overview', shortLabel: 'Overview', icon: <LayoutDashboard size={18} /> },
  { key: 'finance', label: 'Finance & Expenses', shortLabel: 'Finance', icon: <Banknote size={18} /> },
  { key: 'attendance', label: 'Crew Management', shortLabel: 'Crew', icon: <Users size={18} /> },
  { key: 'members', label: 'Members (MPC)', shortLabel: 'Members', icon: <Award size={18} /> },
  { key: 'settings', label: 'Settings', shortLabel: 'Setting', icon: <Settings size={18} /> },
]

const TAB_META: Record<OwnerTab, { title: string; sub: string }> = {
  overview: { title: 'Business Overview', sub: 'Ringkasan performa Méra SelfStudio & Méra Hause' },
  finance: { title: 'Finance & Expenses', sub: 'Laporan pemasukan, pengeluaran & margin kedua unit' },
  attendance: { title: 'Crew Management', sub: 'Payroll, bonus & fee, aturan base gaji, shift recap & absensi kru' },
  members: { title: 'Méra Member Card', sub: 'Kelola member aktif, aktivasi, stamp & penukaran benefit' },
  settings: { title: 'Owner Settings', sub: 'Kelola ruangan, pricelist Studio & produk Méra Hause' },
}

export const OwnerDashboard: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('mera_pos_theme')
      return saved === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  const [authenticated, setAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OWNER_AUTH_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview')
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>('studio_finance')
  const [attendanceSubTab, setAttendanceSubTab] = useState<AttendanceSubTab>('payroll')

  // Keep lockscreen clock live while locked
  useEffect(() => {
    if (authenticated) return
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(timer)
  }, [authenticated])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.title = 'Méra Owner Dashboard'
    try {
      localStorage.setItem('mera_pos_theme', theme)
    } catch {
      // ignore storage quota errors
    }
  }, [theme])

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))

  const verifyPin = useCallback(async (candidate: string) => {
    const expectedHash = (import.meta.env.VITE_OWNER_PIN_HASH ?? '').trim()
    if (!expectedHash) {
      setPinError('Konfigurasi VITE_OWNER_PIN_HASH belum diset')
      setPinInput('')
      return
    }
    const hash = await sha256Hex(candidate.trim())
    if (hash === expectedHash) {
      setAuthenticated(true)
      setPinError('')
      setPinInput('')
      try {
        localStorage.setItem(OWNER_AUTH_STORAGE_KEY, '1')
      } catch {
        // ignore
      }
    } else {
      setPinError('PIN Owner salah')
      setPinInput('')
    }
  }, [])

  const handleDigit = useCallback(
    (digit: string) => {
      if (pinInput.length >= OWNER_PIN_LENGTH) return
      const next = `${pinInput}${digit}`
      setPinInput(next)
      if (pinError) setPinError('')
      if (next.length === OWNER_PIN_LENGTH) {
        window.setTimeout(() => {
          verifyPin(next)
        }, 110)
      }
    },
    [pinInput, pinError, verifyPin]
  )

  const handleBackspace = useCallback(() => {
    setPinInput((prev) => prev.slice(0, -1))
    if (pinError) setPinError('')
  }, [pinError])

  // Keyboard support for PIN screen
  useEffect(() => {
    if (authenticated) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key)
      } else if (e.key === 'Backspace') {
        handleBackspace()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [authenticated, handleDigit, handleBackspace])

  const handleLogout = () => {
    setAuthenticated(false)
    setPinInput('')
    setPinError('')
    try {
      localStorage.removeItem(OWNER_AUTH_STORAGE_KEY)
    } catch {
      // ignore
    }
  }

  const handleOverviewNavigate = (tab: 'finance' | 'attendance' | 'members' | 'settings', subTab?: string) => {
    setActiveTab(tab)
    if (tab === 'finance' && (subTab === 'studio_finance' || subTab === 'hause_finance')) {
      setFinanceSubTab(subTab)
    } else if (tab === 'finance' && subTab === 'studio') {
      setFinanceSubTab('studio_finance')
    }
    if (tab === 'attendance' && (subTab === 'payroll' || subTab === 'live_board')) {
      setAttendanceSubTab(subTab)
    }
  }

  // ── PIN Lock Gate (iPhone Lockscreen — identical to OS Studio) ──
  if (!authenticated) {
    return (
      <div className="owner-lockscreen">
        {/* Subtle iOS lock indicator */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: 'rgba(255,255,255,0.48)',
            fontSize: 12,
            fontWeight: 500,
            letterSpacing: '0.04em',
            marginBottom: 14,
          }}
        >
          <Lock size={13} />
          <span>Méra Owner</span>
        </div>

        {/* Time display — like iPhone lock screen */}
        <p
          style={{
            fontSize: 64,
            fontWeight: 200,
            letterSpacing: '-0.02em',
            color: '#fff',
            lineHeight: 1,
            marginBottom: 6,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
        </p>
        <p
          style={{
            fontSize: 17,
            fontWeight: 400,
            color: 'rgba(255,255,255,0.55)',
            marginBottom: 38,
          }}
        >
          {now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>

        {/* Enter PIN label */}
        <p
          style={{
            fontSize: 17,
            fontWeight: 400,
            color: 'rgba(255,255,255,0.85)',
            letterSpacing: '0.01em',
            marginBottom: 20,
          }}
        >
          Enter PIN
        </p>

        {/* Dot indicators */}
        <div
          className={pinError ? 'pin-shake' : undefined}
          style={{ display: 'flex', gap: 16, marginBottom: 32 }}
        >
          {Array.from({ length: OWNER_PIN_LENGTH }).map((_, i) => (
            <span
              key={i}
              className={i < pinInput.length ? 'pin-dot-filled' : undefined}
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                border: '2px solid rgba(139,26,26,0.55)',
                background: i < pinInput.length ? '#622128' : 'transparent',
                transition: 'background 0.1s ease',
              }}
            />
          ))}
        </div>

        {/* Error text */}
        {pinError && (
          <p style={{ fontSize: 14, color: '#C89696', marginBottom: 12, marginTop: -16 }}>
            {pinError}
          </p>
        )}

        {/* Number pad */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, width: 270 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              className="owner-lock-key"
              onClick={() => handleDigit(digit)}
            >
              <span style={{ fontSize: 32, fontWeight: 300, lineHeight: 1.1 }}>{digit}</span>
            </button>
          ))}

          {/* Bottom row: empty — 0 — Delete */}
          <div />
          <button
            type="button"
            className="owner-lock-key"
            onClick={() => handleDigit('0')}
          >
            <span style={{ fontSize: 32, fontWeight: 300, lineHeight: 1.1 }}>0</span>
          </button>
          {pinInput.length > 0 ? (
            <button
              type="button"
              onClick={handleBackspace}
              title="Hapus"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'rgba(255,255,255,0.55)',
                fontSize: 16,
                fontWeight: 400,
                justifySelf: 'center',
                alignSelf: 'center',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Delete size={18} />
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>
    )
  }

  const meta = TAB_META[activeTab]
  const todayLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  return (
    <div
      className="pos-app-shell"
      data-theme={theme}
      style={{ fontFamily: 'var(--mera-font)' }}
    >
      {/* ─── Modern Left Sidebar (Desktop — identical to OS Studio) ─── */}
      <aside className="pos-sidebar">
        <div>
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', padding: '6px 10px 4px' }}>
            <img
              src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
              alt="Méra"
              style={{ height: 36, width: 'auto', objectFit: 'contain', display: 'block' }}
            />
          </div>

          {/* Nav Items */}
          <nav className="pos-sidebar-nav">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`pos-sidebar-btn${active ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(item.key)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center' }}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Owner + Theme + Lock */}
        <div
          style={{
            background: 'var(--mera-surface-raised)',
            border: '1px solid var(--mera-border)',
            borderRadius: 14,
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--mera-text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Owner
            </div>
            <div style={{ fontSize: 10, color: 'var(--mera-text-tertiary)' }}>{todayLabel}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
              style={{
                border: '1px solid var(--mera-border)',
                borderRadius: 10,
                background: 'var(--mera-surface)',
                color: 'var(--mera-text-secondary)',
                padding: 7,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {theme === 'dark' ? <Sun size={14} color="#F5D08A" /> : <Moon size={14} color="#622128" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Kunci / Keluar"
              style={{
                border: '1px solid var(--mera-border)',
                borderRadius: 10,
                background: 'var(--mera-surface)',
                color: 'var(--mera-text-secondary)',
                padding: 7,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* ─── Main Workspace (Floating Top Bar + Content) ─── */}
      <div className="pos-workspace">
        <header className="pos-topbar">
          {activeTab === 'overview' ? (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <img
                src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
                alt="Méra"
                style={{ height: 32, width: 'auto', objectFit: 'contain', display: 'block' }}
              />
            </div>
          ) : (
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: 'var(--mera-text-primary)',
                  lineHeight: 1.2,
                }}
              >
                {meta.title}
              </div>
              <div
                className="pos-header-date"
                style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 1 }}
              >
                {meta.sub}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span
              className="pos-header-date"
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--mera-text-secondary)',
                padding: '6px 11px',
                borderRadius: 999,
                background: 'var(--mera-surface-raised)',
                border: '1px solid var(--mera-border)',
              }}
            >
              {todayLabel}
            </span>

            <button
              type="button"
              className="pos-theme-btn"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={14} color="#F5D08A" /> : <Moon size={14} color="#622128" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Kunci Dashboard"
              style={{
                border: '1px solid var(--mera-border)',
                borderRadius: 999,
                background: 'var(--mera-surface-raised)',
                color: 'var(--mera-text-secondary)',
                padding: '7px 10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogOut size={13} />
            </button>
          </div>
        </header>

        <main className="pos-main" style={{ WebkitOverflowScrolling: 'touch' }}>
          <div className={activeTab === 'members' ? 'owner-content-flush' : 'owner-content-inner'}>
            {activeTab === 'overview' && (
              <OwnerOverviewView theme={theme} onNavigate={handleOverviewNavigate} />
            )}

            {activeTab === 'finance' && (
              <div>
                <div className="owner-subtabs-bar owner-finance-switcher-wrap">
                  <div className="owner-segmented owner-finance-switcher">
                    <button
                      type="button"
                      className={`owner-seg-btn ${financeSubTab === 'studio_finance' ? 'active' : ''}`}
                      onClick={() => setFinanceSubTab('studio_finance')}
                      aria-label="Méra Studio Finance"
                    >
                      <img
                        src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
                        alt="Méra"
                        className="owner-finance-tab-logo-mera"
                      />
                    </button>
                    <button
                      type="button"
                      className={`owner-seg-btn ${financeSubTab === 'hause_finance' ? 'active' : ''}`}
                      onClick={() => setFinanceSubTab('hause_finance')}
                      aria-label="Méra Hause Finance"
                    >
                      <img
                        src="/mera%20hause%20logo.png"
                        alt="Méra Hause"
                        className="owner-unit-logo-hause owner-finance-tab-logo-hause"
                      />
                    </button>
                  </div>
                </div>

                {financeSubTab === 'studio_finance' && (
                  <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                    <OwnerStudioFinanceView />
                  </div>
                )}
                {financeSubTab === 'hause_finance' && (
                  <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                    <CafeFinanceView isOwnerMode />
                  </div>
                )}
              </div>
            )}

            {activeTab === 'attendance' && (
              <OwnerPayrollView
                initialSection={attendanceSubTab === 'live_board' ? 'absensi' : 'payroll'}
                onLogout={handleLogout}
              />
            )}

            {activeTab === 'members' && (
              <MembersBoard staffName="Owner" defaultCrewLocation="Crew Méra Self Studio" />
            )}

            {activeTab === 'settings' && (
              <OwnerSettingsView
                theme={theme}
                onToggleTheme={toggleTheme}
                onOpenAttendance={() => setActiveTab('attendance')}
                onOpenMembers={() => setActiveTab('members')}
                onLogout={handleLogout}
              />
            )}
          </div>
        </main>
      </div>

      {/* ─── Floating Bottom Dock (Mobile / Tablet <= 900px — identical to OS Studio) ─── */}
      <nav className="pos-bottom-dock" aria-label="Navigasi Owner">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.key
          return (
            <button
              key={item.key}
              type="button"
              className={`pos-dock-btn${active ? ' is-active' : ''}`}
              onClick={() => setActiveTab(item.key)}
            >
              <span>{item.icon}</span>
              <span className="pos-dock-label">{item.shortLabel}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
export default OwnerDashboard
