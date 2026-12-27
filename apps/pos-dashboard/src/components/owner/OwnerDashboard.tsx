import React, { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Banknote,
  Camera,
  Clock3,
  Coffee,
  Delete,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from 'lucide-react'
import AttendanceBoard from '../AttendanceBoard'
import MembersBoard from '../MembersBoard'
import { CafeExpensesView } from '../cafe/CafeExpensesView'
import { CafeFinanceView } from '../cafe/CafeFinanceView'
import { OwnerOverviewView } from './OwnerOverviewView'
import { OwnerPayrollView } from './OwnerPayrollView'
import { OwnerSettingsView } from './OwnerSettingsView'
import { OwnerStudioExpensesView } from './OwnerStudioExpensesView'
import { OwnerStudioFinanceView } from './OwnerStudioFinanceView'
import { sha256Hex } from './ownerUtils'
import './ownerDashboard.css'

type OwnerTab = 'overview' | 'finance' | 'attendance' | 'members' | 'settings'
type FinanceSubTab = 'studio_finance' | 'studio_expenses' | 'hause_finance' | 'hause_expenses'
type AttendanceSubTab = 'payroll' | 'live_board'

const OWNER_PIN_LENGTH = 4
const OWNER_AUTH_STORAGE_KEY = 'mera_owner_auth_v1'

const NAV_ITEMS: Array<{ key: OwnerTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { key: 'overview', label: 'Overview', shortLabel: 'Overview', icon: <LayoutDashboard size={18} /> },
  { key: 'finance', label: 'Finance & Expenses', shortLabel: 'Finance', icon: <Banknote size={18} /> },
  { key: 'attendance', label: 'Crew & Payroll', shortLabel: 'Payroll', icon: <Users size={18} /> },
  { key: 'members', label: 'Members (MPC)', shortLabel: 'Members', icon: <Award size={18} /> },
  { key: 'settings', label: 'Settings', shortLabel: 'Setting', icon: <Settings size={18} /> },
]

const TAB_META: Record<OwnerTab, { title: string; sub: string }> = {
  overview: { title: 'Executive Overview', sub: 'Ringkasan performa Méra SelfStudio & Méra Hause' },
  finance: { title: 'Finance & Expenses', sub: 'Laporan pemasukan, pengeluaran & margin kedua unit' },
  attendance: { title: 'Crew & Payroll', sub: 'Rekap gaji siklus 26–25 & absensi kru Studio + Barista' },
  members: { title: 'Méra Member Card', sub: 'Kelola member aktif, aktivasi, stamp & penukaran benefit' },
  settings: { title: 'Owner Settings', sub: 'Kelola produk studio, ruangan, kru & konfigurasi Méra Hause' },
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
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview')
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>('studio_finance')
  const [attendanceSubTab, setAttendanceSubTab] = useState<AttendanceSubTab>('payroll')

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
    if (
      tab === 'finance' &&
      (subTab === 'studio_finance' ||
        subTab === 'studio_expenses' ||
        subTab === 'hause_finance' ||
        subTab === 'hause_expenses')
    ) {
      setFinanceSubTab(subTab)
    } else if (tab === 'finance' && subTab === 'studio') {
      setFinanceSubTab('studio_finance')
    }
    if (tab === 'attendance' && (subTab === 'payroll' || subTab === 'live_board')) {
      setAttendanceSubTab(subTab)
    }
  }

  // ── PIN Lock Gate ──
  if (!authenticated) {
    return (
      <div className="owner-pin-screen">
        <div className="owner-pin-card">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <div className="owner-brand-badge" style={{ width: 48, height: 48, borderRadius: 15 }}>
              <ShieldCheck size={24} />
            </div>
          </div>
          <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>Méra Owner Dashboard</div>
          <div style={{ fontSize: 12.5, color: 'var(--mera-text-secondary)', marginTop: 4 }}>
            Masukkan PIN Owner 4 digit untuk mengakses kontrol Studio &amp; Méra Hause
          </div>

          <div className={`owner-pin-dots ${pinError ? 'pin-shake' : ''}`}>
            {Array.from({ length: OWNER_PIN_LENGTH }).map((_, i) => (
              <div key={i} className={`owner-pin-dot ${i < pinInput.length ? 'filled' : ''}`} />
            ))}
          </div>

          <div style={{ minHeight: 18, fontSize: 12, color: 'var(--mera-error)', fontWeight: 500 }}>
            {pinError}
          </div>

          <div className="owner-pin-keypad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} type="button" className="owner-pin-key" onClick={() => handleDigit(d)}>
                {d}
              </button>
            ))}
            <button
              type="button"
              className="owner-pin-key"
              onClick={toggleTheme}
              title="Ganti tema"
              style={{ fontSize: 15, color: 'var(--mera-text-secondary)' }}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="owner-pin-key" onClick={() => handleDigit('0')}>
              0
            </button>
            <button
              type="button"
              className="owner-pin-key"
              onClick={handleBackspace}
              title="Hapus"
              style={{ color: 'var(--mera-text-secondary)' }}
            >
              <Delete size={18} />
            </button>
          </div>
        </div>
      </div>
    )
  }

  const meta = TAB_META[activeTab]

  return (
    <div className="owner-shell">
      {/* Desktop Sidebar */}
      <aside className="owner-sidebar">
        <div className="owner-brand">
          <div className="owner-brand-badge">
            <ShieldCheck size={19} />
          </div>
          <div>
            <div className="owner-brand-title">Méra Owner</div>
            <div className="owner-brand-sub">Studio &amp; Hause HQ</div>
          </div>
        </div>

        <nav className="owner-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`owner-nav-btn ${activeTab === item.key ? 'active' : ''}`}
              onClick={() => setActiveTab(item.key)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="owner-sidebar-footer">
          <div className="owner-sidebar-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Lock size={12} /> Mode Owner
            </span>
            <span style={{ fontWeight: 600 }}>WIB</span>
          </div>
          <div className="owner-footer-actions">
            <button type="button" className="owner-icon-btn" style={{ flex: 1 }} onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button type="button" className="owner-icon-btn danger" onClick={handleLogout} title="Kunci / Logout">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="owner-main">
        <header className="owner-topbar">
          <div>
            <div className="owner-topbar-title">{meta.title}</div>
            <div className="owner-topbar-sub">{meta.sub}</div>
          </div>
          <div className="owner-topbar-right">
            <button type="button" className="owner-icon-btn" onClick={toggleTheme} title="Ganti tema">
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button type="button" className="owner-icon-btn danger" onClick={handleLogout} title="Kunci Dashboard">
              <LogOut size={15} />
              <span style={{ display: 'inline' }}>Kunci</span>
            </button>
          </div>
        </header>

        <main className={activeTab === 'members' ? 'owner-content-flush' : 'owner-content'}>
          {activeTab === 'overview' && <OwnerOverviewView onNavigate={handleOverviewNavigate} />}

          {activeTab === 'finance' && (
            <div>
              <div className="owner-subtabs-bar">
                <div className="owner-segmented">
                  <button
                    type="button"
                    className={`owner-seg-btn ${financeSubTab === 'studio_finance' ? 'active' : ''}`}
                    onClick={() => setFinanceSubTab('studio_finance')}
                  >
                    <Camera size={14} /> Studio Finance
                  </button>
                  <button
                    type="button"
                    className={`owner-seg-btn ${financeSubTab === 'studio_expenses' ? 'active' : ''}`}
                    onClick={() => setFinanceSubTab('studio_expenses')}
                  >
                    <Wallet size={14} /> Studio Expenses
                  </button>
                  <button
                    type="button"
                    className={`owner-seg-btn ${financeSubTab === 'hause_finance' ? 'active' : ''}`}
                    onClick={() => setFinanceSubTab('hause_finance')}
                  >
                    <Coffee size={14} /> Hause Finance
                  </button>
                  <button
                    type="button"
                    className={`owner-seg-btn ${financeSubTab === 'hause_expenses' ? 'active' : ''}`}
                    onClick={() => setFinanceSubTab('hause_expenses')}
                  >
                    <Wallet size={14} /> Hause Expenses
                  </button>
                </div>
              </div>

              {financeSubTab === 'studio_finance' && (
                <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                  <OwnerStudioFinanceView />
                </div>
              )}
              {financeSubTab === 'studio_expenses' && (
                <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                  <OwnerStudioExpensesView />
                </div>
              )}
              {financeSubTab === 'hause_finance' && (
                <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                  <CafeFinanceView />
                </div>
              )}
              {financeSubTab === 'hause_expenses' && (
                <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
                  <CafeExpensesView staffName="Owner" role="owner" />
                </div>
              )}
            </div>
          )}

          {activeTab === 'attendance' && (
            <div>
              <div className="owner-subtabs-bar">
                <div className="owner-segmented">
                  <button
                    type="button"
                    className={`owner-seg-btn ${attendanceSubTab === 'payroll' ? 'active' : ''}`}
                    onClick={() => setAttendanceSubTab('payroll')}
                  >
                    <Banknote size={14} /> Rekap Payroll (Studio + Hause)
                  </button>
                  <button
                    type="button"
                    className={`owner-seg-btn ${attendanceSubTab === 'live_board' ? 'active' : ''}`}
                    onClick={() => setAttendanceSubTab('live_board')}
                  >
                    <Clock3 size={14} /> Papan Absensi Live
                  </button>
                </div>
              </div>

              {attendanceSubTab === 'payroll' && <OwnerPayrollView />}
              {attendanceSubTab === 'live_board' && (
                <AttendanceBoard onLogout={handleLogout} defaultTeamFilter="all" />
              )}
            </div>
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
        </main>
      </div>

      {/* Mobile Floating Bottom Dock */}
      <nav className="owner-mobile-dock" aria-label="Navigasi Owner">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`owner-dock-btn ${activeTab === item.key ? 'active' : ''}`}
            onClick={() => setActiveTab(item.key)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
export default OwnerDashboard
