import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { Award, Banknote, Calendar, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Clock3, Coffee, Copy, CreditCard, Delete, Download, ExternalLink, Layers3, LogOut, MessageCircle, Monitor, Moon, Plus, QrCode, Receipt, Send, Sun, TrendingUp, Users, X } from 'lucide-react'
import html2canvas from 'html2canvas'
import { createPOSClient } from '@mera/supabase'
const supabase = createPOSClient()
import type { Attendance, Crew, Expense, Product, Registration, RegistrationStatus, Transaction, TransactionStatus, PaymentMethod, BookingAddons } from '@mera/supabase'
import { hitungHargaBertingkat, calcBookingLineItems } from '@mera/supabase'
import AttendanceBoard, { isCafeCrew } from './components/AttendanceBoard'
import CrewAttendanceDetailModal from './components/CrewAttendanceDetailModal'
import TicketQrScannerModal from './components/TicketQrScannerModal'
import MembersBoard from './components/MembersBoard'
import BookingMemberActionModal from './components/BookingMemberActionModal'
import { CafePosView } from './components/cafe/CafePosView'

type ViewKey = 'schedule' | 'booking' | 'members' | 'finance' | 'attendance' | 'cafe_pos'
type RoleKey = 'crew' | 'owner'
type StudioBucket = 'BASIC' | 'CLOSEUP' | 'GRANDMA' | 'QUEUE'

const ownerNavItems: Array<{ key: ViewKey; label: string; icon: React.ReactNode }> = [
  { key: 'schedule', label: 'Schedule', icon: <Calendar size={18} /> },
  { key: 'booking', label: 'POS', icon: <ClipboardList size={18} /> },
  { key: 'cafe_pos', label: 'Méra Hause', icon: <Coffee size={18} /> },
  { key: 'members', label: 'Member Management', icon: <Award size={18} /> },
  { key: 'finance', label: 'Finance', icon: <Banknote size={18} /> },
  { key: 'attendance', label: 'Attendance', icon: <Clock3 size={18} /> },
]

const crewNavItems: Array<{ key: ViewKey; label: string; icon: React.ReactNode }> = [
  { key: 'schedule', label: 'Schedule', icon: <Calendar size={18} /> },
  { key: 'booking', label: 'POS', icon: <ClipboardList size={18} /> },
  { key: 'members', label: 'Member Management', icon: <Award size={18} /> },
  { key: 'finance', label: 'Finance', icon: <Banknote size={18} /> },
  { key: 'attendance', label: 'Attendance', icon: <Clock3 size={18} /> },
]

const cafeCrewNavItems: Array<{ key: ViewKey; label: string; icon: React.ReactNode }> = [
  { key: 'cafe_pos', label: 'POS Méra Hause', icon: <Coffee size={18} /> },
  { key: 'members', label: 'Member Management', icon: <Award size={18} /> },
  { key: 'attendance', label: 'Attendance', icon: <Clock3 size={18} /> },
]

const OWNER_PIN_LENGTH = 4

const isHauseSubdomain =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'hause.meraselfstudio.com' ||
    window.location.hostname.startsWith('hause.'))

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// SEC-02: Utility hashing untuk PIN (Client-side)
async function sha256(message: string) {
  const msgBuffer = new TextEncoder().encode(message)
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

function todayKey() {
  const now = new Date()
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000)
  return wib.toISOString().slice(0, 10)
}

function toWibDateKey(isoStr: string): string {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000)
    return wib.toISOString().slice(0, 10)
  } catch {
    return isoStr.slice(0, 10)
  }
}

function wibDayToISOStart(dateStr: string): string {
  try { return new Date(`${dateStr}T00:00:00+07:00`).toISOString() }
  catch { return `${dateStr}T00:00:00Z` }
}

function wibDayToISOEnd(dateStr: string): string {
  try { return new Date(`${dateStr}T23:59:59+07:00`).toISOString() }
  catch { return `${dateStr}T23:59:59Z` }
}

function weekRange(): [string, string] {
  const now = new Date()
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000)
  const dayOfWeek = wib.getUTCDay()
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  const monday = new Date(wib)
  monday.setUTCDate(wib.getUTCDate() + mondayOffset)
  const sunday = new Date(monday)
  sunday.setUTCDate(monday.getUTCDate() + 6)
  return [monday.toISOString().slice(0, 10), sunday.toISOString().slice(0, 10)]
}

function weekDays(): Array<{ date: string; label: string; isToday: boolean }> {
  const [start] = weekRange()
  const mon = new Date(start + 'T00:00:00Z')
  const today = todayKey()
  const days: Array<{ date: string; label: string; isToday: boolean }> = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon)
    d.setUTCDate(mon.getUTCDate() + i)
    const iso = d.toISOString().slice(0, 10)
    days.push({
      date: iso,
      label: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', timeZone: 'Asia/Jakarta' }),
      isToday: iso === today,
    })
  }
  return days
}

const WEEKDAY_SLOTS = [
  '12:00', '12:30', '13:00', '13:30', '14:00',
  '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30', '18:00', '18:30', '19:00',
  '19:30', '20:00', '20:30', '21:00',
]

const WEEKEND_SLOTS = [
  '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30',
  '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30', '18:00', '18:30',
  '19:00', '19:30', '20:00', '20:30', '21:00',
]

const getBookingSlotsForDate = (dateStr: string): string[] => {
  const d = new Date(`${dateStr}T12:00:00Z`)
  const dow = d.getUTCDay()
  return (dow === 0 || dow === 5 || dow === 6) ? WEEKEND_SLOTS : WEEKDAY_SLOTS
}

const getMidpointSlotTime = (slot: string): string => {
  const [h, m] = slot.split(':').map(Number)
  const totalMin = h * 60 + m + 15
  const nh = Math.floor(totalMin / 60)
  const nm = totalMin % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

function fmtRp(n: number) {
  return `Rp ${n.toLocaleString('id-ID')}`
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

type PaymentLeg = { method: PaymentMethod; amount: number }

const VALID_PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QRIS', 'ONLINE_QRIS']

function formatMethodShort(method: string | null | undefined): string {
  switch (method) {
    case 'ONLINE_QRIS': return 'Online QRIS'
    case 'QRIS': return 'QRIS'
    case 'CASH': return 'Cash'
    case 'TRANSFER': return 'Transfer'
    default: return method || 'PAID'
  }
}

// Parse machine-readable split note (supports 2, 3, or N legs):
// "[Split: ONLINE_QRIS:50000 + CASH:15000 + QRIS:20000]"
function parseSplitNote(reason: string | null): PaymentLeg[] | null {
  if (!reason) return null
  const m = reason.match(/\[Split:\s*([^\]]+)\]/)
  if (!m) return null
  const parts = m[1].split(/\s*\+\s*/)
  const legs: PaymentLeg[] = []
  for (const part of parts) {
    const seg = part.trim().match(/^(\w+):(\d+)$/)
    if (!seg) continue
    const method = seg[1] as PaymentMethod
    const amount = Number(seg[2])
    if (VALID_PAYMENT_METHODS.includes(method) && amount > 0) {
      legs.push({ method, amount })
    }
  }
  return legs.length >= 2 ? legs : null
}

// Parse machine-readable cash note: "[Cash:100000 | Change:30000]"
function parsePaymentCashNote(reason: string | null): { cashReceived?: number; changeAmt?: number } | null {
  if (!reason) return null
  const mRec = reason.match(/Cash:(\d+)/)
  const mChg = reason.match(/Change:(\d+)/)
  if (!mRec && !mChg) return null
  return {
    cashReceived: mRec ? Number(mRec[1]) : undefined,
    changeAmt: mChg ? Number(mChg[1]) : undefined,
  }
}

// Strip machine-readable tags ([Split: ...] and [Cash:...]) to get human discount reason
function stripMachineNotes(reason: string | null): string {
  if (!reason) return ''
  return reason
    .replace(/\[Split:[^\]]*\]/g, '')
    .replace(/\[Cash:[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Build combined discount_reason preserving human reason, multi-leg split, and cash note
function buildDiscountReason(
  humanReason: string | null | undefined,
  legs: PaymentLeg[] | null | undefined,
  cashNote?: { cashReceived?: number; changeAmt?: number } | null,
): string | null {
  const parts: string[] = []
  const cleanHuman = stripMachineNotes(humanReason ?? null)
  if (cleanHuman) parts.push(cleanHuman)
  const validLegs = (legs ?? []).filter(l => l.amount > 0)
  if (validLegs.length >= 2) {
    parts.push(`[Split: ${validLegs.map(l => `${l.method}:${Math.round(l.amount)}`).join(' + ')}]`)
  }
  if (cashNote?.cashReceived && cashNote.cashReceived > 0) {
    parts.push(`[Cash:${Math.round(cashNote.cashReceived)} | Change:${Math.round(cashNote.changeAmt ?? 0)}]`)
  }
  return parts.length > 0 ? parts.join(' ') : null
}

// Derive full payment legs for any transaction (single or multi-leg split)
function getTxPaymentLegs(tx: Transaction): PaymentLeg[] {
  const split = parseSplitNote(tx.discount_reason)
  if (split && split.length >= 2) return split
  const net = Math.max(0, tx.total_amount - (tx.discount_amount ?? 0))
  if (tx.payment_method && net > 0) {
    return [{ method: tx.payment_method, amount: net }]
  }
  return []
}

// Short human label for transaction cards & finance rows
function formatTxPaymentBadge(tx: Transaction): string {
  const split = parseSplitNote(tx.discount_reason)
  if (split && split.length >= 2) {
    return split.map(l => formatMethodShort(l.method)).join(' + ')
  }
  return tx.payment_method ? formatMethodShort(tx.payment_method) : 'PAID'
}

// Compute cash vs QRIS/transfer totals correctly, handling 2-leg and N-leg split payments
function calcMethodTotals(txList: Transaction[]) {
  let cash = 0, qris = 0
  for (const t of txList) {
    const split = parseSplitNote(t.discount_reason)
    const net = t.total_amount - (t.discount_amount ?? 0)
    if (split && split.length >= 2) {
      for (const leg of split) {
        if (leg.method === 'CASH') cash += leg.amount
        else if (['QRIS', 'ONLINE_QRIS', 'TRANSFER'].includes(leg.method)) qris += leg.amount
      }
    } else {
      if (t.payment_method === 'CASH') cash += net
      else if (['QRIS', 'ONLINE_QRIS', 'TRANSFER'].includes(t.payment_method ?? '')) qris += net
    }
  }
  return { cash, qris }
}

function toStudioBucket(reg: Registration): StudioBucket {
  const addons = reg.addons
  const room = `${addons?.room ?? ''}`.toLowerCase()
  if (room.includes('basic')) return 'BASIC'
  if (room.includes('close up') || room.includes('pas')) return 'CLOSEUP'
  if (room.includes('granma') || room.includes('grandma') || room.includes('closet')) return 'GRANDMA'
  return 'QUEUE'
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <section style={{ borderRadius: 20, background: 'rgba(255,255,255,0.04)', backdropFilter: 'saturate(120%) blur(20px)', WebkitBackdropFilter: 'saturate(120%) blur(20px)', border: '1px solid rgba(139,26,26,0.18)', ...style }}>
      {children}
    </section>
  )
}

function Pill({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <Card>
      <div style={{ padding: '16px 18px' }}>
        <p style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,0.4)', marginBottom: 4, letterSpacing: '0.02em' }}>{label}</p>
        <p style={{ fontSize: 24, fontWeight: 700, color: color ?? 'rgba(255,255,255,0.92)', letterSpacing: '-0.02em' }}>{value}</p>
      </div>
    </Card>
  )
}

function SectionHeader({ title, icon, count }: { title: string; icon: React.ReactNode; count?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
      <span style={{ color: '#622128' }}>{icon}</span>
      <h3 style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</h3>
      {count !== undefined && (
        <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.06)', padding: '2px 10px', borderRadius: 20 }}>{count}</span>
      )}
    </div>
  )
}

function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ fontSize: 10, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: `color-mix(in srgb, ${color} 12%, transparent)`, color, letterSpacing: '0.02em' }}>{label}</span>
  )
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mera_pos_theme')
      if (saved === 'light' || saved === 'dark') return saved
    }
    return 'dark'
  })

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme)
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('mera_pos_theme', theme)
    }
  }, [theme])

  const toggleTheme = () => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))

  const [view, setView] = useState<ViewKey>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/members')) {
      return 'members'
    }
    if (isHauseSubdomain) return 'cafe_pos'
    return 'schedule'
  })

  useEffect(() => {
    if (isHauseSubdomain) {
      document.title = 'POS Méra Hause'
    }
  }, [])
  const [role, setRole] = useState<RoleKey | null>(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('mera_pos_role') as RoleKey | null
    return null
  })
  const [ownerPinInput, setOwnerPinInput] = useState('')
  const [ownerPinError, setOwnerPinError] = useState('')
  const [bookingMemberModalReg, setBookingMemberModalReg] = useState<Registration | null>(null)
  const [showOwnerPinPad, setShowOwnerPinPad] = useState(false)
  const [showCrewAttendanceOverlay, setShowCrewAttendanceOverlay] = useState(false)
  const [loading, setLoading] = useState(true)
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [weekRegistrations, setWeekRegistrations] = useState<Registration[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [products, setProducts] = useState<Product[]>([])

  // ─── Operational state ──────────────────────────
  const [selectedBooking, setSelectedBooking] = useState<Registration | null>(null)
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null)
  const [showReceiptModal, setShowReceiptModal] = useState(false)
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null)
  const [receiptReg, setReceiptReg] = useState<Registration | null>(null)
  const [txEditMethod, setTxEditMethod] = useState<PaymentMethod | null>(null)
  const [txEditDiscount, setTxEditDiscount] = useState('')
  const [txEditDiscountReason, setTxEditDiscountReason] = useState('')
  const [txEditAddons, setTxEditAddons] = useState<Record<string, number>>({})
  const [txEditSaveState, setTxEditSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const txEditSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [paymentMethodPick, setPaymentMethodPick] = useState<PaymentMethod | null>(null)
  const [addonPaymentPick, setAddonPaymentPick] = useState<PaymentMethod | null>(null)
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('')
  const [paySplitMode, setPaySplitMode] = useState(false)
  const [paySplitLegs, setPaySplitLegs] = useState<PaymentLeg[]>([])
  const [payNewLegMethod, setPayNewLegMethod] = useState<PaymentMethod>('CASH')
  const [payNewLegAmount, setPayNewLegAmount] = useState<string>('')
  const [txAddonPayMethod, setTxAddonPayMethod] = useState<PaymentMethod>('CASH')
  const [txAddonCashReceived, setTxAddonCashReceived] = useState<string>('')
  const [showPayModal, setShowPayModal] = useState(false)
  const [payTx, setPayTx] = useState<Transaction | null>(null)
  const [dmCopied, setDmCopied] = useState(false)
  const [dmExpanded, setDmExpanded] = useState(false)
  const [sessionIdCopied, setSessionIdCopied] = useState(false)
  const [editableDmMessage, setEditableDmMessage] = useState('')
  const [editRegTarget, setEditRegTarget] = useState<Registration | null>(null)
  const [editDateInput, setEditDateInput] = useState('')
  const [editTimeInput, setEditTimeInput] = useState('')
  const [timeSaveState, setTimeSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [dateSaveState, setDateSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [addonsSaveState, setAddonsSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const addonsSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Booking details edit state
  const [editPackageId, setEditPackageId] = useState<number | null>(null)
  // Use object: { [addonName]: number }
  const [editAddons, setEditAddons] = useState<Record<string, number>>({})
  const [editPax, setEditPax] = useState<number>(1)
  const [actionLoading, setActionLoading] = useState(false)
  const [discountInput, setDiscountInput] = useState('')
  const [discountReasonInput, setDiscountReasonInput] = useState('')
  const [sessionAddons, setSessionAddons] = useState<Record<number, number>>({})
  const receiptRef = useRef<HTMLDivElement>(null)
  const payslipRef = useRef<HTMLDivElement>(null)
  const [activeCrewId, setActiveCrewId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('mera_pos_crew_id')
    return null
  })
  const [expenseItem, setExpenseItem] = useState('')
  const [expensePrice, setExpensePrice] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('')
  const [expenseMetode, setExpenseMetode] = useState<'CASH' | 'QRIS'>('CASH')
  const [expenseLoading, setExpenseLoading] = useState(false)
  // ─── Booking detail drawer ───────────────────────
  const [detailReg, setDetailReg] = useState<Registration | null>(null)
  // ─── Booking mobile tab ──────────────────────────
  const [bookingTab, setBookingTab] = useState<'pending' | 'verified' | 'studio' | 'active' | 'paid'>('pending')

  // ─── Schedule calendar state ─────────────────────
  const [calViewMode, setCalViewMode] = useState<'timeline' | 'month'>('timeline')
  const [calMonthKey, setCalMonthKey] = useState(() => todayKey().slice(0, 7))
  const [calMonthRegs, setCalMonthRegs] = useState<Registration[]>([])
  const [calSelectedDate, setCalSelectedDate] = useState<string | null>(todayKey())
  const [calMonthLoading, setCalMonthLoading] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  // ─── Finance sub-tab & Monthly recap state ───────
  const [financeTab, setFinanceTab] = useState<'today' | 'period'>('today')
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7)) // 'YYYY-MM'
  // Recap mode: 'monthly' (26-25 cutoff) | 'weekly' | 'custom'
  const [recapMode, setRecapMode] = useState<'monthly' | 'weekly' | 'custom'>('monthly')
  const [weekOffset, setWeekOffset] = useState(0) // 0 = current week, -1 = last week, etc.
  const [customStart, setCustomStart] = useState(() => todayKey())
  const [customEnd, setCustomEnd] = useState(() => todayKey())
  const [monthTx, setMonthTx] = useState<Transaction[]>([])
  const [monthExp, setMonthExp] = useState<Expense[]>([])
  const [monthAtt, setMonthAtt] = useState<Attendance[]>([])
  const [crewList, setCrewList] = useState<Crew[]>([])
  const [selectedCrewDetail, setSelectedCrewDetail] = useState<Crew | null>(null)
  const [monthLoading, setMonthLoading] = useState(false)
  const [monthLoaded, setMonthLoaded] = useState(false)
  const [monthExpItem, setMonthExpItem] = useState('')
  const [monthExpPrice, setMonthExpPrice] = useState('')
  const [monthExpCategory, setMonthExpCategory] = useState('')
  const [monthExpMetode, setMonthExpMetode] = useState<'CASH' | 'QRIS'>('CASH')
  const [monthExpDate, setMonthExpDate] = useState(() => todayKey())

  // ─── Manual Walk-in Customer (Tanpa Jam) Modal State ─────
  const [showManualModal, setShowManualModal] = useState(false)
  const [showQrScannerModal, setShowQrScannerModal] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualIg, setManualIg] = useState('')
  const [manualRoom, setManualRoom] = useState('Basic Studio')
  const [manualPackageId, setManualPackageId] = useState<number | null>(null)
  const [manualPax, setManualPax] = useState(1)
  const [manualAddons, setManualAddons] = useState<Record<string, number>>({})
  const [manualInitialStatus, setManualInitialStatus] = useState<'VERIFIED' | 'PROCESSED'>('PROCESSED')
  const [manualPreferredDate, setManualPreferredDate] = useState<string | null>(null)
  const [manualPreferredTime, setManualPreferredTime] = useState<string | null>(null)
  const [manualSubmitting, setManualSubmitting] = useState(false)

  // Initial fetch of active crews so crewList is populated for role/login checks
  useEffect(() => {
    supabase.from('crew').select('*').eq('is_active', true).order('nama').then(({ data }) => {
      if (data) {
        const seen = new Set<string>()
        const unique = (data as Crew[]).filter(c => {
          const key = c.nama.trim().toLowerCase()
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        setCrewList(unique)
      }
    })
  }, [])

  const activeCrew = useMemo(() => {
    if (!activeCrewId) return null
    return crewList.find(c => c.id === activeCrewId) ?? null
  }, [activeCrewId, crewList])

  const isActiveCafeCrew = role === 'crew' && (isCafeCrew(activeCrew) || isHauseSubdomain)

  // Keep Méra Hause crew (Nona / Izza / Bhagas) focused on POS Méra Hause, Member Management & Attendance
  useEffect(() => {
    if (isActiveCafeCrew && view !== 'cafe_pos' && view !== 'members' && view !== 'attendance') {
      setView('cafe_pos')
    }
  }, [isActiveCafeCrew, view])

  const isDashboardUnlocked = useMemo(() => {
    if (role === 'owner') return true
    if (role !== 'crew') return false
    if (!activeCrewId) return false

    if (activeCrew && activeCrew.status_gaji === 'INTERN') return false

    // Crew must have an active attendance record today
    const hasActiveAttendance = attendance.some(a => a.crew_id === activeCrewId && a.status === 'ACTIVE')
    return hasActiveAttendance
  }, [role, activeCrewId, activeCrew, attendance])

  // Core loader — accepts explicit ISO date range
  const loadRecapRange = useCallback(async (start: string, end: string) => {
    setMonthLoading(true)
    const isoStart = wibDayToISOStart(start)
    const isoEnd = wibDayToISOEnd(end)
    const [{ data: txD }, { data: expD }, { data: attD }, { data: crewD }] = await Promise.all([
      supabase.from('transactions').select('*').gte('created_at', isoStart).lte('created_at', isoEnd).order('created_at', { ascending: false }),
      supabase.from('expenses').select('*').gte('tanggal', start).lte('tanggal', end).order('tanggal', { ascending: false }),
      supabase.from('attendance').select('*').gte('clock_in', isoStart).lte('clock_in', isoEnd).order('clock_in', { ascending: false }),
      supabase.from('crew').select('*').eq('is_active', true).order('nama'),
    ])
    setMonthTx((txD ?? []) as Transaction[])
    setMonthExp((expD ?? []) as Expense[])
    setMonthAtt((attD ?? []) as Attendance[])
    const seenCrew = new Set<string>()
    const uniqueCrews = ((crewD ?? []) as Crew[]).filter(c => {
      const key = c.nama.trim().toLowerCase()
      if (seenCrew.has(key)) return false
      seenCrew.add(key)
      return true
    })
    setCrewList(uniqueCrews)
    setMonthLoading(false)
    setMonthLoaded(true)
  }, [])

  // Monthly wrapper: 26th prev → 25th current (billing cycle)
  const loadMonthData = useCallback(async (ym: string) => {
    const [year, month] = ym.split('-').map(Number)
    const prevYear = month === 1 ? year - 1 : year
    const prevMonth = month === 1 ? 12 : month - 1
    const start = `${prevYear}-${String(prevMonth).padStart(2, '0')}-26`
    const end = `${year}-${String(month).padStart(2, '0')}-25`
    await loadRecapRange(start, end)
  }, [loadRecapRange])

  // Load monthly recap data via effect (never during render; respects custom mode)
  useEffect(() => {
    if (view === 'finance' && financeTab === 'period' && role === 'owner' && recapMode === 'monthly' && !monthLoading && !monthLoaded) {
      loadMonthData(monthKey)
    }
  }, [view, financeTab, role, recapMode, monthLoading, monthLoaded, monthKey, loadMonthData])

  // Week helper: Monday–Sunday of (today + weekOffset*7)
  const getWeekRange = useCallback((offset: number): { start: string; end: string; label: string } => {
    const now = new Date(Date.now() + 7 * 3600 * 1000) // WIB
    const day = now.getUTCDay() // 0=Sun
    const diffToMon = (day === 0 ? -6 : 1 - day)
    const mon = new Date(now)
    mon.setUTCDate(now.getUTCDate() + diffToMon + offset * 7)
    const sun = new Date(mon)
    sun.setUTCDate(mon.getUTCDate() + 6)
    const fmt = (d: Date) => d.toISOString().slice(0, 10)
    const fmtLabel = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    return { start: fmt(mon), end: fmt(sun), label: `${fmtLabel(mon)} – ${fmtLabel(sun)}` }
  }, [])

  // ─── Fetch registrations for the schedule month & timeline ─
  useEffect(() => {
    if (view !== 'schedule') return
    let cancelled = false
    setCalMonthLoading(true)
    const [yr, mo] = calMonthKey.split('-').map(Number)
    const daysInMonth = new Date(yr, mo, 0).getDate()
    const start = `${calMonthKey}-01`
    const end = `${calMonthKey}-${daysInMonth.toString().padStart(2, '0')}`
    supabase.from('registrations').select('*')
      .gte('preferred_date', start)
      .lte('preferred_date', end)
      .neq('status', 'EXPIRED')
      .order('preferred_time', { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setCalMonthRegs((data ?? []) as Registration[])
          setCalMonthLoading(false)
        }
      })
    return () => { cancelled = true }
  }, [calMonthKey, view, calViewMode])

  // ─── Booking status transitions ──────────────────
  const advanceBooking = async (reg: Registration, newStatus: RegistrationStatus): Promise<Transaction | undefined> => {
    // Warn if verifying a booking that conflicts with an existing time slot
    if (newStatus === 'VERIFIED' && reg.preferred_date && reg.preferred_time) {
      const studio = toStudioBucket(reg)
      const conflict = registrations.find(r =>
        r.id !== reg.id &&
        r.preferred_date === reg.preferred_date &&
        r.preferred_time === reg.preferred_time &&
        toStudioBucket(r) === studio &&
        ['VERIFIED', 'PROCESSED'].includes(r.status)
      )
      if (conflict) {
        const proceed = window.confirm(
          `⚠️ Konflik Jadwal!\n\n${conflict.customer_name} sudah booking di ${reg.preferred_date} jam ${reg.preferred_time} (${studio}).\n\nTetap verify booking ${reg.customer_name}?`
        )
        if (!proceed) return undefined
      }
    }
    setActionLoading(true)
    const update: Partial<Registration> = { status: newStatus }
    let returnedTx: Transaction | undefined;

    // When moving to PROCESSED, create a transaction
    if (newStatus === 'PROCESSED') {
      // Stamp arrival check-in automatically if not checked in yet
      if (!reg.checked_in_at) {
        update.checked_in_at = new Date().toISOString()
      }

      // Use existing session_id from online booking or generate new one
      let sessionId = reg.session_id
      if (!sessionId) {
        const day = new Date().getDate().toString().padStart(2, '0')
        const cleanName = reg.customer_name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 8)
        const code = Math.random().toString(36).slice(2, 6).toUpperCase()
        sessionId = `${day}-${cleanName}-${code}`
        update.session_id = sessionId
      }

      // Check if a transaction already exists for this registration
      const existingTx = transactions.find(t => t.registration_id === reg.id || t.session_id === sessionId)
      if (!existingTx) {
        // Always calculate price from current products and addons
        const lineItems = calcBookingLineItems(products, reg.addons as BookingAddons | null)
        const computedPrice = lineItems.reduce((sum, item) => sum + item.price, 0)
        const isOnlineQris = reg.booking_type === 'ONLINE_QRIS'

        const crewId = activeCrewId ?? null
        const { data: insertedTx, error: txErr } = await supabase.from('transactions').insert({
          session_id: sessionId,
          registration_id: reg.id,
          processed_by: crewId,
          selection_start_time: null,
          total_amount: computedPrice,
          discount_amount: 0,
          discount_reason: null,
          payment_method: isOnlineQris ? 'ONLINE_QRIS' : null,
          status: 'ACTIVE',
        } as never).select('*').single()

        if (txErr || !insertedTx) {
          console.error('Failed to create transaction:', txErr)
          alert(`Gagal buat transaksi: ${txErr?.message ?? 'Row transaksi tidak dikembalikan'}`)
          setActionLoading(false)
          return undefined
        }

        const newTx = insertedTx as Transaction
        setTransactions(prev => [newTx, ...prev])
        returnedTx = newTx
      } else {
        returnedTx = existingTx
      }
    }

    const { error: regErr } = await supabase.from('registrations').update(update as never).eq('id', reg.id)
    if (regErr) {
      console.error('Failed to update registration:', regErr)
      alert(`Gagal update booking: ${regErr.message}`)
      setActionLoading(false)
      return returnedTx
    }
    setRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, ...update } : r))
    setWeekRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, ...update } : r))
    setCalMonthRegs(prev => prev.map(r => r.id === reg.id ? { ...r, ...update } : r))
    setActionLoading(false)
    return returnedTx
  }

  // ─── Create Manual Walk-in Customer (di luar jam slot / tanpa jam) ───
  const getRoomPackages = useCallback((room: string) => {
    const mainProds = products.filter(p => !p.is_addon && p.is_active)
    const r = room.toLowerCase()
    const matched = mainProds.filter(p => {
      const cat = (p.kategori || '').toLowerCase()
      const name = (p.nama || '').toLowerCase()
      if (r.includes('basic')) return cat.includes('basic')
      if (r.includes('close up')) return cat.includes('close up') || cat.includes('closeup')
      if (r.includes('pas')) return cat.includes('pas') || name.includes('pas')
      if (r.includes('closet') || r.includes('granma') || r.includes('grandma')) return cat.includes('closet') || name.includes('closet')
      return true
    })
    return matched.length > 0 ? matched : mainProds
  }, [products])

  const openManualModal = (preset?: { room?: string; date?: string; time?: string | null }) => {
    const defaultRoom = preset?.room ?? 'Basic Studio'
    const pkgs = getRoomPackages(defaultRoom)
    setManualName('')
    setManualIg('')
    setManualRoom(defaultRoom)
    setManualPackageId(pkgs[0]?.id ?? null)
    setManualPax(1)
    setManualAddons({})
    setManualInitialStatus('PROCESSED')
    setManualPreferredDate(preset?.date ?? null)
    setManualPreferredTime(preset?.time ?? null)
    setShowManualModal(true)
  }

  const handleCreateManualBooking = async () => {
    const cleanName = manualName.trim()
    if (!cleanName) {
      alert('Nama customer wajib diisi.')
      return
    }
    setManualSubmitting(true)
    try {
      const day = new Date().getDate().toString().padStart(2, '0')
      const nameSlug = cleanName.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 8) || 'WALKIN'
      const code = Math.random().toString(36).slice(2, 6).toUpperCase()
      const sessionId = `${day}-${nameSlug}-${code}`

      const trimmedIg = manualIg.trim()
      const igHandle = trimmedIg ? (trimmedIg.startsWith('@') ? trimmedIg : `@${trimmedIg}`) : '-'

      const selectedAddonsArr: string[] = []
      Object.entries(manualAddons).forEach(([name, qty]) => {
        for (let i = 0; i < qty; i++) selectedAddonsArr.push(name)
      })

      const roomPkgs = getRoomPackages(manualRoom)
      const chosenPkgId = manualPackageId ?? roomPkgs[0]?.id ?? null
      const addonsObj: BookingAddons = {
        room: manualRoom,
        product_id: chosenPkgId,
        selected_addons: selectedAddonsArr,
        pax: manualPax,
      }
      const lineItems = calcBookingLineItems(products, addonsObj)
      const computedPrice = lineItems.reduce((s, item) => s + item.price, 0)
      addonsObj.computed_price = computedPrice

      const today = todayKey()
      const targetDate = manualPreferredDate ?? today
      const { data: createdRegData, error: regErr } = await supabase
        .from('registrations')
        .insert({
          customer_name: cleanName,
          instagram_handle: igHandle,
          booking_type: 'ONLINE_KEEPSLOT',
          status: manualInitialStatus,
          preferred_date: targetDate,
          preferred_time: manualPreferredTime,
          session_id: sessionId,
          checked_in_at: new Date().toISOString(),
          addons: addonsObj,
        } as never)
        .select('*')
        .single()

      if (regErr || !createdRegData) {
        alert(`Gagal menambah customer manual: ${regErr?.message ?? 'Data tidak dikembalikan'}`)
        setManualSubmitting(false)
        return
      }

      const createdReg = createdRegData as Registration
      setRegistrations(prev => [createdReg, ...prev])
      if (targetDate.slice(0, 7) === calMonthKey) {
        setCalMonthRegs(prev => [createdReg, ...prev])
      }
      setWeekRegistrations(prev => [createdReg, ...prev])
      if (today.startsWith(calMonthKey)) {
        setCalMonthRegs(prev => [createdReg, ...prev])
      }

      // If starting straight in studio (PROCESSED), create the ACTIVE transaction immediately
      if (manualInitialStatus === 'PROCESSED') {
        const { data: insertedTx, error: txErr } = await supabase
          .from('transactions')
          .insert({
            session_id: sessionId,
            registration_id: createdReg.id,
            processed_by: activeCrewId ?? null,
            selection_start_time: null,
            total_amount: computedPrice,
            discount_amount: 0,
            discount_reason: null,
            payment_method: null,
            status: 'ACTIVE',
          } as never)
          .select('*')
          .single()

        if (txErr) {
          console.error('Failed to create manual walk-in transaction:', txErr)
          alert(`Customer masuk, tetapi gagal buat transaksi: ${txErr.message}`)
        } else if (insertedTx) {
          setTransactions(prev => [insertedTx as Transaction, ...prev])
        }
      }

      setShowManualModal(false)
    } finally {
      setManualSubmitting(false)
    }
  }

  // ─── Calculate total from registration + products ─
  const calcLineItems = (reg: Registration | null): { label: string; price: number }[] => {
    if (!reg) return []
    return calcBookingLineItems(products, reg.addons as BookingAddons | null)
  }

  // ─── Open booking detail drawer ──────────────────
  const openDetail = (r: Registration) => {
    setDetailReg(r)
    setEditPackageId((r.addons as any)?.product_id ?? null)
    // Convert selected_addons array to object for UI
    const selectedArr = (r.addons as any)?.selected_addons ?? []
    const selectedObj: Record<string, number> = {}
    if (Array.isArray(selectedArr)) {
      selectedArr.forEach((name: string) => { selectedObj[name] = (selectedObj[name] || 0) + 1 })
    } else if (selectedArr && typeof selectedArr === 'object') {
      Object.entries(selectedArr).forEach(([k, v]) => {
        if (typeof v === 'number') selectedObj[k] = v
      })
    }
    setEditAddons(selectedObj)
    setEditPax((r.addons as any)?.pax ?? 1)
    setEditDateInput(r.preferred_date || '')
    setEditTimeInput(r.preferred_time || '')
    setTimeSaveState('idle')
    setDateSaveState('idle')
    setAddonsSaveState('idle')
  }

  // ─── Save all booking details from drawer ────────
  const handleSaveAllDetails = async () => {
    if (!detailReg) return
    // Check for time slot conflict before saving
    if (editDateInput && editTimeInput) {
      const newStudio = toStudioBucket(detailReg)
      const conflict = registrations.find(r =>
        r.id !== detailReg.id &&
        r.preferred_date === editDateInput &&
        r.preferred_time === editTimeInput &&
        toStudioBucket(r) === newStudio &&
        ['PENDING', 'VERIFIED', 'PROCESSED'].includes(r.status)
      )
      if (conflict) {
        const proceed = window.confirm(
          `⚠️ Konflik Jadwal!\n\n${conflict.customer_name} sudah booking di ${editDateInput} jam ${editTimeInput} (${newStudio}).\n\nTetap simpan?`
        )
        if (!proceed) return
      }
    }
    setActionLoading(true)
    // Convert editAddons (Record<string, number>) to string[] for selected_addons
    const selectedAddonsArr: string[] = [];
    Object.entries(editAddons).forEach(([name, qty]) => {
      for (let i = 0; i < qty; i++) selectedAddonsArr.push(name)
    })
    const newAddons: BookingAddons = {
      ...(detailReg.addons as BookingAddons | null),
      product_id: editPackageId,
      selected_addons: selectedAddonsArr,
      pax: editPax,
    }
    const updates: Record<string, unknown> = { addons: newAddons }
    if (editDateInput) updates.preferred_date = editDateInput
    if (editTimeInput) updates.preferred_time = editTimeInput

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from('registrations') as any).update(updates).eq('id', detailReg.id)
    setActionLoading(false)
    if (error) {
      alert('Failed to save: ' + error.message)
    } else {
      setRegistrations(prev => prev.map(r => r.id === detailReg.id ? { ...r, ...updates, addons: newAddons } as Registration : r))
      setDetailReg(prev => prev ? { ...prev, ...updates, addons: newAddons } as Registration : null)
    }
  }

  // ─── Auto-save: addons JSON (package + pax + selected_addons) ─────────
  const triggerAddonsSave = useCallback((
    regId: string,
    pax: number,
    addons: Record<string, number>,
    packageId: number | null,
    baseAddons: BookingAddons | null,
  ) => {
    if (addonsSaveTimerRef.current) clearTimeout(addonsSaveTimerRef.current)
    setAddonsSaveState('saving')
    addonsSaveTimerRef.current = setTimeout(async () => {
      const selectedAddonsArr: string[] = []
      Object.entries(addons).forEach(([name, qty]) => {
        for (let i = 0; i < qty; i++) selectedAddonsArr.push(name)
      })
      const newAddons: BookingAddons = { ...baseAddons, product_id: packageId, selected_addons: selectedAddonsArr, pax }
      const { error } = await (supabase.from('registrations') as any)
        .update({ addons: newAddons })
        .eq('id', regId)
      if (error) {
        setAddonsSaveState('error')
        setTimeout(() => setAddonsSaveState('idle'), 3000)
      } else {
        setAddonsSaveState('saved')
        setRegistrations(prev => prev.map(r => r.id === regId ? { ...r, addons: newAddons } as Registration : r))
        setDetailReg(prev => prev ? { ...prev, addons: newAddons } as Registration : null)
        setTimeout(() => setAddonsSaveState('idle'), 2000)
      }
    }, 400)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Delete booking (hard delete from Supabase) ────────────────────────
  const handleDeleteBooking = async (regTarget?: Registration) => {
    const target = regTarget || detailReg
    if (!target) return
    const shouldDelete = window.confirm(
      `Hapus booking "${target.customer_name}" (${target.preferred_date ?? ''} ${target.preferred_time ?? ''})\n\nData akan dihapus permanen dari database. Tindakan ini tidak bisa dibatalkan.`
    )
    if (!shouldDelete) return
    setActionLoading(true)

    try {
      // 1. Delete linked non-PAID transactions in DB (by registration_id & session_id) to avoid FK constraint issues
      await (supabase.from('transactions') as any)
        .delete()
        .eq('registration_id', target.id)
        .neq('status', 'PAID')

      if (target.session_id) {
        await (supabase.from('transactions') as any)
          .delete()
          .eq('session_id', target.session_id)
          .neq('status', 'PAID')
      }

      // 2. Unlink any remaining PAID transactions if present
      await (supabase.from('transactions') as any)
        .update({ registration_id: null })
        .eq('registration_id', target.id)

      // 3. Delete registration record
      const { error: regErr } = await (supabase.from('registrations') as any).delete().eq('id', target.id)
      if (regErr) {
        alert('Gagal hapus booking: ' + regErr.message)
        setActionLoading(false)
        return
      }

      setTransactions(prev => prev.filter(t => t.registration_id !== target.id && (target.session_id ? t.session_id !== target.session_id : true)))
      setRegistrations(prev => prev.filter(r => r.id !== target.id))
      setWeekRegistrations(prev => prev.filter(r => r.id !== target.id))
      if (detailReg && detailReg.id === target.id) {
        setDetailReg(null)
      }
    } catch (err: any) {
      alert('Error saat menghapus booking: ' + (err?.message || String(err)))
    } finally {
      setActionLoading(false)
    }
  }

  // ─── Transaction payment ─────────────────────────
  const markTxPaid = async (
    tx: Transaction,
    method: PaymentMethod,
    totalAmount: number,
    discountAmt: number,
    discountReason: string,
    splitInfo?: {
      legs?: PaymentLeg[];
      baseAmount?: number;
      baseMethod?: PaymentMethod;
      addonAmount?: number;
      addonMethod?: PaymentMethod;
      cashReceived?: number;
      changeAmt?: number;
    },
    mergedAddons?: BookingAddons | null,
  ) => {
    setActionLoading(true)

    const reg = registrations.find(r => r.id === tx.registration_id || (tx.session_id && r.session_id === tx.session_id)) ?? null

    // Use merged addons (booking + session add-ons) if provided, else fall back to reg.addons
    const effectiveAddons = mergedAddons ?? (reg?.addons as BookingAddons | null)
    const lineItems = calcBookingLineItems(products, effectiveAddons)
    const correctTotal = lineItems.length > 0 ? lineItems.reduce((sum, item) => sum + item.price, 0) : totalAmount

    // Resolve payment legs (supports N legs: e.g. ONLINE_QRIS + CASH + QRIS)
    let legs: PaymentLeg[] = []
    if (splitInfo?.legs && splitInfo.legs.length > 0) {
      legs = splitInfo.legs.filter(l => l.amount > 0)
    } else if (splitInfo && (splitInfo.addonAmount ?? 0) > 0 && splitInfo.baseMethod && splitInfo.addonMethod) {
      legs = [
        ...(splitInfo.baseAmount && splitInfo.baseAmount > 0 ? [{ method: splitInfo.baseMethod, amount: splitInfo.baseAmount }] : []),
        { method: splitInfo.addonMethod, amount: splitInfo.addonAmount! },
      ]
    }

    const finalReason = buildDiscountReason(
      discountReason,
      legs.length >= 2 ? legs : null,
      splitInfo?.cashReceived ? { cashReceived: splitInfo.cashReceived, changeAmt: splitInfo.changeAmt ?? 0 } : null,
    )

    // Primary payment_method column stores first leg's method (or single method)
    const primaryMethod: PaymentMethod = legs.length > 0 ? legs[0].method : method

    // If session add-ons were merged in, persist them to the registration first
    const targetRegId = tx.registration_id || reg?.id
    if (mergedAddons && targetRegId) {
      await supabase.from('registrations').update({ addons: mergedAddons } as never).eq('id', targetRegId)
      setRegistrations(prev => prev.map(r => r.id === targetRegId ? { ...r, addons: mergedAddons } as Registration : r))
    }

    const { error: payErr } = await supabase.from('transactions').update({
      status: 'PAID',
      payment_method: primaryMethod,
      total_amount: correctTotal,
      discount_amount: discountAmt,
      discount_reason: finalReason,
    } as never).eq('id', tx.id)

    if (payErr) {
      console.error('Failed to mark transaction paid:', payErr)
      alert(`Gagal bayar: ${payErr.message}`)
      setActionLoading(false)
      return
    }

    // Mark linked registration as COMPLETED (session finished and paid)
    if (targetRegId || tx.session_id) {
      const regUpdateQuery = targetRegId
        ? supabase.from('registrations').update({ status: 'COMPLETED' } as never).eq('id', targetRegId)
        : supabase.from('registrations').update({ status: 'COMPLETED' } as never).eq('session_id', tx.session_id)
      const { error: compErr } = await regUpdateQuery
      if (compErr) {
        console.error('Failed to mark registration COMPLETED:', compErr)
      }
      const isMatch = (r: Registration) =>
        (targetRegId && r.id === targetRegId) ||
        (!!tx.session_id && r.session_id === tx.session_id) ||
        (!!reg?.session_id && r.session_id === reg.session_id)
      setRegistrations(prev => prev.map(r => isMatch(r) ? { ...r, status: 'COMPLETED' as const } : r))
      setWeekRegistrations(prev => prev.map(r => isMatch(r) ? { ...r, status: 'COMPLETED' as const } : r))
      setCalMonthRegs(prev => prev.map(r => isMatch(r) ? { ...r, status: 'COMPLETED' as const } : r))
      setDetailReg(prev => prev && isMatch(prev) ? { ...prev, status: 'COMPLETED' as const } : prev)
    }

    // Optimistic update — use correctTotal (gross pre-discount) to match DB
    const paidTx = { ...tx, status: 'PAID' as const, payment_method: primaryMethod, total_amount: correctTotal, discount_amount: discountAmt, discount_reason: finalReason }
    setTransactions(prev => prev.map(t => t.id === tx.id ? paidTx : t))
    setShowPayModal(false)
    setPayTx(null)
    setPaymentMethodPick(null)
    setAddonPaymentPick(null)
    setCashReceivedInput('')
    setPaySplitMode(false)
    setPaySplitLegs([])
    setPayNewLegMethod('CASH')
    setPayNewLegAmount('')
    setDiscountInput('')
    setDiscountReasonInput('')
    setSessionAddons({})
    setActionLoading(false)

    // Receipt: use updated reg so merged add-ons appear in line items
    const receiptRegFinal = mergedAddons ? { ...reg, addons: mergedAddons } as Registration : reg
    setReceiptTx(paidTx)
    setReceiptReg(receiptRegFinal)
    setEditableDmMessage(buildDmMessage(paidTx, receiptRegFinal))
    setTxEditMethod(paidTx.payment_method ?? null)
    setTxEditDiscount(paidTx.discount_amount > 0 ? String(paidTx.discount_amount) : '')
    setTxEditDiscountReason(stripMachineNotes(paidTx.discount_reason))
    const finalSelectedArr = (receiptRegFinal?.addons as BookingAddons | null)?.selected_addons ?? []
    const finalAddonsObj: Record<string, number> = {}
    finalSelectedArr.forEach((name: string) => { finalAddonsObj[name] = (finalAddonsObj[name] || 0) + 1 })
    setTxEditAddons(finalAddonsObj)
    setTxAddonPayMethod('CASH')
    setTxAddonCashReceived('')
    setShowReceiptModal(true)
    setDmCopied(false)
    setSessionIdCopied(false)
  }

  // ─── Complete session → open receipt ─────────────
  const openReceipt = (tx: Transaction) => {
    const reg = registrations.find((r) => r.id === tx.registration_id || r.session_id === tx.session_id) ?? null
    setReceiptTx(tx)
    setReceiptReg(reg)
    setEditableDmMessage(buildDmMessage(tx, reg))
    setShowReceiptModal(true)
    setDmCopied(false)
    setSessionIdCopied(false)
    setTxEditMethod(tx.payment_method ?? null)
    setTxEditDiscount(tx.discount_amount > 0 ? String(tx.discount_amount) : '')
    setTxEditDiscountReason(stripMachineNotes(tx.discount_reason))
    setTxEditSaveState('idle')
    setTxAddonPayMethod('CASH')
    setTxAddonCashReceived('')
    // Init add-ons from the linked registration
    const selectedArr = (reg?.addons as BookingAddons | null)?.selected_addons ?? []
    const addonsObj: Record<string, number> = {}
    selectedArr.forEach((name: string) => { addonsObj[name] = (addonsObj[name] || 0) + 1 })
    setTxEditAddons(addonsObj)
  }

  // ─── Commit post-payment add-on changes + append/adjust payment leg ────
  const commitTxAddonsAndPayment = async (
    tx: Transaction,
    reg: Registration,
    nextAddonsMap: Record<string, number>,
    extraPayMethod: PaymentMethod,
    cashReceived?: number,
  ) => {
    setTxEditSaveState('saving')
    const selectedArr: string[] = []
    Object.entries(nextAddonsMap).forEach(([name, qty]) => {
      for (let i = 0; i < qty; i++) selectedArr.push(name)
    })
    const newAddons: BookingAddons = { ...(reg.addons as BookingAddons | null), selected_addons: selectedArr }
    const newLineItems = calcBookingLineItems(products, newAddons)
    const newTotal = newLineItems.reduce((s, i) => s + i.price, 0)
    const newNet = Math.max(0, newTotal - (tx.discount_amount ?? 0))

    // Existing payment legs
    const existingLegs = getTxPaymentLegs(tx)
    const alreadyPaid = existingLegs.reduce((s, l) => s + l.amount, 0)
    const delta = newNet - alreadyPaid

    let nextLegs: PaymentLeg[] = [...existingLegs]
    if (delta > 0) {
      // Customer added add-on(s) — append new payment leg (keep distinct legs for audit trail)
      nextLegs.push({ method: extraPayMethod, amount: delta })
    } else if (delta < 0) {
      // Crew removed add-on(s) — trim from the latest leg(s)
      let toRemove = Math.abs(delta)
      while (toRemove > 0 && nextLegs.length > 0) {
        const last = nextLegs[nextLegs.length - 1]
        if (last.amount <= toRemove) {
          toRemove -= last.amount
          nextLegs.pop()
        } else {
          nextLegs[nextLegs.length - 1] = { ...last, amount: last.amount - toRemove }
          toRemove = 0
        }
      }
    }

    const existingCashNote = parsePaymentCashNote(tx.discount_reason)
    const changeAmt = cashReceived && delta > 0 ? Math.max(0, cashReceived - delta) : undefined
    const nextCashNote = cashReceived && cashReceived > 0
      ? { cashReceived, changeAmt: changeAmt ?? 0 }
      : existingCashNote

    const nextPrimaryMethod: PaymentMethod = nextLegs.length > 0 ? nextLegs[0].method : (tx.payment_method ?? extraPayMethod)
    const nextReason = buildDiscountReason(
      stripMachineNotes(tx.discount_reason),
      nextLegs.length >= 2 ? nextLegs : null,
      nextCashNote,
    )

    const { error: regErr } = await (supabase.from('registrations') as any)
      .update({ addons: newAddons })
      .eq('id', reg.id)

    if (regErr) {
      setTxEditSaveState('error')
      setTimeout(() => setTxEditSaveState('idle'), 3000)
      return
    }

    const txUpdates: Partial<Transaction> = {
      total_amount: newTotal,
      payment_method: nextPrimaryMethod,
      discount_reason: nextReason,
    }
    const { error: txErr } = await (supabase.from('transactions') as any)
      .update(txUpdates)
      .eq('id', tx.id)

    if (txErr) {
      setTxEditSaveState('error')
      setTimeout(() => setTxEditSaveState('idle'), 3000)
      return
    }

    const updatedReg = { ...reg, addons: newAddons } as Registration
    const updatedTx = { ...tx, ...txUpdates } as Transaction
    setReceiptReg(updatedReg)
    setRegistrations(prev => prev.map(r => r.id === reg.id ? updatedReg : r))
    setReceiptTx(updatedTx)
    setTransactions(prev => prev.map(t => t.id === tx.id ? updatedTx : t))
    setTxEditMethod(nextPrimaryMethod)
    setTxAddonCashReceived('')
    setTxEditSaveState('saved')
    setTimeout(() => setTxEditSaveState('idle'), 2000)
  }

  // ─── Auto-save transaction fields ────────────────
  const saveTxEdit = (txId: string, updates: Partial<Transaction>, debounceMs = 0) => {
    if (txEditSaveTimerRef.current) clearTimeout(txEditSaveTimerRef.current)
    setTxEditSaveState('saving')
    const doSave = async () => {
      const { error } = await (supabase.from('transactions') as any).update(updates).eq('id', txId)
      if (error) {
        setTxEditSaveState('error')
        setTimeout(() => setTxEditSaveState('idle'), 3000)
      } else {
        setTxEditSaveState('saved')
        setReceiptTx(prev => prev ? { ...prev, ...updates } as Transaction : null)
        setTransactions(prev => prev.map(t => t.id === txId ? { ...t, ...updates } as Transaction : t))
        setTimeout(() => setTxEditSaveState('idle'), 2000)
      }
    }
    if (debounceMs > 0) {
      txEditSaveTimerRef.current = setTimeout(doSave, debounceMs)
    } else {
      doSave()
    }
  }

  // ─── Build template DM message ───────────────────
  const buildDmMessage = (tx: Transaction, reg: Registration | null): string => {
    const name = reg?.customer_name ?? 'Customer'
    const sessionId = tx.session_id
    const photoLink = `https://drive.google.com/drive/folders/${sessionId}`

    return [
      `Halo Kak ${name}! 😊🙏`,
      ``,
      `Terima kasih sudah datang di Mera Selfstudio! 📸✨`,
      ``,
      `Berikut adalah link Google Drive untuk hasil soft-file foto Kakak:`,
      `🔗 ${photoLink}`,
      ``,
      `⚠️ Reminder untuk fotonya agar segera di-download karena dalam waktu 5 hari foto tersebut akan otomatis terhapus.`,
      ``,
      `Semoga suka sama hasilnya ya Kak! 💕`,
      `Jika ingin upload, jangan lupa tag kami! 🏷️`,
      `📷 @mera.selfstudio`,
      ``,
      `Apabila ada yang ditanyakan, feel free to let us know! 💬`,
      ``,
      `Once again, thank you for having us! Hope you like the experience of taking a self-photo with Mera Selfstudio 🤍`,
      `See you again! 👋`,
      ``,
      `Regards,`,
      `Mera Selfstudio 🌸`,
    ].join('\n')
  }

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text)
  }

  const handleCrewLogin = () => {
    setRole('crew')
    localStorage.setItem('mera_pos_role', 'crew')
    setView('schedule')
    setShowCrewAttendanceOverlay(true)
  }

  const handleOwnerLoginSuccess = async () => {
    const expectedHash = (import.meta.env.VITE_OWNER_PIN_HASH ?? '').trim()
    if (!expectedHash) {
      setOwnerPinError('Konfigurasi PIN owner belum diset di build ini')
      setOwnerPinInput('')
      return
    }
    const hash = await sha256(ownerPinInput.trim())
    if (hash === expectedHash) {
      setRole('owner')
      localStorage.setItem('mera_pos_role', 'owner')
      setView('schedule')
      setOwnerPinError('')
      setShowOwnerPinPad(false)
      setOwnerPinInput('')
      return
    }
    setOwnerPinError('PIN owner salah')
    setOwnerPinInput('')
  }

  const handleOwnerDigit = (digit: string) => {
    if (ownerPinInput.length >= OWNER_PIN_LENGTH) return
    const next = `${ownerPinInput}${digit}`
    setOwnerPinInput(next)
    if (ownerPinError) setOwnerPinError('')
    if (next.length === OWNER_PIN_LENGTH) {
      window.setTimeout(async () => {
        const expectedHash = (import.meta.env.VITE_OWNER_PIN_HASH ?? '').trim()
        if (!expectedHash) {
          setOwnerPinError('Konfigurasi PIN owner belum diset di build ini')
          setOwnerPinInput('')
          return
        }
        const hash = await sha256(next)
        if (hash === expectedHash) {
          setRole('owner')
          localStorage.setItem('mera_pos_role', 'owner')
          setView('schedule')
          setOwnerPinError('')
          setShowOwnerPinPad(false)
          setOwnerPinInput('')
        } else {
          setOwnerPinError('PIN owner salah')
          setOwnerPinInput('')
        }
      }, 120)
    }
  }

  const openReschedule = (r: Registration) => {
    setEditRegTarget(r)
    setEditDateInput(r.preferred_date || todayKey())
    setEditTimeInput(r.preferred_time || '')
  }

  const handleSaveReschedule = async () => {
    if (!editRegTarget || !editDateInput || !editTimeInput) return
    setActionLoading(true)
    const updates = { preferred_date: editDateInput, preferred_time: editTimeInput }
    const { error } = await (supabase.from('registrations') as any)
      .update(updates)
      .eq('id', editRegTarget.id)
    setActionLoading(false)
    if (error) {
      alert('Gagal reschedule booking: ' + error.message)
    } else {
      setRegistrations(prev => prev.map(r => r.id === editRegTarget.id ? { ...r, ...updates } as Registration : r))
      setWeekRegistrations(prev => prev.map(r => r.id === editRegTarget.id ? { ...r, ...updates } as Registration : r))
      if (detailReg && detailReg.id === editRegTarget.id) {
        setDetailReg(prev => prev ? { ...prev, ...updates } as Registration : null)
      }
      setEditRegTarget(null)
    }
  }

  // Save booking details (package, add-ons, pax)
  const handleSaveBookingDetails = async () => {
    if (!editRegTarget) return
    setActionLoading(true)
    const newAddons = {
      ...editRegTarget.addons,
      product_id: editPackageId,
      selected_addons: editAddons,
      pax: editPax,
    }
    const { error } = await (supabase.from('registrations') as any)
      .update({ addons: newAddons })
      .eq('id', editRegTarget.id)
    setActionLoading(false)
    if (error) {
      alert('Failed to edit booking details: ' + error.message)
    } else {
      setRegistrations(prev => prev.map(r => r.id === editRegTarget.id ? { ...r, addons: newAddons } as unknown as Registration : r))
      if (detailReg && detailReg.id === editRegTarget.id) {
        setDetailReg(prev => prev ? { ...prev, addons: newAddons } as unknown as Registration : null)
      }
      setEditRegTarget(null)
    }
  }

  const handleLogout = () => {
    setRole(null)
    localStorage.removeItem('mera_pos_role')
    setActiveCrewId(null)
    localStorage.removeItem('mera_pos_crew_id')
    setOwnerPinInput('')
    setOwnerPinError('')
    setShowOwnerPinPad(false)
    setShowCrewAttendanceOverlay(false)
    setView('schedule')
  }

  // Fetch products once on mount (static data)
  useEffect(() => {
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('kategori')
      .then(({ data }) => {
        if (data) setProducts(data as Product[])
      })
  }, [])

  useEffect(() => {
    let mounted = true

    const load = async () => {
      const day = todayKey()
      const [wkStart, wkEnd] = weekRange()

      const isoStart = wibDayToISOStart(day)
      const isoEnd = wibDayToISOEnd(day)

      const [{ data: regData }, { data: txData }, { data: attData }, { data: expData }, { data: weekRegData }] = await Promise.all([
        supabase.from('registrations').select('*').or(`preferred_date.eq.${day},created_at.gte.${isoStart}`).order('created_at', { ascending: false }),
        supabase.from('transactions').select('*').gte('created_at', isoStart).lte('created_at', isoEnd).order('created_at', { ascending: false }),
        supabase.from('attendance').select('*').gte('clock_in', isoStart).lte('clock_in', isoEnd).order('clock_in', { ascending: false }),
        supabase.from('expenses').select('*').gte('tanggal', day).lte('tanggal', day).order('tanggal', { ascending: false }),
        supabase.from('registrations').select('*').gte('preferred_date', wkStart).lte('preferred_date', wkEnd).order('preferred_time', { ascending: true }),
      ])

      if (!mounted) return

      // Merge registrations: today's bookings + any linked to today's transactions
      const txList = (txData ?? []) as Transaction[]
      const regList = (regData ?? []) as Registration[]
      const regIds = new Set(regList.map(r => r.id))
      const missingRegIds = txList
        .map(t => t.registration_id)
        .filter((id): id is string => !!id && !regIds.has(id))

      if (missingRegIds.length > 0) {
        const { data: extraRegs } = await supabase.from('registrations').select('*').in('id', missingRegIds)
        if (extraRegs && mounted) regList.push(...(extraRegs as Registration[]))
      }

      if (!mounted) return

      // Auto-expire stale PENDING ONLINE_KEEPSLOT bookings past 6-hour expires_at (unless already checked in)
      const nowMs = Date.now()
      const expiredKeepSlotIds = regList
        .filter(r =>
          r.status === 'PENDING' &&
          r.booking_type === 'ONLINE_KEEPSLOT' &&
          !r.checked_in_at &&
          !!r.expires_at &&
          new Date(r.expires_at).getTime() < nowMs
        )
        .map(r => r.id)

      if (expiredKeepSlotIds.length > 0) {
        await supabase
          .from('registrations')
          .update({ status: 'EXPIRED' } as never)
          .in('id', expiredKeepSlotIds)
        const expiredSet = new Set(expiredKeepSlotIds)
        for (let i = 0; i < regList.length; i++) {
          if (expiredSet.has(regList[i].id)) {
            regList[i] = { ...regList[i], status: 'EXPIRED' }
          }
        }
      }

      setRegistrations(regList)
      setWeekRegistrations((weekRegData ?? []) as Registration[])
      setTransactions(txList)
      setAttendance((attData ?? []) as Attendance[])
      setExpenses((expData ?? []) as Expense[])
      setLoading(false)
    }

    load()

    // 1. Instant Realtime synchronization on database changes
    const channel = supabase
      .channel('pos-reset-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, () => { if (mounted) load() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => { if (mounted) load() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => { if (mounted) load() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => { if (mounted) load() })
      .subscribe()

    // 2. Refresh immediately when window/tab is focused/visible
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && mounted) {
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    // 3. Relaxed fallback polling (every 5 minutes, only if tab is active)
    const fallbackId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && mounted) {
        load()
      }
    }, 5 * 60 * 1000)

    return () => {
      mounted = false
      window.clearInterval(fallbackId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void supabase.removeChannel(channel)
    }
  }, [])

  const statusCount = useMemo(() => {
    const base: Record<RegistrationStatus, number> = {
      PENDING: 0,
      VERIFIED: 0,
      PROCESSED: 0,
      EXPIRED: 0,
      COMPLETED: 0,
    }
    registrations.forEach((r) => {
      base[r.status] += 1
    })
    return base
  }, [registrations])

  const perStudio = useMemo(() => {
    return {
      BASIC: registrations.filter((r) => toStudioBucket(r) === 'BASIC'),
      CLOSEUP: registrations.filter((r) => toStudioBucket(r) === 'CLOSEUP'),
      GRANDMA: registrations.filter((r) => toStudioBucket(r) === 'GRANDMA'),
      QUEUE: registrations.filter((r) => toStudioBucket(r) === 'QUEUE'),
    }
  }, [registrations])

  // Count ONLINE_QRIS as PAID if payment is confirmed (status === 'PAID' or payment_method === 'ONLINE_QRIS')
  const txPaid = transactions.filter((t) => t.status === 'PAID' || t.payment_method === 'ONLINE_QRIS')
  const omzet = txPaid.reduce((sum, t) => sum + t.total_amount, 0)
  const expenseTotal = expenses.reduce((sum, e) => sum + e.jumlah, 0)
  const expenseCash = expenses.filter(e => (e.metode_bayar ?? 'CASH') === 'CASH').reduce((s, e) => s + e.jumlah, 0)
  const expenseQris = expenses.filter(e => e.metode_bayar === 'QRIS').reduce((s, e) => s + e.jumlah, 0)
  const navItems = role === 'owner' ? ownerNavItems : isActiveCafeCrew ? cafeCrewNavItems : crewNavItems

  if (!role) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--mera-bg)',
          color: 'var(--mera-text-primary)',
          display: 'grid',
          placeItems: 'center',
          padding: 20,
        }}
      >
        <div style={{ width: 'min(420px, 100%)', display: 'grid', gap: 14 }}>
          <div style={{ textAlign: 'center', marginBottom: 4 }}>
            <img src="/mera-logo-white.png" alt="Méra" style={{ height: 40, marginBottom: 10 }} />
            <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 600 }}>
              {isHauseSubdomain ? 'Méra Hause POS' : 'Operating System'}
            </p>
          </div>

          <Card>
            <div style={{ padding: 18, display: 'grid', gap: 10 }}>
              <button
                onClick={handleCrewLogin}
                style={{
                  border: 'none',
                  borderRadius: 14,
                  background: '#622128',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 16,
                  padding: '14px 16px',
                }}
              >
                Crew
              </button>
              <button
                onClick={() => {
                  setShowOwnerPinPad(true)
                  setOwnerPinError('')
                  setOwnerPinInput('')
                }}
                style={{
                  border: '1px solid rgba(139,26,26,0.4)',
                  borderRadius: 14,
                  background: 'rgba(139,26,26,0.12)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 16,
                  padding: '14px 16px',
                }}
              >
                Owner
              </button>
            </div>
          </Card>

          {showOwnerPinPad && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'linear-gradient(180deg, #1c1c1e 0%, #000000 100%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000,
                fontFamily: 'var(--mera-font)',
              }}
            >
              {/* Time display — like iPhone lock screen */}
              <p style={{
                fontSize: 64,
                fontWeight: 200,
                letterSpacing: '-0.02em',
                color: '#fff',
                lineHeight: 1,
                marginBottom: 6,
              }}>
                {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
              </p>
              <p style={{
                fontSize: 17,
                fontWeight: 400,
                color: 'rgba(255,255,255,0.55)',
                marginBottom: 40,
              }}>
                {new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>

              {/* Enter PIN label */}
              <p style={{
                fontSize: 17,
                fontWeight: 400,
                color: 'rgba(255,255,255,0.85)',
                letterSpacing: '0.01em',
                marginBottom: 20,
              }}>
                Enter PIN
              </p>

              {/* Dot indicators */}
              <div
                className={ownerPinError ? 'pin-shake' : undefined}
                style={{ display: 'flex', gap: 16, marginBottom: 32 }}
              >
                {Array.from({ length: OWNER_PIN_LENGTH }).map((_, i) => (
                  <span
                    key={i}
                    className={i < ownerPinInput.length ? 'pin-dot-filled' : undefined}
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      border: '2px solid rgba(139,26,26,0.55)',
                      background: i < ownerPinInput.length ? '#622128' : 'transparent',
                      transition: 'background 0.1s ease',
                    }}
                  />
                ))}
              </div>

              {/* Error text */}
              {ownerPinError && (
                <p style={{ fontSize: 14, color: '#C89696', marginBottom: 12, marginTop: -16 }}>
                  {ownerPinError}
                </p>
              )}

              {/* Number pad */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, width: 270 }}>
                {[
                  { digit: '1', letters: '' },
                  { digit: '2', letters: '' },
                  { digit: '3', letters: '' },
                  { digit: '4', letters: '' },
                  { digit: '5', letters: '' },
                  { digit: '6', letters: '' },
                  { digit: '7', letters: '' },
                  { digit: '8', letters: '' },
                  { digit: '9', letters: '' },
                ].map(({ digit, letters }) => (
                  <button
                    key={digit}
                    onClick={() => handleOwnerDigit(digit)}
                    style={{
                      width: 78,
                      height: 78,
                      borderRadius: '50%',
                      border: 'none',
                      background: 'rgba(255,255,255,0.12)',
                      color: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      justifySelf: 'center',
                      gap: 0,
                      cursor: 'pointer',
                      WebkitTapHighlightColor: 'transparent',
                    }}
                    onMouseDown={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.35)'
                    }}
                    onMouseUp={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.12)'
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.12)'
                    }}
                  >
                    <span style={{ fontSize: 32, fontWeight: 300, lineHeight: 1.1 }}>{digit}</span>
                    {letters && (
                      <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.14em', color: 'rgba(255,255,255,0.7)', lineHeight: 1 }}>
                        {letters}
                      </span>
                    )}
                  </button>
                ))}

                {/* Bottom row: Cancel — 0 — Delete */}
                <button
                  onClick={() => {
                    setShowOwnerPinPad(false)
                    setOwnerPinInput('')
                    setOwnerPinError('')
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(255,255,255,0.55)',
                    fontSize: 16,
                    fontWeight: 400,
                    justifySelf: 'center',
                    alignSelf: 'center',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleOwnerDigit('0')}
                  style={{
                    width: 78,
                    height: 78,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    justifySelf: 'center',
                    cursor: 'pointer',
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  onMouseDown={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.35)'
                  }}
                  onMouseUp={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.12)'
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.12)'
                  }}
                >
                  <span style={{ fontSize: 32, fontWeight: 300, lineHeight: 1.1 }}>0</span>
                </button>
                {ownerPinInput.length > 0 ? (
                  <button
                    onClick={() => setOwnerPinInput((prev) => prev.slice(0, -1))}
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
                ) : <div />}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  const viewMeta: Record<ViewKey, { title: string; sub: string }> = {
    schedule: { title: 'Schedule', sub: '' },
    booking: { title: 'Point Of Sales', sub: '' },
    cafe_pos: { title: 'POS Méra Hause', sub: 'Cafe & Refreshment' },
    members: { title: 'Member Management', sub: '' },
    finance: { title: 'Finance', sub: '' },
    attendance: { title: 'Attendance', sub: '' },
  }

  return (
    <div
      className="pos-app-shell"
      data-theme={theme}
      style={{ fontFamily: 'var(--mera-font)' }}
    >
      {/* ─── Modern Left Sidebar (Desktop) ───────────── */}
      <aside className="pos-sidebar">
        <div>
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  background: 'linear-gradient(135deg, #622128 0%, #8E2C37 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 6px 16px rgba(98,33,40,0.35)',
                  flexShrink: 0,
                }}
              >
                <img src="/mera-icon-white.png" alt="Méra" style={{ height: 18, objectFit: 'contain' }} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--mera-text-primary)', lineHeight: 1.15 }}>
                  {isHauseSubdomain ? 'Méra Hause' : 'Méra OS'}
                </div>
              </div>
            </div>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: 999,
                background: 'var(--mera-accent-light)',
                color: theme === 'dark' ? '#F5D08A' : '#622128',
              }}
            >
              {role === 'owner' ? 'Owner' : 'Crew'}
            </span>
          </div>

          {/* Nav Items */}
          <nav className="pos-sidebar-nav">
            {navItems.map((item) => {
              const active = view === item.key
              return (
                <button
                  key={item.key}
                  className={`pos-sidebar-btn${active ? ' is-active' : ''}`}
                  onClick={() => setView(item.key)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center' }}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Active Staff + Logout */}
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
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeCrew?.nama || (role === 'owner' ? 'Owner' : 'Crew')}
            </div>
            <div style={{ fontSize: 10, color: 'var(--mera-text-tertiary)' }}>
              {new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Keluar"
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
      </aside>

      {/* ─── Main Workspace (Floating Top Bar + Content) ─── */}
      <div className="pos-workspace">
        <header className="pos-topbar">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--mera-text-primary)', lineHeight: 1.2 }}>
              {viewMeta[view].title}
            </div>
            <div className="pos-header-date" style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
              {viewMeta[view].sub}
            </div>
          </div>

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
              {new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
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
              onClick={handleLogout}
              title="Keluar"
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

        {/* ─── Main content ────────────────────────────── */}
        <main className="pos-main" style={{ WebkitOverflowScrolling: 'touch' }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
              <p style={{ fontSize: 14, color: 'var(--mera-text-tertiary)' }}>Loading...</p>
            </div>
          ) : (
            <>
              {/* ═══════════════════════════════════════════════ */}
              {/* ═══════════════════════════════════════════════ */}
              {/* 1. SCHEDULE — Modern Bento Month & Week View     */}
              {/* ═══════════════════════════════════════════════ */}
              {view === 'schedule' && (() => {
                const today = todayKey()
                const statusMeta: Record<string, { color: string; bg: string; label: string }> = {
                  PENDING: { color: '#D97706', bg: 'rgba(245,158,11,0.14)', label: 'Pending' },
                  VERIFIED: { color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', label: 'Verified' },
                  PROCESSED: { color: '#10B981', bg: 'rgba(16,185,129,0.16)', label: 'In Studio' },
                  COMPLETED: { color: '#059669', bg: 'rgba(5,150,105,0.14)', label: 'Selesai' },
                  EXPIRED: { color: '#EF4444', bg: 'rgba(239,68,68,0.14)', label: 'Expired' },
                }
                const getStatus = (s: string) => statusMeta[s] ?? { color: 'var(--mera-text-tertiary)', bg: 'var(--mera-surface-raised)', label: s }

                // ── Month view helpers ────────────────────────
                const [calYr, calMo] = calMonthKey.split('-').map(Number)
                const daysInCal = new Date(calYr, calMo, 0).getDate()
                const firstDow = (new Date(calYr, calMo - 1, 1).getDay() + 6) % 7 // 0=Mon
                const cells: (string | null)[] = Array(firstDow).fill(null)
                for (let d = 1; d <= daysInCal; d++) cells.push(`${calMonthKey}-${d.toString().padStart(2, '0')}`)
                while (cells.length % 7 !== 0) cells.push(null)

                const prevCalMonth = (() => { const d = new Date(calYr, calMo - 2, 1); return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}` })()
                const nextCalMonth = (() => { const d = new Date(calYr, calMo, 1); return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}` })()
                const calMonthLabel = new Date(calYr, calMo - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })

                const regsByDate = (date: string) =>
                  calMonthRegs
                    .filter(r => r.preferred_date === date)
                    .sort((a, b) => (a.preferred_time ?? '99:99').localeCompare(b.preferred_time ?? '99:99'))

                const activeDate = calSelectedDate ?? today
                const selectedRegs = regsByDate(activeDate)
                const totalThisMonth = calMonthRegs.length
                const todayCount = regsByDate(today).length
                const pendingMonthCount = calMonthRegs.filter(r => r.status === 'PENDING').length
                const activeMonthCount = calMonthRegs.filter(r => r.status === 'VERIFIED' || r.status === 'PROCESSED' || r.status === 'COMPLETED').length

                const DOW_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* ── Top Control Bar + Quick Stats ── */}
                    <div
                      style={{
                        background: 'var(--mera-surface)',
                        border: '1px solid var(--mera-border)',
                        borderRadius: 20,
                        padding: '14px 18px',
                        boxShadow: 'var(--mera-shadow-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      {/* View Toggle */}
                      <div
                        style={{
                          display: 'inline-flex',
                          background: 'var(--mera-surface-raised)',
                          border: '1px solid var(--mera-border)',
                          borderRadius: 12,
                          padding: 3,
                          gap: 3,
                        }}
                      >
                        {([['timeline', 'Today'], ['month', 'Month']] as const).map(([mode, label]) => (
                          <button
                            key={mode}
                            onClick={() => setCalViewMode(mode)}
                            style={{
                              border: 'none',
                              borderRadius: 9,
                              padding: '7px 15px',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              background: calViewMode === mode ? 'var(--mera-accent)' : 'transparent',
                              color: calViewMode === mode ? '#FFF' : 'var(--mera-text-secondary)',
                              transition: 'all 0.18s ease',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {/* Day / Month Navigator */}
                      {calViewMode === 'timeline' && (() => {
                        const shiftDate = (delta: number) => {
                          const d = new Date(activeDate + 'T00:00:00')
                          d.setDate(d.getDate() + delta)
                          const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                          setCalSelectedDate(next)
                          if (next.slice(0, 7) !== calMonthKey) setCalMonthKey(next.slice(0, 7))
                        }
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button
                              onClick={() => shiftDate(-1)}
                              style={{
                                border: '1px solid var(--mera-border)',
                                borderRadius: 10,
                                background: 'var(--mera-surface-raised)',
                                color: 'var(--mera-text-primary)',
                                padding: '7px 10px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                              }}
                            >
                              <ChevronLeft size={15} />
                            </button>
                            <span style={{ fontSize: 15, fontWeight: 800, minWidth: 196, textAlign: 'center', letterSpacing: '-0.02em', color: 'var(--mera-text-primary)' }}>
                              {new Date(activeDate + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
                            </span>
                            <button
                              onClick={() => shiftDate(1)}
                              style={{
                                border: '1px solid var(--mera-border)',
                                borderRadius: 10,
                                background: 'var(--mera-surface-raised)',
                                color: 'var(--mera-text-primary)',
                                padding: '7px 10px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                              }}
                            >
                              <ChevronRight size={15} />
                            </button>
                          </div>
                        )
                      })()}

                      {calViewMode === 'month' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button
                            onClick={() => { setCalMonthKey(prevCalMonth); setCalSelectedDate(null) }}
                            style={{
                              border: '1px solid var(--mera-border)',
                              borderRadius: 10,
                              background: 'var(--mera-surface-raised)',
                              color: 'var(--mera-text-primary)',
                              padding: '7px 10px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                            }}
                          >
                            <ChevronLeft size={15} />
                          </button>
                          <span style={{ fontSize: 15, fontWeight: 800, minWidth: 164, textAlign: 'center', letterSpacing: '-0.02em', color: 'var(--mera-text-primary)' }}>
                            {calMonthLabel}
                          </span>


                        </div>
                      )}

                      {/* Mini Stats Strip */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {[
                          { label: 'Bulan Ini', val: calMonthLoading ? '…' : totalThisMonth, color: 'var(--mera-text-primary)' },
                          { label: 'Hari Ini', val: todayCount, color: 'var(--mera-gold)' },
                          { label: 'Pending', val: pendingMonthCount, color: '#D97706' },
                          { label: 'Confirmed', val: activeMonthCount, color: '#10B981' },
                        ].map(stat => (
                          <div
                            key={stat.label}
                            style={{
                              background: 'var(--mera-surface-raised)',
                              border: '1px solid var(--mera-border)',
                              borderRadius: 12,
                              padding: '5px 11px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: 11,
                            }}
                          >
                            <span style={{ color: 'var(--mera-text-secondary)', fontWeight: 600 }}>{stat.label}</span>
                            <strong style={{ color: stat.color, fontSize: 13 }}>{stat.val}</strong>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* ── FRESHA / BOULEVARD MULTI-ROOM RESOURCE TIMELINE ── */}
                    {calViewMode === 'timeline' && (() => {
                      const rooms: Array<{ id: string; label: string; sub: string; buckets: StudioBucket[]; accent: string }> = [
                        { id: 'basic', label: 'Basic Studio', sub: '', buckets: ['BASIC', 'QUEUE'], accent: '#8E2935' },
                        { id: 'closeup', label: 'Close Up Room', sub: '', buckets: ['CLOSEUP'], accent: '#3B82F6' },
                        { id: 'grandma', label: "Granma's Closet", sub: '', buckets: ['GRANDMA'], accent: '#D97706' },
                      ]

                      // 7-day horizontal date strip centered around activeDate
                      const stripDays = Array.from({ length: 7 }, (_, idx) => {
                        const d = new Date(activeDate + 'T00:00:00')
                        d.setDate(d.getDate() + (idx - 3))
                        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                        return {
                          iso,
                          dow: d.toLocaleDateString('id-ID', { weekday: 'short' }),
                          dayNum: d.getDate(),
                          isToday: iso === today,
                          isSelected: iso === activeDate,
                          count: regsByDate(iso).length,
                        }
                      })

                      const dayRegsAll = regsByDate(activeDate)
                      const walkIns = dayRegsAll.filter(r => !r.preferred_time)
                      const activeSlots = getBookingSlotsForDate(activeDate)

                      const timeToMin = (t: string): number => {
                        const [hh, mm] = t.split(':').map(Number)
                        return (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0)
                      }

                      // Current WIB time for the live red indicator line (anchored per-row so variable row heights never drift)
                      const wibNow = new Date(nowMs + 7 * 3600 * 1000)
                      const wibHour = wibNow.getUTCHours()
                      const wibMin = wibNow.getUTCMinutes()
                      const wibTotalMin = wibHour * 60 + wibMin
                      const wibTimeLabel = `${String(wibHour).padStart(2, '0')}:${String(wibMin).padStart(2, '0')}`
                      const ROW_H = 62
                      const firstMin = timeToMin(activeSlots[0])
                      const lastMin = timeToMin(activeSlots[activeSlots.length - 1]) + 30
                      const showNowLine = activeDate === today && wibTotalMin >= firstMin && wibTotalMin <= lastMin

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {/* Horizontal 7-Day Date Strip */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
                            {stripDays.map(d => (
                              <button
                                key={d.iso}
                                type="button"
                                onClick={() => {
                                  setCalSelectedDate(d.iso)
                                  if (d.iso.slice(0, 7) !== calMonthKey) setCalMonthKey(d.iso.slice(0, 7))
                                }}
                                style={{
                                  padding: '7px 10px',
                                  borderRadius: 12,
                                  border: `1px solid ${d.isSelected ? 'var(--mera-accent-bright)' : 'var(--mera-border)'}`,
                                  background: d.isSelected ? 'var(--mera-accent)' : 'var(--mera-surface)',
                                  color: d.isSelected ? '#FFF' : 'var(--mera-text-primary)',
                                  boxShadow: d.isSelected ? '0 4px 12px rgba(98,33,40,0.24)' : 'var(--mera-shadow-sm)',
                                  display: 'flex',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 6,
                                  cursor: 'pointer',
                                  transition: 'all 0.16s ease',
                                }}
                              >
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', lineHeight: 1.15 }}>
                                  <span style={{ fontSize: 9, fontWeight: 700, opacity: d.isSelected ? 0.85 : 0.55, textTransform: 'uppercase' }}>
                                    {d.dow}
                                  </span>
                                  <span style={{ fontSize: 15, fontWeight: 800, marginTop: 1 }}>
                                    {d.dayNum}
                                  </span>
                                </div>
                                <span
                                  style={{
                                    fontSize: 9,
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: 999,
                                    whiteSpace: 'nowrap',
                                    background: d.isSelected
                                      ? 'rgba(255,255,255,0.2)'
                                      : d.count > 0
                                        ? 'var(--mera-accent-light)'
                                        : 'transparent',
                                    color: d.isSelected
                                      ? '#FFF'
                                      : d.count > 0
                                        ? 'var(--mera-gold)'
                                        : 'var(--mera-text-tertiary)',
                                  }}
                                >
                                  {d.count > 0 ? `${d.count} sesi` : d.isToday ? 'Hari ini' : '—'}
                                </span>
                              </button>
                            ))}
                          </div>

                          {/* Walk-in / Unscheduled Strip (if any) */}
                          {walkIns.length > 0 && (
                            <div
                              style={{
                                background: 'var(--mera-surface)',
                                border: '1px solid var(--mera-border)',
                                borderRadius: 16,
                                padding: '10px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--mera-gold)', letterSpacing: '0.06em' }}>
                                WALK-IN / TANPA JAM ({walkIns.length}):
                              </span>
                              {walkIns.map(r => {
                                const sm = getStatus(r.status)
                                return (
                                  <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => openDetail(r)}
                                    style={{
                                      padding: '5px 11px',
                                      borderRadius: 999,
                                      border: `1px solid ${sm.color}`,
                                      background: sm.bg,
                                      color: 'var(--mera-text-primary)',
                                      fontSize: 12,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {r.customer_name} • {(r.addons as BookingAddons | null)?.room ?? toStudioBucket(r)}
                                  </button>
                                )
                              })}
                            </div>
                          )}

                          {/* Multi-Room Resource Timeline Grid */}
                          <div
                            style={{
                              background: 'var(--mera-surface)',
                              border: '1px solid var(--mera-border)',
                              borderRadius: 22,
                              boxShadow: 'var(--mera-shadow-md)',
                              overflow: 'hidden',
                            }}
                          >
                            <div style={{ overflowX: 'auto' }}>
                              <div style={{ minWidth: 740 }}>
                                {/* Sticky Room Column Headers */}
                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: '74px repeat(3, minmax(0, 1fr))',
                                    background: 'var(--mera-surface-raised)',
                                    borderBottom: '1px solid var(--mera-border)',
                                  }}
                                >
                                  <div
                                    style={{
                                      padding: '14px 10px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: 10,
                                      fontWeight: 800,
                                      letterSpacing: '0.08em',
                                      color: 'var(--mera-text-tertiary)',
                                      borderRight: '1px solid var(--mera-border)',
                                    }}
                                  >
                                    WIB
                                  </div>
                                  {rooms.map((rm, idx) => {
                                    const roomCount = dayRegsAll.filter(r => rm.buckets.includes(toStudioBucket(r))).length
                                    return (
                                      <div
                                        key={rm.id}
                                        style={{
                                          padding: '13px 16px',
                                          borderRight: idx < rooms.length - 1 ? '1px solid var(--mera-border)' : 'none',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          gap: 8,
                                        }}
                                      >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                          <span
                                            style={{
                                              width: 10,
                                              height: 10,
                                              borderRadius: '50%',
                                              background: rm.accent,
                                              boxShadow: `0 0 10px ${rm.accent}`,
                                              flexShrink: 0,
                                            }}
                                          />
                                          <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                              {rm.label}
                                            </div>
                                            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>{rm.sub}</div>
                                          </div>
                                        </div>
                                        <span
                                          style={{
                                            fontSize: 11,
                                            fontWeight: 800,
                                            padding: '3px 9px',
                                            borderRadius: 999,
                                            background: 'var(--mera-surface)',
                                            border: '1px solid var(--mera-border)',
                                            color: 'var(--mera-text-primary)',
                                            flexShrink: 0,
                                          }}
                                        >
                                          {roomCount}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>

                                {/* Timeline Body + Live Red Current-Time Line (anchored inside matching slot row) */}
                                <div style={{ position: 'relative' }}>
                                  {activeSlots.map((slot, slotIdx) => {
                                    const slotMin = timeToMin(slot)
                                    const nextSlotMin = slotMin + 30
                                    const otsMidTime = getMidpointSlotTime(slot)
                                    const isLastSlot = slotIdx === activeSlots.length - 1
                                    const isNowInThisRow = showNowLine && (
                                      (wibTotalMin >= slotMin && wibTotalMin < nextSlotMin) ||
                                      (isLastSlot && wibTotalMin === nextSlotMin)
                                    )
                                    const nowRowPct = isNowInThisRow
                                      ? Math.min(100, Math.max(0, ((wibTotalMin - slotMin) / 30) * 100))
                                      : 0
                                    return (
                                      <div
                                        key={slot}
                                        style={{
                                          position: 'relative',
                                          display: 'grid',
                                          gridTemplateColumns: '74px repeat(3, minmax(0, 1fr))',
                                          minHeight: ROW_H,
                                          borderBottom: '1px solid var(--mera-border)',
                                        }}
                                      >
                                        {isNowInThisRow && (
                                          <div
                                            style={{
                                              position: 'absolute',
                                              top: `${nowRowPct}%`,
                                              left: 0,
                                              right: 0,
                                              transform: 'translateY(-50%)',
                                              zIndex: 15,
                                              pointerEvents: 'none',
                                              display: 'flex',
                                              alignItems: 'center',
                                            }}
                                          >
                                            <span
                                              style={{
                                                width: 66,
                                                marginLeft: 4,
                                                textAlign: 'center',
                                                fontSize: 10,
                                                fontWeight: 800,
                                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                background: '#EF4444',
                                                color: '#FFF',
                                                padding: '2px 5px',
                                                borderRadius: 999,
                                                boxShadow: '0 2px 10px rgba(239,68,68,0.55)',
                                              }}
                                            >
                                              {wibTimeLabel}
                                            </span>
                                            <div style={{ flex: 1, height: 2, background: '#EF4444', boxShadow: '0 0 8px rgba(239,68,68,0.6)' }} />
                                          </div>
                                        )}
                                        {/* 30-min real booking slot label */}
                                        <div
                                          style={{
                                            padding: '9px 8px',
                                            textAlign: 'center',
                                            fontSize: 12,
                                            fontWeight: slot.endsWith(':00') ? 800 : 600,
                                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                            color: slot.endsWith(':00') ? 'var(--mera-text-primary)' : 'var(--mera-text-tertiary)',
                                            borderRight: '1px solid var(--mera-border)',
                                            background: 'var(--mera-surface-raised)',
                                          }}
                                        >
                                          {slot}
                                        </div>

                                        {/* Studio cells */}
                                        {rooms.map((rm, idx) => {
                                          const slotRegs = dayRegsAll.filter(r => {
                                            if (!rm.buckets.includes(toStudioBucket(r)) || !r.preferred_time) return false
                                            const rMin = timeToMin(r.preferred_time)
                                            return rMin >= slotMin && rMin < nextSlotMin
                                          })
                                          return (
                                            <div
                                              key={rm.id}
                                              className="fresha-slot-cell"
                                              onClick={() => {
                                                if (slotRegs.length === 0) {
                                                  openManualModal({ room: rm.label, date: activeDate, time: slot })
                                                }
                                              }}
                                              style={{
                                                padding: '6px 8px 10px',
                                                borderRight: idx < rooms.length - 1 ? '1px solid var(--mera-border)' : 'none',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 5,
                                                cursor: slotRegs.length === 0 ? 'pointer' : 'default',
                                                position: 'relative',
                                              }}
                                            >
                                              {slotRegs.length === 0 ? (
                                                <div
                                                  className="fresha-slot-add"
                                                  style={{
                                                    height: '100%',
                                                    minHeight: ROW_H - 18,
                                                    borderRadius: 10,
                                                    border: '1px dashed var(--mera-border-strong)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    color: 'var(--mera-text-secondary)',
                                                  }}
                                                >
                                                  + Booking / OTS ({slot})
                                                </div>
                                              ) : (
                                                slotRegs.map(r => {
                                                  const sm = getStatus(r.status)
                                                  const addons = r.addons as BookingAddons | null
                                                  const isOtsBetween = r.preferred_time !== slot
                                                  return (
                                                    <div
                                                      key={r.id}
                                                      className="pos-agenda-card"
                                                      onClick={e => {
                                                        e.stopPropagation()
                                                        openDetail(r)
                                                      }}
                                                      style={{
                                                        background: sm.bg,
                                                        border: `1px solid ${sm.color}`,
                                                        borderLeft: `4px solid ${sm.color}`,
                                                        borderRadius: 11,
                                                        padding: '7px 9px',
                                                        cursor: 'pointer',
                                                      }}
                                                    >
                                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                                        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                          {r.customer_name}
                                                        </span>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                                                          {isOtsBetween && (
                                                            <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: 'var(--mera-accent)', color: '#F5D08A' }}>

                                                            </span>
                                                          )}
                                                          <span
                                                            style={{
                                                              fontSize: 9,
                                                              fontWeight: 800,
                                                              padding: '2px 7px',
                                                              borderRadius: 999,
                                                              background: sm.color,
                                                              color: '#FFF',
                                                            }}
                                                          >
                                                            {sm.label}
                                                          </span>
                                                        </div>
                                                      </div>
                                                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 3, fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                                        <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                                                          {r.preferred_time}
                                                        </span>
                                                        {r.instagram_handle && <span>@{r.instagram_handle.replace('@', '')}</span>}
                                                        {addons?.pax && <span>• {addons.pax} pax</span>}
                                                        {addons?.mpc_member_code && (
                                                          <span style={{ background: 'var(--mera-accent)', color: '#F5D08A', padding: '1px 6px', borderRadius: 999, fontSize: 9, fontWeight: 800 }}>
                                                            ★ Member Card
                                                          </span>
                                                        )}
                                                      </div>
                                                    </div>
                                                  )
                                                })
                                              )}

                                              {/* Between-slot (+) OTS quick button */}
                                              {!isLastSlot && (
                                                <button
                                                  type="button"
                                                  className="fresha-ots-btn"
                                                  title={`Tambah OTS di antara ${slot} – ${activeSlots[slotIdx + 1]} (${rm.label})`}
                                                  onClick={e => {
                                                    e.stopPropagation()
                                                    openManualModal({ room: rm.label, date: activeDate, time: otsMidTime })
                                                  }}
                                                  style={{
                                                    position: 'absolute',
                                                    right: 8,
                                                    bottom: 0,
                                                    transform: 'translateY(50%)',
                                                    zIndex: 8,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 3,
                                                    padding: '2px 8px',
                                                    borderRadius: 999,
                                                    border: '1px solid var(--mera-border-strong)',
                                                    background: 'var(--mera-surface)',
                                                    color: 'var(--mera-text-secondary)',
                                                    fontSize: 10,
                                                    fontWeight: 800,
                                                    cursor: 'pointer',
                                                    boxShadow: 'var(--mera-shadow-sm)',
                                                  }}
                                                >
                                                  <Plus size={12} />
                                                  <span></span>
                                                </button>
                                              )}
                                            </div>
                                          )
                                        })}
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })()}

                    {/* ── MONTH VIEW (Master-Detail Bento Split) ── */}
                    {calViewMode === 'month' && (
                      <div className="pos-schedule-split">
                        {/* Left: Calendar Grid */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div
                            style={{
                              background: 'var(--mera-surface)',
                              border: '1px solid var(--mera-border)',
                              borderRadius: 20,
                              boxShadow: 'var(--mera-shadow-sm)',
                              overflow: 'hidden',
                            }}
                          >
                            {/* Day-of-week header */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', background: 'var(--mera-surface-raised)', borderBottom: '1px solid var(--mera-border)' }}>
                              {DOW_LABELS.map((d, idx) => (
                                <div
                                  key={d}
                                  style={{
                                    padding: '11px 0',
                                    textAlign: 'center',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    letterSpacing: '0.08em',
                                    color: idx >= 4 ? 'var(--mera-gold)' : 'var(--mera-text-secondary)',
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  {d}
                                </div>
                              ))}
                            </div>

                            {/* Calendar cells */}
                            {calMonthLoading ? (
                              <div style={{ padding: 48, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>
                                Memuat kalender…
                              </div>
                            ) : (
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
                                {cells.map((date, i) => {
                                  if (!date) {
                                    return (
                                      <div
                                        key={`empty-${i}`}
                                        style={{
                                          minHeight: 96,
                                          borderBottom: '1px solid var(--mera-border)',
                                          borderRight: '1px solid var(--mera-border)',
                                          background: 'var(--mera-surface-raised)',
                                          opacity: 0.45,
                                        }}
                                      />
                                    )
                                  }
                                  const dayRegs = regsByDate(date)
                                  const isToday = date === today
                                  const isSelected = date === activeDate
                                  const dayNum = Number(date.slice(8))
                                  const maxShow = 3
                                  const overflow = dayRegs.length - maxShow

                                  return (
                                    <div
                                      key={date}
                                      className="pos-cal-cell"
                                      onClick={() => setCalSelectedDate(date)}
                                      style={{
                                        minHeight: 96,
                                        padding: '7px 6px 6px',
                                        borderBottom: '1px solid var(--mera-border)',
                                        borderRight: '1px solid var(--mera-border)',
                                        background: isSelected ? 'var(--mera-accent-light)' : 'transparent',
                                        boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--mera-accent-bright)' : 'none',
                                        cursor: 'pointer',
                                        position: 'relative',
                                      }}
                                    >
                                      {/* Day number + count badge */}
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                        <span
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            width: 24,
                                            height: 24,
                                            borderRadius: '50%',
                                            fontSize: 11,
                                            fontWeight: isToday || isSelected ? 800 : 600,
                                            background: isToday ? 'var(--mera-accent)' : 'transparent',
                                            color: isToday ? '#FFF' : isSelected ? 'var(--mera-text-primary)' : 'var(--mera-text-secondary)',
                                          }}
                                        >
                                          {dayNum}
                                        </span>
                                        {dayRegs.length > 0 && (
                                          <span
                                            style={{
                                              fontSize: 10,
                                              fontWeight: 700,
                                              padding: '1px 6px',
                                              borderRadius: 999,
                                              background: 'var(--mera-surface-raised)',
                                              color: 'var(--mera-text-secondary)',
                                            }}
                                          >
                                            {dayRegs.length}
                                          </span>
                                        )}
                                      </div>

                                      {/* Booking chips */}
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                        {dayRegs.slice(0, maxShow).map(r => {
                                          const sm = getStatus(r.status)
                                          return (
                                            <div
                                              key={r.id}
                                              onClick={e => { e.stopPropagation(); setCalSelectedDate(date); openDetail(r) }}
                                              style={{
                                                background: sm.bg,
                                                borderLeft: `2.5px solid ${sm.color}`,
                                                borderRadius: '0 6px 6px 0',
                                                padding: '2px 5px',
                                                cursor: 'pointer',
                                              }}
                                            >
                                              <p
                                                style={{
                                                  fontSize: 10,
                                                  fontWeight: 600,
                                                  whiteSpace: 'nowrap',
                                                  overflow: 'hidden',
                                                  textOverflow: 'ellipsis',
                                                  color: 'var(--mera-text-primary)',
                                                  lineHeight: 1.3,
                                                }}
                                              >
                                                {r.preferred_time ? `${r.preferred_time} ` : ''}{r.customer_name}
                                              </p>
                                            </div>
                                          )
                                        })}
                                        {overflow > 0 && (
                                          <p style={{ fontSize: 10, color: 'var(--mera-text-tertiary)', fontWeight: 700, padding: '1px 5px' }}>
                                            +{overflow} lagi
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>

                          {/* Status Legend */}
                          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingLeft: 4 }}>
                            {(['PENDING', 'VERIFIED', 'PROCESSED', 'COMPLETED', 'EXPIRED'] as const).map(k => {
                              const sm = statusMeta[k]
                              return (
                                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: 3, background: sm.color }} />
                                  <span style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>{sm.label}</span>
                                </div>
                              )
                            })}
                          </div>
                        </div>

                        {/* Right: Live Day Agenda Panel */}
                        <div
                          style={{
                            background: 'var(--mera-surface)',
                            border: '1px solid var(--mera-border)',
                            borderRadius: 20,
                            boxShadow: 'var(--mera-shadow-sm)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              padding: '15px 16px',
                              borderBottom: '1px solid var(--mera-border)',
                              background: 'var(--mera-surface-raised)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--mera-gold)', textTransform: 'uppercase' }}>
                                {activeDate === today ? 'AGENDA HARI INI' : 'AGENDA TANGGAL TERPILIH'}
                              </span>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '2px 9px',
                                  borderRadius: 999,
                                  background: 'var(--mera-accent)',
                                  color: '#FFF',
                                }}
                              >
                                {selectedRegs.length} sesi
                              </span>
                            </div>
                            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)', margin: '4px 0 0' }}>
                              {new Date(activeDate + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                            </h3>
                          </div>

                          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 580, overflowY: 'auto' }}>
                            {selectedRegs.length === 0 ? (
                              <div style={{ textAlign: 'center', padding: '32px 12px', color: 'var(--mera-text-tertiary)', fontSize: 13 }}>
                                Belum ada sesi terjadwal di tanggal ini.
                              </div>
                            ) : (
                              selectedRegs.map(r => {
                                const sm = getStatus(r.status)
                                const addons = r.addons as BookingAddons | null
                                const studioLabel = addons?.room ?? toStudioBucket(r)
                                return (
                                  <div
                                    key={r.id}
                                    onClick={() => openDetail(r)}
                                    className="pos-agenda-card"
                                    style={{
                                      background: 'var(--mera-surface-raised)',
                                      border: '1px solid var(--mera-border)',
                                      borderLeft: `3.5px solid ${sm.color}`,
                                      borderRadius: 14,
                                      padding: '11px 13px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 6,
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                      <span
                                        style={{
                                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                          fontSize: 12,
                                          fontWeight: 800,
                                          color: 'var(--mera-text-primary)',
                                        }}
                                      >
                                        {r.preferred_time ?? 'Walk-in'}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: 10,
                                          fontWeight: 800,
                                          padding: '2px 8px',
                                          borderRadius: 999,
                                          background: sm.bg,
                                          color: sm.color,
                                        }}
                                      >
                                        {sm.label}
                                      </span>
                                    </div>

                                    <div>
                                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                                        {r.customer_name}
                                      </div>
                                      {r.instagram_handle && (
                                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
                                          @{r.instagram_handle.replace('@', '')}
                                        </div>
                                      )}
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                      <span style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', padding: '2px 8px', borderRadius: 999, fontWeight: 600 }}>
                                        {studioLabel}
                                      </span>
                                      {addons?.pax && (
                                        <span style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', padding: '2px 8px', borderRadius: 999, fontWeight: 600 }}>
                                          {addons.pax} pax
                                        </span>
                                      )}
                                      {addons?.mpc_member_code && (
                                        <span style={{ background: 'var(--mera-accent-light)', color: 'var(--mera-gold)', padding: '2px 8px', borderRadius: 999, fontWeight: 700, fontSize: 10 }}>
                                          ★ Member Card
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* ═══════════════════════════════════════════════════════ */}
              {/* 2. BOOKING & POS — Modern 2-Zone Command Board          */}
              {/* ═══════════════════════════════════════════════════════ */}
              {view === 'booking' && (() => {
                const isRegPaid = (r: Registration) =>
                  transactions.some(t => t.status === 'PAID' && (t.registration_id === r.id || (!!r.session_id && t.session_id === r.session_id)))
                const pending = registrations.filter(r => r.status === 'PENDING' && !isRegPaid(r))
                const verified = registrations.filter(r => r.status === 'VERIFIED' && !isRegPaid(r))
                const processed = registrations.filter(r => r.status === 'PROCESSED' && !isRegPaid(r))
                const allQueue = [...processed, ...verified, ...pending]
                const activeTx = transactions.filter(t => t.status === 'ACTIVE')
                const paidTx = transactions.filter(t => t.status === 'PAID')
                const { cash: cashTotal, qris: qrisTotal } = calcMethodTotals(paidTx)
                const totalTodayPaid = cashTotal + qrisTotal

                const statusMap: Record<RegistrationStatus, { color: string; bg: string; label: string }> = {
                  PENDING: { color: '#D97706', bg: 'rgba(245,158,11,0.14)', label: 'Pending' },
                  VERIFIED: { color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', label: 'Verified' },
                  PROCESSED: { color: '#10B981', bg: 'rgba(16,185,129,0.16)', label: 'In Studio' },
                  COMPLETED: { color: '#059669', bg: 'rgba(5,150,105,0.14)', label: 'Selesai' },
                  EXPIRED: { color: '#EF4444', bg: 'rgba(239,68,68,0.14)', label: 'Expired' },
                }

                // Left queue tab uses existing bookingTab ('pending' | 'verified' | 'studio') or defaults to showing all active
                const activeQueueTab: 'all' | 'pending' | 'verified' | 'studio' =
                  bookingTab === 'pending' || bookingTab === 'verified' || bookingTab === 'studio' ? bookingTab : 'all'
                const activeTxTab: 'active' | 'paid' = bookingTab === 'paid' ? 'paid' : 'active'

                const visibleQueue =
                  activeQueueTab === 'pending'
                    ? pending
                    : activeQueueTab === 'verified'
                      ? verified
                      : activeQueueTab === 'studio'
                        ? processed
                        : allQueue

                const visibleTxs = activeTxTab === 'paid' ? paidTx : activeTx

                const actionBtn = (
                  label: string,
                  icon: React.ReactNode,
                  variant: 'primary' | 'success' | 'info' | 'subtle' | 'danger',
                  onClick: (e: React.MouseEvent) => void,
                ) => {
                  const styles: Record<typeof variant, React.CSSProperties> = {
                    primary: { background: 'var(--mera-accent)', color: '#FFF', border: '1px solid transparent' },
                    success: { background: '#10B981', color: '#06281E', border: '1px solid transparent' },
                    info: { background: 'rgba(59,130,246,0.16)', color: '#3B82F6', border: '1px solid rgba(59,130,246,0.35)' },
                    subtle: { background: 'var(--mera-surface)', color: 'var(--mera-text-secondary)', border: '1px solid var(--mera-border)' },
                    danger: { background: 'rgba(239,68,68,0.12)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.3)' },
                  }
                  return (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onClick(e) }}
                      disabled={actionLoading}
                      style={{
                        ...styles[variant],
                        borderRadius: 10,
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '6px 11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                        opacity: actionLoading ? 0.55 : 1,
                      }}
                    >
                      {icon}
                      {label}
                    </button>
                  )
                }

                // Modern Booking Card
                const bookingCard = (r: Registration) => {
                  const linkedTx = transactions.find(t => t.registration_id === r.id || t.session_id === r.session_id)
                  const isPaid = linkedTx?.status === 'PAID'
                  const isSelected = detailReg?.id === r.id
                  const sm = statusMap[r.status] ?? statusMap.PENDING
                  const addons = r.addons as BookingAddons | null
                  const isMemberBooking = Boolean(addons?.mpc_member_code)

                  return (
                    <div
                      key={r.id}
                      onClick={() => openDetail(r)}
                      className="pos-agenda-card"
                      style={{
                        background: isSelected
                          ? 'var(--mera-accent-light)'
                          : isMemberBooking
                          ? 'linear-gradient(135deg, rgba(122, 40, 50, 0.14) 0%, rgba(212, 168, 83, 0.08) 100%)'
                          : 'var(--mera-surface-raised)',
                        border: `1px solid ${
                          isSelected
                            ? 'var(--mera-accent-bright)'
                            : isMemberBooking
                            ? 'rgba(212, 168, 83, 0.45)'
                            : 'var(--mera-border)'
                        }`,
                        borderLeft: `4px solid ${isMemberBooking ? '#D4A853' : sm.color}`,
                        borderRadius: 15,
                        padding: '13px 15px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 9,
                      }}
                    >
                      {/* Dedicated Member Booking Banner + Clickable Rules */}
                      {isMemberBooking && addons?.mpc_member_code && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            flexWrap: 'wrap',
                            padding: '6px 10px',
                            borderRadius: 10,
                            background: 'rgba(212, 168, 83, 0.14)',
                            border: '1px solid rgba(212, 168, 83, 0.34)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.06em',
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: 'var(--mera-accent)',
                                color: '#F5D08A',
                              }}
                            >
                              ★ KHUSUS MEMBER
                            </span>
                            <span
                              style={{
                                fontSize: 11,
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                fontWeight: 800,
                                color: 'var(--mera-gold)',
                              }}
                            >
                              {addons.mpc_member_code}
                            </span>
                            {addons.mpc_benefit_claim && (
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: 'var(--mera-text-primary)',
                                }}
                              >
                                · 🎁 {addons.mpc_benefit_claim}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              setBookingMemberModalReg(r)
                            }}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 999,
                              border: '1px solid rgba(212, 168, 83, 0.55)',
                              background: 'var(--mera-surface)',
                              color: 'var(--mera-gold)',
                              fontSize: 11,
                              fontWeight: 800,
                              cursor: 'pointer',
                              flexShrink: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            ✦ Input Stamp / Benefit
                          </button>
                        </div>
                      )}

                      {/* Top Row: Name + Badges + Price */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)', letterSpacing: '-0.01em' }}>
                              {r.customer_name}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: sm.bg,
                                color: sm.color,
                              }}
                            >
                              {sm.label}
                            </span>
                            {r.checked_in_at && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: 'rgba(16,185,129,0.16)',
                                  color: '#10B981',
                                }}
                              >
                                ✓ Check-in {fmtTime(r.checked_in_at)}
                              </span>
                            )}
                            {!isMemberBooking && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation()
                                  setBookingMemberModalReg(r)
                                }}
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  border: '1px dashed rgba(212, 168, 83, 0.55)',
                                  background: 'rgba(212, 168, 83, 0.08)',
                                  color: 'var(--mera-gold)',
                                  cursor: 'pointer',
                                }}
                                title="Daftarkan atau hubungkan customer ini ke Méra Member Card"
                              >
                                + Jadikan Member
                              </button>
                            )}
                          </div>

                          {/* Metadata row */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 5, fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                            <span
                              style={{
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                fontWeight: 700,
                                color: !r.preferred_time ? '#D97706' : 'var(--mera-text-primary)',
                              }}
                            >
                              {r.preferred_time ?? 'OTS'}
                            </span>
                            <span>·</span>
                            <span style={{ fontWeight: 600, color: 'var(--mera-text-primary)' }}>
                              {addons?.room ?? toStudioBucket(r)}
                            </span>
                            {addons?.pax && (
                              <>
                                <span>·</span>
                                <span>{addons.pax} pax</span>
                              </>
                            )}
                            {r.instagram_handle && r.instagram_handle !== '-' && (
                              <>
                                <span>·</span>
                                <span>@{r.instagram_handle.replace('@', '')}</span>
                              </>
                            )}
                            <span>·</span>
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: 11,
                                color: r.booking_type === 'ONLINE_QRIS' ? '#3B82F6' : '#D97706',
                              }}
                            >
                              {r.booking_type === 'ONLINE_QRIS' ? '💳 QRIS' : '📌 Keep Slot'}
                            </span>
                          </div>
                        </div>

                        {linkedTx && (
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 800, color: isPaid ? '#10B981' : 'var(--mera-text-primary)' }}>
                              {fmtRp(linkedTx.total_amount)}
                            </div>
                            {r.session_id && (
                              <div style={{ fontSize: 10, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: 'var(--mera-text-tertiary)' }}>
                                {r.session_id}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* In-studio live add-ons stepper */}
                      {r.status === 'PROCESSED' && !isPaid && products.filter(p => p.is_addon && p.is_active).length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {products.filter(p => p.is_addon && p.is_active).map(addon => {
                            const qty = sessionAddons[addon.id] ?? 0
                            return (
                              <div
                                key={addon.id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  border: `1px solid ${qty > 0 ? '#10B981' : 'var(--mera-border)'}`,
                                  borderRadius: 10,
                                  background: qty > 0 ? 'rgba(16,185,129,0.14)' : 'var(--mera-surface)',
                                  overflow: 'hidden',
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation()
                                    setSessionAddons(prev => {
                                      const next = { ...prev }
                                      if ((next[addon.id] ?? 0) <= 1) delete next[addon.id]
                                      else next[addon.id] = (next[addon.id] ?? 0) - 1
                                      return next
                                    })
                                  }}
                                  disabled={qty === 0}
                                  style={{ width: 24, height: 24, border: 'none', background: 'transparent', color: qty > 0 ? '#10B981' : 'var(--mera-text-tertiary)', fontSize: 15, fontWeight: 700, cursor: qty > 0 ? 'pointer' : 'default', display: 'grid', placeItems: 'center' }}
                                >
                                  −
                                </button>
                                <span style={{ fontSize: 11, fontWeight: 700, padding: '0 4px', color: qty > 0 ? '#10B981' : 'var(--mera-text-secondary)', whiteSpace: 'nowrap' }}>
                                  {addon.nama}{qty > 0 ? ` ×${qty}` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation()
                                    setSessionAddons(prev => ({ ...prev, [addon.id]: (prev[addon.id] ?? 0) + 1 }))
                                  }}
                                  style={{ width: 24, height: 24, border: 'none', background: 'transparent', color: '#10B981', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'grid', placeItems: 'center' }}
                                >
                                  +
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid var(--mera-border)' }}>
                        {r.status === 'PENDING' && actionBtn('Verify', <Check size={12} />, 'info', () => advanceBooking(r, 'VERIFIED'))}
                        {r.status === 'VERIFIED' && actionBtn('Masuk Studio', <ChevronRight size={12} />, 'primary', () => advanceBooking(r, 'PROCESSED'))}
                        {r.status === 'VERIFIED' && actionBtn('Bayar', <CreditCard size={12} />, 'success', async () => {
                          const tx = await advanceBooking(r, 'PROCESSED')
                          if (tx) {
                            setPayTx(tx)
                            setShowPayModal(true)
                            setPaymentMethodPick(r.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null)
                            setDiscountInput('')
                            setDiscountReasonInput('')
                          }
                        })}
                        {r.status === 'PROCESSED' && !isPaid && linkedTx && actionBtn('Bayar', <CreditCard size={12} />, 'success', () => {
                          setPayTx(linkedTx)
                          setShowPayModal(true)
                          setPaymentMethodPick(r.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null)
                          setDiscountInput('')
                          setDiscountReasonInput('')
                        })}
                        {(r.status === 'PROCESSED' && isPaid && linkedTx) && actionBtn('Struk & DM', <Send size={12} />, 'success', () => openReceipt(linkedTx))}
                        {(r.status === 'COMPLETED' && linkedTx) && actionBtn('Struk & DM', <Send size={12} />, 'success', () => openReceipt(linkedTx))}
                        {!isPaid && r.status !== 'COMPLETED' && actionBtn('Reschedule', <Calendar size={12} />, 'subtle', () => openReschedule(r))}
                        {!isPaid && r.status !== 'COMPLETED' && actionBtn('Hapus', <X size={12} />, 'danger', () => handleDeleteBooking(r))}
                      </div>
                    </div>
                  )
                }

                // Modern Transaction Card
                const txCard = (t: Transaction) => {
                  const linkedReg = registrations.find(r => r.id === t.registration_id || r.session_id === t.session_id) ?? null
                  const txSessionArr: string[] = []
                  if (t.status === 'ACTIVE') {
                    Object.entries(sessionAddons).forEach(([idStr, qty]) => {
                      const prod = products.find(p => p.id === Number(idStr) && p.is_addon)
                      if (prod) for (let i = 0; i < qty; i++) txSessionArr.push(prod.nama)
                    })
                  }
                  const mergedRegForCalc = linkedReg && txSessionArr.length > 0
                    ? { ...linkedReg, addons: { ...(linkedReg.addons as BookingAddons | null), selected_addons: [...((linkedReg.addons as BookingAddons | null)?.selected_addons ?? []), ...txSessionArr] } } as Registration
                    : linkedReg
                  const items = calcLineItems(mergedRegForCalc)
                  const estimatedTotal = t.status === 'ACTIVE' ? items.reduce((s, i) => s + i.price, 0) : t.total_amount
                  const isPaid = t.status === 'PAID'

                  return (
                    <div
                      key={t.id}
                      onClick={() => linkedReg && openDetail(linkedReg)}
                      className="pos-agenda-card"
                      style={{
                        background: linkedReg && detailReg?.id === linkedReg.id ? 'var(--mera-accent-light)' : 'var(--mera-surface-raised)',
                        border: `1px solid ${linkedReg && detailReg?.id === linkedReg.id ? 'var(--mera-accent-bright)' : 'var(--mera-border)'}`,
                        borderLeft: `4px solid ${isPaid ? '#10B981' : '#D97706'}`,
                        borderRadius: 15,
                        padding: '13px 15px',
                        cursor: linkedReg ? 'pointer' : 'default',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {linkedReg?.customer_name ?? t.session_id}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 3, fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 600 }}>
                              {t.session_id}
                            </span>
                            <span>·</span>
                            <span>{fmtTime(t.created_at)}</span>
                            {t.payment_method ? (
                              <>
                                <span>·</span>
                                <span style={{ color: '#10B981', fontWeight: 700 }}>{formatTxPaymentBadge(t)}</span>
                              </>
                            ) : linkedReg?.booking_type ? (
                              <>
                                <span>·</span>
                                <span style={{ fontWeight: 700, color: linkedReg.booking_type === 'ONLINE_QRIS' ? '#3B82F6' : '#D97706' }}>
                                  {linkedReg.booking_type === 'ONLINE_QRIS' ? '💳 QRIS' : '📌 Keep Slot'}
                                </span>
                              </>
                            ) : null}
                            {t.discount_amount > 0 && (
                              <>
                                <span>·</span>
                                <span style={{ color: '#EF4444', fontWeight: 700 }}>−{fmtRp(t.discount_amount)}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div style={{ fontSize: 16, fontWeight: 800, color: isPaid ? '#10B981' : 'var(--mera-text-primary)', flexShrink: 0 }}>
                          {fmtRp(estimatedTotal)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        {t.status === 'ACTIVE' && actionBtn('Bayar Sekarang', <CreditCard size={12} />, 'success', () => {
                          setPayTx(t)
                          setShowPayModal(true)
                          const lr = registrations.find(r => r.id === t.registration_id)
                          setPaymentMethodPick(lr?.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null)
                          setDiscountInput('')
                          setDiscountReasonInput('')
                        })}
                        {t.status === 'PAID' && actionBtn('Struk & DM', <Send size={12} />, 'subtle', () => openReceipt(t))}
                      </div>
                    </div>
                  )
                }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {sessionIdCopied && (
                      <div style={{ position: 'fixed', top: 76, right: 24, background: 'var(--mera-accent)', color: '#fff', padding: '9px 16px', borderRadius: 12, fontSize: 12, fontWeight: 700, zIndex: 100, boxShadow: 'var(--mera-shadow-lg)' }}>
                        ✓ Session ID tersalin!
                      </div>
                    )}

                    {/* ── Top Command Bar: Quick Actions + Live Cash/QRIS Strip ── */}
                    <div
                      style={{
                        background: 'var(--mera-surface)',
                        border: '1px solid var(--mera-border)',
                        borderRadius: 20,
                        padding: '13px 16px',
                        boxShadow: 'var(--mera-shadow-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openManualModal()}
                          style={{
                            border: 'none',
                            borderRadius: 12,
                            padding: '9px 16px',
                            background: 'linear-gradient(135deg, var(--mera-accent) 0%, var(--mera-accent-bright) 100%)',
                            color: '#FFF',
                            fontSize: 12,
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer',
                            boxShadow: '0 6px 16px rgba(98,33,40,0.32)',
                          }}
                        >
                          <Plus size={15} /> Tambah OTS
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowQrScannerModal(true)}
                          style={{
                            border: '1px solid rgba(16,185,129,0.4)',
                            borderRadius: 12,
                            padding: '9px 15px',
                            background: 'rgba(16,185,129,0.12)',
                            color: '#10B981',
                            fontSize: 12,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer',
                          }}
                        >
                          <QrCode size={15} /> Scan QR Tiket
                        </button>
                      </div>

                      {/* Live Revenue & Queue Mini-Pills */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {[
                          { label: 'Cash', val: fmtRp(cashTotal), color: '#10B981' },
                          { label: 'QRIS / TF', val: fmtRp(qrisTotal), color: '#3B82F6' },
                          { label: 'Total Lunas', val: fmtRp(totalTodayPaid), color: 'var(--mera-gold)' },
                        ].map(item => (
                          <div
                            key={item.label}
                            style={{
                              background: 'var(--mera-surface-raised)',
                              border: '1px solid var(--mera-border)',
                              borderRadius: 12,
                              padding: '6px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 7,
                              fontSize: 11,
                            }}
                          >
                            <span style={{ color: 'var(--mera-text-secondary)', fontWeight: 600 }}>{item.label}</span>
                            <strong style={{ color: item.color, fontSize: 13 }}>{item.val}</strong>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* ── 2-Zone Command Split: Left (Antrean Studio) | Right (Kasir & Transaksi) ── */}
                    <div className="pos-board-split">
                      {/* LEFT ZONE: ANTREAN STUDIO */}
                      <section
                        style={{
                          background: 'var(--mera-surface)',
                          border: '1px solid var(--mera-border)',
                          borderRadius: 22,
                          boxShadow: 'var(--mera-shadow-sm)',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            padding: '14px 16px',
                            borderBottom: '1px solid var(--mera-border)',
                            background: 'var(--mera-surface-raised)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ClipboardList size={16} color="var(--mera-gold)" />
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
                              Antrean Studio
                            </h3>
                          </div>

                          {/* Queue stage tabs */}
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {(
                              [
                                { key: 'active', label: 'Semua', count: allQueue.length, color: 'var(--mera-text-primary)', match: activeQueueTab === 'all' },
                                { key: 'pending', label: 'Pending', count: pending.length, color: '#D97706', match: activeQueueTab === 'pending' },
                                { key: 'verified', label: 'Verified', count: verified.length, color: '#3B82F6', match: activeQueueTab === 'verified' },
                                { key: 'studio', label: 'In Studio', count: processed.length, color: '#10B981', match: activeQueueTab === 'studio' },
                              ] as const
                            ).map(t => (
                              <button
                                key={t.label}
                                type="button"
                                onClick={() => setBookingTab(t.key)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: 999,
                                  border: `1px solid ${t.match ? 'var(--mera-accent-bright)' : 'var(--mera-border)'}`,
                                  background: t.match ? 'var(--mera-accent)' : 'var(--mera-surface)',
                                  color: t.match ? '#FFF' : 'var(--mera-text-secondary)',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                }}
                              >
                                <span>{t.label}</span>
                                <span
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 800,
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    background: t.match ? 'rgba(255,255,255,0.22)' : 'var(--mera-surface-raised)',
                                    color: t.match ? '#FFF' : t.color,
                                  }}
                                >
                                  {t.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 'calc(100vh - 265px)', overflowY: 'auto' }}>
                          {visibleQueue.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--mera-text-tertiary)', fontSize: 13 }}>
                              Tidak ada antrean di status ini.
                            </div>
                          ) : (
                            visibleQueue.map(bookingCard)
                          )}
                        </div>
                      </section>

                      {/* RIGHT ZONE: KASIR & TRANSAKSI */}
                      <section
                        style={{
                          background: 'var(--mera-surface)',
                          border: '1px solid var(--mera-border)',
                          borderRadius: 22,
                          boxShadow: 'var(--mera-shadow-sm)',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            padding: '14px 16px',
                            borderBottom: '1px solid var(--mera-border)',
                            background: 'var(--mera-surface-raised)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <CreditCard size={16} color="#10B981" />
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
                              Kasir &amp; Transaksi
                            </h3>
                          </div>

                          <div style={{ display: 'flex', gap: 5 }}>
                            <button
                              type="button"
                              onClick={() => setBookingTab('active')}
                              style={{
                                padding: '5px 11px',
                                borderRadius: 999,
                                border: `1px solid ${activeTxTab === 'active' ? '#D97706' : 'var(--mera-border)'}`,
                                background: activeTxTab === 'active' ? 'rgba(245,158,11,0.18)' : 'var(--mera-surface)',
                                color: activeTxTab === 'active' ? '#D97706' : 'var(--mera-text-secondary)',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              Belum Bayar
                              <span style={{ fontWeight: 800 }}>({activeTx.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBookingTab('paid')}
                              style={{
                                padding: '5px 11px',
                                borderRadius: 999,
                                border: `1px solid ${activeTxTab === 'paid' ? '#10B981' : 'var(--mera-border)'}`,
                                background: activeTxTab === 'paid' ? 'rgba(16,185,129,0.18)' : 'var(--mera-surface)',
                                color: activeTxTab === 'paid' ? '#10B981' : 'var(--mera-text-secondary)',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              Lunas Hari Ini
                              <span style={{ fontWeight: 800 }}>({paidTx.length})</span>
                            </button>
                          </div>
                        </div>

                        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 'calc(100vh - 265px)', overflowY: 'auto' }}>
                          {visibleTxs.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--mera-text-tertiary)', fontSize: 13 }}>
                              {activeTxTab === 'paid' ? 'Belum ada transaksi lunas hari ini.' : 'Semua transaksi aktif sudah dibayar!'}
                            </div>
                          ) : (
                            visibleTxs.map(txCard)
                          )}
                        </div>
                      </section>
                    </div>
                  </div>
                )
              })()}

              {/* ═══════════════════════════════════════════════ */}
              {/* 4. FINANCE — Unified Today & Period Recap       */}
              {/* ═══════════════════════════════════════════════ */}
              {view === 'finance' && (() => {
                const { cash: cashTotal, qris: qrisTotal } = calcMethodTotals(txPaid)
                const discountTotal = transactions.filter((t) => t.status === 'PAID').reduce((s, t) => s + t.discount_amount, 0)
                const netRevenue = omzet - discountTotal
                const profit = netRevenue - expenseTotal
                const cashDrawer = cashTotal - expenseCash

                const activeFinanceTab: 'today' | 'period' = role === 'owner' ? financeTab : 'today'

                // ── Period (Monthly / Weekly / Custom) computations ──
                const monthPaid = monthTx.filter(t => t.status === 'PAID')
                const mGross = monthPaid.reduce((s, t) => s + t.total_amount, 0)
                const mDiscount = monthPaid.reduce((s, t) => s + t.discount_amount, 0)
                const mExpTotal = monthExp.reduce((s, e) => s + e.jumlah, 0)
                const mNet = mGross - mDiscount
                const mProfit = mNet - mExpTotal
                const { cash: mCash, qris: mQris } = calcMethodTotals(monthPaid)

                const dailyMap = new Map<string, { revenue: number; tx: number; expense: number }>()
                for (const t of monthPaid) {
                  const d = toWibDateKey(t.created_at)
                  const cur = dailyMap.get(d) ?? { revenue: 0, tx: 0, expense: 0 }
                  cur.revenue += Math.max(0, t.total_amount - (t.discount_amount ?? 0))
                  cur.tx += 1
                  dailyMap.set(d, cur)
                }
                for (const e of monthExp) {
                  const d = e.tanggal.slice(0, 10)
                  const cur = dailyMap.get(d) ?? { revenue: 0, tx: 0, expense: 0 }
                  cur.expense += e.jumlah
                  dailyMap.set(d, cur)
                }
                const dailyRows = [...dailyMap.entries()].sort((a, b) => b[0].localeCompare(a[0]))
                const maxDailyRev = Math.max(...dailyRows.map(([, v]) => v.revenue), 1)

                const payrollRows = crewList.map(c => {
                  const crewAtt = monthAtt.filter(a => a.crew_id === c.id)
                  const shifts = crewAtt.length
                  const totalBase = crewAtt.reduce((s, a) => s + a.base_rate, 0)
                  const totalPenalty = crewAtt.reduce((s, a) => s + a.penalty_amount, 0)
                  const totalBonus = crewAtt.reduce((s, a) => s + a.bonus_amount, 0)
                  const totalLate = crewAtt.reduce((s, a) => s + a.late_minutes, 0)
                  const net = c.status_gaji === 'INTERN' ? 0 : totalBase - totalPenalty + totalBonus
                  return { crew: c, shifts, totalBase, totalPenalty, totalBonus, totalLate, net }
                }).filter(r => r.shifts > 0).sort((a, b) => b.net - a.net)

                const totalPayroll = payrollRows.reduce((s, r) => s + r.net, 0)
                const netAfterPayroll = mProfit - totalPayroll

                const expByCat = new Map<string, number>()
                for (const e of monthExp) {
                  expByCat.set(e.kategori, (expByCat.get(e.kategori) ?? 0) + e.jumlah)
                }
                const mExpCash = monthExp.filter(e => (e.metode_bayar ?? 'CASH') === 'CASH').reduce((s, e) => s + e.jumlah, 0)
                const mExpQris = monthExp.filter(e => e.metode_bayar === 'QRIS').reduce((s, e) => s + e.jumlah, 0)

                const recapWeek = getWeekRange(weekOffset)
                const monthLabel = (() => {
                  if (recapMode === 'weekly') return recapWeek.label
                  if (recapMode === 'custom') {
                    const fmt = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
                    return `${fmt(customStart)} – ${fmt(customEnd)}`
                  }
                  const [y, m] = monthKey.split('-').map(Number)
                  const prevY = m === 1 ? y - 1 : y
                  const prevM = m === 1 ? 12 : m - 1
                  const dStart = new Date(prevY, prevM - 1, 26)
                  const dEnd = new Date(y, m - 1, 25)
                  const fmt = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
                  return `${fmt(dStart)} – ${fmt(dEnd)}`
                })()

                const changeMonth = (delta: number) => {
                  if (recapMode === 'weekly') {
                    const next = weekOffset + delta
                    setWeekOffset(next)
                    const wr = getWeekRange(next)
                    setMonthTx([]); setMonthExp([]); setMonthAtt([])
                    setMonthLoaded(false)
                    loadRecapRange(wr.start, wr.end)
                    return
                  }
                  const [y, m] = monthKey.split('-').map(Number)
                  const d = new Date(y, m - 1 + delta, 1)
                  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
                  setMonthKey(key)
                  setMonthTx([]); setMonthExp([]); setMonthAtt([])
                  setMonthLoaded(false)
                  loadMonthData(key)
                }

                const loadCustomRange = () => {
                  if (!customStart || !customEnd || customStart > customEnd) return
                  setMonthTx([]); setMonthExp([]); setMonthAtt([])
                  setMonthLoaded(false)
                  loadRecapRange(customStart, customEnd)
                }

                const finRow = (label: string, value: string, color?: string) => (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--mera-border)' }}>
                    <span style={{ fontSize: 13, color: 'var(--mera-text-secondary)' }}>{label}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: color ?? 'var(--mera-text-primary)' }}>{value}</span>
                  </div>
                )

                const inputStyle: React.CSSProperties = {
                  border: '1px solid var(--mera-border)',
                  borderRadius: 10,
                  background: 'var(--mera-surface-raised)',
                  color: 'var(--mera-text-primary)',
                  padding: '8px 10px',
                  fontSize: 12,
                  outline: 'none',
                }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* ── Top Finance Bar: Today vs Rekap & Payroll + Period Controls ── */}
                    <div
                      style={{
                        background: 'var(--mera-surface)',
                        border: '1px solid var(--mera-border)',
                        borderRadius: 20,
                        padding: '12px 16px',
                        boxShadow: 'var(--mera-shadow-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      {/* Sub-tab switch */}
                      <div
                        style={{
                          display: 'inline-flex',
                          background: 'var(--mera-surface-raised)',
                          border: '1px solid var(--mera-border)',
                          borderRadius: 12,
                          padding: 3,
                          gap: 3,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setFinanceTab('today')}
                          style={{
                            border: 'none',
                            borderRadius: 9,
                            padding: '7px 16px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: activeFinanceTab === 'today' ? 'var(--mera-accent)' : 'transparent',
                            color: activeFinanceTab === 'today' ? '#FFF' : 'var(--mera-text-secondary)',
                          }}
                        >
                          Hari Ini
                        </button>
                        {role === 'owner' && (
                          <button
                            type="button"
                            onClick={() => setFinanceTab('period')}
                            style={{
                              border: 'none',
                              borderRadius: 9,
                              padding: '7px 16px',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              background: activeFinanceTab === 'period' ? 'var(--mera-accent)' : 'transparent',
                              color: activeFinanceTab === 'period' ? '#FFF' : 'var(--mera-text-secondary)',
                            }}
                          >
                            Rekap &amp; Payroll
                          </button>
                        )}
                      </div>

                      {/* Right side controls */}
                      {activeFinanceTab === 'today' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                          <span>{txPaid.length} transaksi lunas</span>
                          <span>·</span>
                          <span>{attendance.filter(a => a.status === 'ACTIVE').length} kru aktif</span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          {/* Period mode pills */}
                          <div style={{ display: 'inline-flex', gap: 4, background: 'var(--mera-surface-raised)', padding: 3, borderRadius: 10, border: '1px solid var(--mera-border)' }}>
                            {(['monthly', 'weekly', 'custom'] as const).map(mode => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => {
                                  setRecapMode(mode)
                                  setMonthTx([]); setMonthExp([]); setMonthAtt([])
                                  setMonthLoaded(false)
                                  if (mode === 'monthly') loadMonthData(monthKey)
                                  else if (mode === 'weekly') {
                                    setWeekOffset(0)
                                    const wr = getWeekRange(0)
                                    loadRecapRange(wr.start, wr.end)
                                  }
                                }}
                                style={{
                                  border: 'none',
                                  borderRadius: 7,
                                  padding: '5px 11px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  background: recapMode === mode ? 'var(--mera-accent)' : 'transparent',
                                  color: recapMode === mode ? '#FFF' : 'var(--mera-text-secondary)',
                                }}
                              >
                                {mode === 'monthly' ? 'Bulanan' : mode === 'weekly' ? 'Mingguan' : 'Manual'}
                              </button>
                            ))}
                          </div>

                          {/* Date navigator */}
                          {recapMode !== 'custom' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => changeMonth(-1)}
                                style={{ border: '1px solid var(--mera-border)', background: 'var(--mera-surface-raised)', borderRadius: 9, padding: '6px 9px', color: 'var(--mera-text-primary)', cursor: 'pointer', display: 'inline-flex' }}
                              >
                                <ChevronLeft size={14} />
                              </button>
                              <span style={{ fontSize: 13, fontWeight: 800, minWidth: 168, textAlign: 'center', color: 'var(--mera-text-primary)' }}>
                                {monthLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => changeMonth(1)}
                                style={{ border: '1px solid var(--mera-border)', background: 'var(--mera-surface-raised)', borderRadius: 9, padding: '6px 9px', color: 'var(--mera-text-primary)', cursor: 'pointer', display: 'inline-flex' }}
                              >
                                <ChevronRight size={14} />
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} style={inputStyle} />
                              <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>s/d</span>
                              <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} style={inputStyle} />
                              <button
                                type="button"
                                onClick={loadCustomRange}
                                disabled={!customStart || !customEnd || customStart > customEnd}
                                style={{ background: 'var(--mera-accent)', border: 'none', borderRadius: 9, color: '#FFF', padding: '7px 13px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                              >
                                Muat
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ══════════ SUB-TAB A: HARI INI ══════════ */}
                    {activeFinanceTab === 'today' && (
                      <>
                        {/* 4 Hero Metric Cards */}
                        <div className="gc-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
                          {[
                            {
                              label: 'Net Revenue Hari Ini',
                              value: fmtRp(netRevenue),
                              sub: `Gross ${fmtRp(omzet)} · Diskon −${fmtRp(discountTotal)}`,
                              accent: 'var(--mera-text-primary)',
                            },
                            {
                              label: 'Sisa Kas Tunai di Laci',
                              value: fmtRp(cashDrawer),
                              sub: `Cash In ${fmtRp(cashTotal)} · Exp Cash −${fmtRp(expenseCash)}`,
                              accent: '#10B981',
                              highlight: true,
                            },
                            {
                              label: 'QRIS / Transfer Masuk',
                              value: fmtRp(qrisTotal),
                              sub: `Exp QRIS −${fmtRp(expenseQris)}`,
                              accent: '#3B82F6',
                            },
                            {
                              label: 'Net Profit Hari Ini',
                              value: fmtRp(profit),
                              sub: `Total Pengeluaran −${fmtRp(expenseTotal)}`,
                              accent: profit >= 0 ? '#10B981' : '#EF4444',
                            },
                          ].map(k => (
                            <div
                              key={k.label}
                              style={{
                                background: k.highlight ? 'rgba(16,185,129,0.1)' : 'var(--mera-surface)',
                                border: `1px solid ${k.highlight ? 'rgba(16,185,129,0.35)' : 'var(--mera-border)'}`,
                                borderRadius: 18,
                                padding: '15px 16px',
                                boxShadow: 'var(--mera-shadow-sm)',
                              }}
                            >
                              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>{k.label}</div>
                              <div style={{ fontSize: 22, fontWeight: 800, color: k.accent, marginTop: 4, letterSpacing: '-0.02em' }}>{k.value}</div>
                              <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 4 }}>{k.sub}</div>
                            </div>
                          ))}
                        </div>

                        {/* 3-Column Bento: Cash Register | Paid Transactions | Expenses */}
                        <div className="gc-finance-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
                          {/* Cash Register */}
                          <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, padding: '16px 18px', boxShadow: 'var(--mera-shadow-sm)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                              <Banknote size={16} color="#10B981" />
                              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Laci Kas &amp; Pembayaran</h3>
                            </div>
                            {finRow('Cash In (Pemasukan Tunai)', fmtRp(cashTotal))}
                            {finRow('Exp Cash Out', `−${fmtRp(expenseCash)}`, expenseCash > 0 ? '#D97706' : undefined)}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 12, margin: '10px 0' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#10B981' }}>💵 Sisa Kas Laci</span>
                              <span style={{ fontSize: 17, fontWeight: 800, color: '#10B981' }}>{fmtRp(cashDrawer)}</span>
                            </div>
                            {finRow('QRIS / Transfer In', fmtRp(qrisTotal), '#3B82F6')}
                            {finRow('Exp QRIS Out', `−${fmtRp(expenseQris)}`, expenseQris > 0 ? '#3B82F6' : undefined)}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>Total Gross Paid</span>
                              <span style={{ fontSize: 16, fontWeight: 800 }}>{fmtRp(omzet)}</span>
                            </div>
                          </section>

                          {/* Paid Transactions Today */}
                          <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, overflow: 'hidden', boxShadow: 'var(--mera-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ padding: '14px 16px', background: 'var(--mera-surface-raised)', borderBottom: '1px solid var(--mera-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Receipt size={16} color="var(--mera-gold)" />
                                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Transaksi Lunas</h3>
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999, background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', color: 'var(--mera-text-secondary)' }}>
                                {txPaid.length}
                              </span>
                            </div>
                            <div style={{ overflowY: 'auto', maxHeight: 420 }}>
                              {txPaid.length === 0 ? (
                                <p style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>Belum ada transaksi lunas hari ini.</p>
                              ) : (
                                txPaid.map((t) => {
                                  const txReg = registrations.find(r => r.id === t.registration_id || r.session_id === t.session_id) ?? null
                                  const txItems = calcLineItems(txReg)
                                  return (
                                    <div key={t.id} style={{ padding: '11px 16px', borderBottom: '1px solid var(--mera-border)' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {txReg?.customer_name ?? t.session_id}
                                          </div>
                                          <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
                                            {fmtTime(t.created_at)} · <strong style={{ color: '#10B981' }}>{formatTxPaymentBadge(t)}</strong>
                                          </div>
                                        </div>
                                        <span style={{ fontSize: 14, fontWeight: 800, flexShrink: 0 }}>{fmtRp(t.total_amount)}</span>
                                      </div>
                                      {txItems.length > 0 && (
                                        <div style={{ marginTop: 6, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                          {txItems.map((item, i) => (
                                            <span key={i} style={{ fontSize: 10, padding: '2px 7px', borderRadius: 999, background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                                              {item.label}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )
                                })
                              )}
                            </div>
                          </section>

                          {/* Today Expenses */}
                          <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, overflow: 'hidden', boxShadow: 'var(--mera-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ padding: '14px 16px', background: 'var(--mera-surface-raised)', borderBottom: '1px solid var(--mera-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Banknote size={16} color="#D97706" />
                                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Pengeluaran Hari Ini</h3>
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999, background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', color: '#D97706' }}>
                                {fmtRp(expenseTotal)}
                              </span>
                            </div>

                            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <input type="text" placeholder="Keterangan item" value={expenseItem} onChange={e => setExpenseItem(e.target.value)} style={{ ...inputStyle, flex: 2 }} />
                                <input type="number" placeholder="Harga" value={expensePrice} onChange={e => setExpensePrice(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                              </div>
                              <div className="gc-expense-form-row" style={{ display: 'flex', gap: 6 }}>
                                <select value={expenseCategory} onChange={e => setExpenseCategory(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
                                  <option value="" disabled>Kategori</option>
                                  <option value="Operasional">Operasional</option>
                                  <option value="Perlengkapan">Perlengkapan</option>
                                  <option value="Maintenance">Maintenance</option>
                                  <option value="Marketing">Marketing</option>
                                  <option value="Lainnya">Lainnya</option>
                                </select>
                                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                  {(['CASH', 'QRIS'] as const).map(m => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => setExpenseMetode(m)}
                                      style={{
                                        border: `1px solid ${expenseMetode === m ? (m === 'CASH' ? '#10B981' : '#3B82F6') : 'var(--mera-border)'}`,
                                        borderRadius: 9,
                                        padding: '7px 10px',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        background: expenseMetode === m ? (m === 'CASH' ? 'rgba(16,185,129,0.16)' : 'rgba(59,130,246,0.16)') : 'var(--mera-surface-raised)',
                                        color: expenseMetode === m ? (m === 'CASH' ? '#10B981' : '#3B82F6') : 'var(--mera-text-secondary)',
                                      }}
                                    >
                                      {m}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  disabled={!expenseItem.trim() || !expensePrice || !expenseCategory || expenseLoading}
                                  onClick={async () => {
                                    setExpenseLoading(true)
                                    const payload = {
                                      tanggal: todayKey(),
                                      keterangan: expenseItem.trim(),
                                      kategori: expenseCategory,
                                      metode_bayar: expenseMetode,
                                      jumlah: parseInt(expensePrice, 10) || 0,
                                    }
                                    const { data, error } = await supabase.from('expenses').insert(payload as never).select('*').single()
                                    if (error) {
                                      alert(`Gagal tambah expense: ${error.message}`)
                                    } else if (data) {
                                      setExpenses(prev => [data as Expense, ...prev])
                                      setExpenseItem('')
                                      setExpensePrice('')
                                      setExpenseCategory('')
                                      setExpenseMetode('CASH')
                                    }
                                    setExpenseLoading(false)
                                  }}
                                  style={{
                                    border: 'none',
                                    borderRadius: 10,
                                    background: expenseItem.trim() && expensePrice && expenseCategory ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                                    color: expenseItem.trim() && expensePrice && expenseCategory ? '#FFF' : 'var(--mera-text-tertiary)',
                                    padding: '8px 12px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>

                            <div style={{ overflowY: 'auto', maxHeight: 330 }}>
                              {expenses.length === 0 ? (
                                <p style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>Belum ada pengeluaran hari ini.</p>
                              ) : (
                                expenses.map((e) => (
                                  <div key={e.id} style={{ padding: '10px 16px', borderBottom: '1px solid var(--mera-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                    <div>
                                      <div style={{ fontSize: 13, fontWeight: 700 }}>{e.keterangan}</div>
                                      <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                                        {e.kategori}
                                        <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 999, fontSize: 10, fontWeight: 700, background: e.metode_bayar === 'QRIS' ? 'rgba(59,130,246,0.14)' : 'rgba(16,185,129,0.14)', color: e.metode_bayar === 'QRIS' ? '#3B82F6' : '#10B981' }}>
                                          {e.metode_bayar ?? 'CASH'}
                                        </span>
                                      </div>
                                    </div>
                                    <span style={{ fontSize: 13, fontWeight: 800, color: '#D97706' }}>{fmtRp(e.jumlah)}</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </section>
                        </div>
                      </>
                    )}

                    {/* ══════════ SUB-TAB B: REKAP & PAYROLL (OWNER ONLY) ══════════ */}
                    {activeFinanceTab === 'period' && (
                      monthLoading ? (
                        <div style={{ padding: 48, textAlign: 'center', color: 'var(--mera-text-tertiary)', background: 'var(--mera-surface)', borderRadius: 20, border: '1px solid var(--mera-border)' }}>
                          Memuat rekap {monthLabel}…
                        </div>
                      ) : (
                        <>
                          {/* 4 Executive Metric Cards */}
                          <div className="gc-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
                            {[
                              {
                                label: 'Net Revenue Periode',
                                value: fmtRp(mNet),
                                sub: `Gross ${fmtRp(mGross)} · Diskon −${fmtRp(mDiscount)}`,
                                accent: '#10B981',
                              },
                              {
                                label: 'Total Pengeluaran',
                                value: fmtRp(mExpTotal),
                                sub: `Cash ${fmtRp(mExpCash)} · QRIS ${fmtRp(mExpQris)}`,
                                accent: '#D97706',
                              },
                              {
                                label: 'Total Payroll Kru',
                                value: fmtRp(totalPayroll),
                                sub: `${payrollRows.length} kru tercatat shift`,
                                accent: '#3B82F6',
                              },
                              {
                                label: 'Profit Bersih (After Payroll)',
                                value: fmtRp(netAfterPayroll),
                                sub: `Cash ${fmtRp(mCash)} · QRIS/TF ${fmtRp(mQris)}`,
                                accent: netAfterPayroll >= 0 ? '#10B981' : '#EF4444',
                                highlight: true,
                              },
                            ].map(k => (
                              <div
                                key={k.label}
                                style={{
                                  background: k.highlight ? (netAfterPayroll >= 0 ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)') : 'var(--mera-surface)',
                                  border: `1px solid ${k.highlight ? (netAfterPayroll >= 0 ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)') : 'var(--mera-border)'}`,
                                  borderRadius: 18,
                                  padding: '15px 16px',
                                  boxShadow: 'var(--mera-shadow-sm)',
                                }}
                              >
                                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>{k.label}</div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: k.accent, marginTop: 4, letterSpacing: '-0.02em' }}>{k.value}</div>
                                <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 4 }}>{k.sub}</div>
                              </div>
                            ))}
                          </div>

                          {/* 2-Column Bento: Daily Revenue Chart | Period Expenses */}
                          <div className="gc-monthly-main-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                            {/* Daily Revenue */}
                            <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, padding: '16px 18px', boxShadow: 'var(--mera-shadow-sm)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <TrendingUp size={16} color="var(--mera-accent-bright)" />
                                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Omzet Harian ({monthPaid.length} tx)</h3>
                                </div>
                                <span style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                  💵 {fmtRp(mCash)} · 📱 {fmtRp(mQris)}
                                </span>
                              </div>
                              <div style={{ maxHeight: 360, overflowY: 'auto' }}>
                                {dailyRows.map(([day, v]) => (
                                  <div key={day} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px solid var(--mera-border)' }}>
                                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mera-text-secondary)', width: 52, flexShrink: 0 }}>
                                      {new Date(day + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', weekday: 'short' })}
                                    </span>
                                    <div style={{ flex: 1, height: 18, background: 'var(--mera-surface-raised)', borderRadius: 6, overflow: 'hidden' }}>
                                      <div style={{ height: '100%', width: `${(v.revenue / maxDailyRev) * 100}%`, background: 'linear-gradient(90deg, var(--mera-accent), var(--mera-accent-bright))', borderRadius: 6, transition: 'width 0.3s ease' }} />
                                    </div>
                                    <span style={{ fontSize: 12, fontWeight: 700, width: 82, textAlign: 'right', flexShrink: 0 }}>{fmtRp(v.revenue)}</span>
                                    <span style={{ fontSize: 10, color: 'var(--mera-text-tertiary)', width: 32, textAlign: 'right', flexShrink: 0 }}>{v.tx}tx</span>
                                  </div>
                                ))}
                                {dailyRows.length === 0 && <p style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>Belum ada transaksi pada periode ini.</p>}
                              </div>
                            </section>

                            {/* Period Expenses */}
                            <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, overflow: 'hidden', boxShadow: 'var(--mera-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
                              <div style={{ padding: '14px 16px', background: 'var(--mera-surface-raised)', borderBottom: '1px solid var(--mera-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <Banknote size={16} color="#D97706" />
                                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Pengeluaran Periode ({monthExp.length})</h3>
                                </div>
                                <span style={{ fontSize: 12, fontWeight: 800, color: '#D97706' }}>{fmtRp(mExpTotal)}</span>
                              </div>

                              {expByCat.size > 0 && (
                                <div style={{ padding: '10px 14px 4px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {[...expByCat.entries()].sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
                                    <span key={cat} style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'rgba(245,158,11,0.14)', color: '#D97706' }}>
                                      {cat} {fmtRp(amt)}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <input type="date" value={monthExpDate} onChange={e => setMonthExpDate(e.target.value)} style={{ ...inputStyle, flex: '0 0 128px' }} />
                                  <input type="text" placeholder="Keterangan item" value={monthExpItem} onChange={e => setMonthExpItem(e.target.value)} style={{ ...inputStyle, flex: 2 }} />
                                </div>
                                <div className="gc-expense-form-row" style={{ display: 'flex', gap: 6 }}>
                                  <input type="number" placeholder="Harga" value={monthExpPrice} onChange={e => setMonthExpPrice(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 80 }} />
                                  <select value={monthExpCategory} onChange={e => setMonthExpCategory(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
                                    <option value="" disabled>Kategori</option>
                                    <option value="Operasional">Operasional</option>
                                    <option value="Perlengkapan">Perlengkapan</option>
                                    <option value="Maintenance">Maintenance</option>
                                    <option value="Marketing">Marketing</option>
                                    <option value="Lainnya">Lainnya</option>
                                  </select>
                                  <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                                    {(['CASH', 'QRIS'] as const).map(m => (
                                      <button
                                        key={m}
                                        type="button"
                                        onClick={() => setMonthExpMetode(m)}
                                        style={{
                                          border: `1px solid ${monthExpMetode === m ? (m === 'CASH' ? '#10B981' : '#3B82F6') : 'var(--mera-border)'}`,
                                          borderRadius: 8,
                                          padding: '6px 9px',
                                          fontSize: 10,
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          background: monthExpMetode === m ? (m === 'CASH' ? 'rgba(16,185,129,0.16)' : 'rgba(59,130,246,0.16)') : 'var(--mera-surface-raised)',
                                          color: monthExpMetode === m ? (m === 'CASH' ? '#10B981' : '#3B82F6') : 'var(--mera-text-secondary)',
                                        }}
                                      >
                                        {m}
                                      </button>
                                    ))}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!monthExpItem.trim() || !monthExpPrice || !monthExpCategory || expenseLoading}
                                    onClick={async () => {
                                      setExpenseLoading(true)
                                      const { data, error } = await supabase.from('expenses').insert({
                                        tanggal: monthExpDate || todayKey(),
                                        keterangan: monthExpItem.trim(),
                                        kategori: monthExpCategory,
                                        metode_bayar: monthExpMetode,
                                        jumlah: parseInt(monthExpPrice, 10) || 0,
                                      } as never).select('*').single()
                                      if (error) { alert(`Gagal: ${error.message}`) }
                                      else if (data) {
                                        setMonthExp(prev => [data as Expense, ...prev])
                                        if ((data as Expense).tanggal === todayKey()) setExpenses(prev => [data as Expense, ...prev])
                                        setMonthExpItem(''); setMonthExpPrice(''); setMonthExpCategory(''); setMonthExpMetode('CASH')
                                      }
                                      setExpenseLoading(false)
                                    }}
                                    style={{
                                      border: 'none',
                                      borderRadius: 9,
                                      background: monthExpItem.trim() && monthExpPrice && monthExpCategory ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                                      color: monthExpItem.trim() && monthExpPrice && monthExpCategory ? '#FFF' : 'var(--mera-text-tertiary)',
                                      padding: '7px 11px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <Plus size={13} />
                                  </button>
                                </div>
                              </div>

                              <div style={{ overflowY: 'auto', maxHeight: 260 }}>
                                {monthExp.length === 0 ? (
                                  <p style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>Belum ada pengeluaran pada periode ini.</p>
                                ) : (
                                  monthExp.map(e => (
                                    <div key={e.id} style={{ padding: '9px 16px', borderBottom: '1px solid var(--mera-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <div>
                                        <div style={{ fontSize: 12, fontWeight: 700 }}>{e.keterangan}</div>
                                        <div style={{ fontSize: 10, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
                                          {e.tanggal} · {e.kategori}
                                          <span style={{ marginLeft: 5, padding: '1px 5px', borderRadius: 999, fontSize: 9, fontWeight: 700, background: e.metode_bayar === 'QRIS' ? 'rgba(59,130,246,0.14)' : 'rgba(16,185,129,0.14)', color: e.metode_bayar === 'QRIS' ? '#3B82F6' : '#10B981' }}>
                                            {e.metode_bayar ?? 'CASH'}
                                          </span>
                                        </div>
                                      </div>
                                      <span style={{ fontSize: 12, fontWeight: 800, color: '#D97706' }}>{fmtRp(e.jumlah)}</span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </section>
                          </div>

                          {/* Crew Payroll */}
                          <section style={{ background: 'var(--mera-surface)', border: '1px solid var(--mera-border)', borderRadius: 20, padding: '16px 18px', boxShadow: 'var(--mera-shadow-sm)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Users size={16} color="#3B82F6" />
                                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Crew Payroll ({payrollRows.length})</h3>
                              </div>
                              <span style={{ fontSize: 14, fontWeight: 800, color: '#3B82F6' }}>Total: {fmtRp(totalPayroll)}</span>
                            </div>

                            {/* Quick Crew Attendance Detail Picker */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14, padding: '9px 12px', background: 'var(--mera-surface-raised)', borderRadius: 12, border: '1px solid var(--mera-border)' }}>
                              <span style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 700 }}>Cek Detail Absensi Kru:</span>
                              {crewList.map(c => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => setSelectedCrewDetail(c)}
                                  style={{
                                    background: 'var(--mera-surface)',
                                    border: '1px solid var(--mera-border)',
                                    borderRadius: 999,
                                    padding: '4px 10px',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: 'var(--mera-text-primary)',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                >
                                  <span>👤 {c.nama}</span>
                                  <span style={{ opacity: 0.5, fontSize: 10 }}>↗</span>
                                </button>
                              ))}
                            </div>

                            <div className="gc-payroll-table-header" style={{ display: 'grid', gridTemplateColumns: '2fr 0.8fr 1fr 1fr 1fr 1fr 1.2fr 0.4fr', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--mera-border)' }}>
                              {['Crew', 'Shifts', 'Base', 'Late', 'Penalty', 'Bonus', 'Net Pay', ''].map(h => (
                                <span key={h} style={{ fontSize: 10, fontWeight: 800, color: 'var(--mera-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</span>
                              ))}
                            </div>

                            {payrollRows.map(r => {
                              const mLabel = new Date(monthKey + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
                              const handleDownload = async () => {
                                const el = payslipRef.current
                                if (!el) return
                                el.innerHTML = `
                                <div style="width:400px;padding:32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#fff;color:#1C1C1E;">
                                  <div style="text-align:center;margin-bottom:20px;">
                                    <img src="/mera-logo-black.png" style="height:32px;margin-bottom:8px;" />
                                    <h2 style="margin:0;font-size:16px;font-weight:700;">Slip Gaji</h2>
                                    <p style="margin:4px 0 0;font-size:12px;color:#888;">${escapeHtml(mLabel)}</p>
                                  </div>
                                  <div style="border-top:2px solid #622128;padding-top:16px;">
                                    <p style="margin:0 0 12px;font-size:14px;font-weight:700;">${escapeHtml(r.crew.nama)}${r.crew.status_gaji === 'INTERN' ? ' <span style="font-size:10px;color:#9BB8D0;background:rgba(155,184,208,0.15);padding:2px 8px;border-radius:10px;margin-left:8px;">INTERN</span>' : ''}</p>
                                    <table style="width:100%;border-collapse:collapse;font-size:13px;">
                                      <tr style="border-bottom:1px solid #eee;"><td style="padding:8px 0;color:#666;">Total Shift</td><td style="padding:8px 0;text-align:right;font-weight:600;">${r.shifts} shift</td></tr>
                                      <tr style="border-bottom:1px solid #eee;"><td style="padding:8px 0;color:#666;">Gaji Pokok</td><td style="padding:8px 0;text-align:right;font-weight:600;">${fmtRp(r.totalBase)}</td></tr>
                                      <tr style="border-bottom:1px solid #eee;"><td style="padding:8px 0;color:#666;">Keterlambatan</td><td style="padding:8px 0;text-align:right;color:${r.totalLate > 0 ? '#B8860B' : '#aaa'};">${r.totalLate} menit</td></tr>
                                      <tr style="border-bottom:1px solid #eee;"><td style="padding:8px 0;color:#666;">Potongan</td><td style="padding:8px 0;text-align:right;color:${r.totalPenalty > 0 ? '#C00' : '#aaa'};">${r.totalPenalty > 0 ? '−' + fmtRp(r.totalPenalty) : '—'}</td></tr>
                                      <tr style="border-bottom:1px solid #eee;"><td style="padding:8px 0;color:#666;">Bonus</td><td style="padding:8px 0;text-align:right;color:${r.totalBonus > 0 ? '#2E7D32' : '#aaa'};">${r.totalBonus > 0 ? '+' + fmtRp(r.totalBonus) : '—'}</td></tr>
                                      <tr><td style="padding:12px 0;font-weight:700;font-size:14px;">Total Diterima</td><td style="padding:12px 0;text-align:right;font-weight:700;font-size:16px;color:#622128;">${fmtRp(r.net)}</td></tr>
                                    </table>
                                  </div>
                                  <div style="margin-top:20px;padding-top:12px;border-top:1px solid #eee;text-align:center;">
                                    <p style="margin:0;font-size:10px;color:#aaa;">Dicetak oleh Méra OS · ${new Date().toLocaleDateString('id-ID')}</p>
                                  </div>
                                </div>`
                                const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 3, useCORS: true, logging: false })
                                const link = document.createElement('a')
                                link.download = `slip-gaji-${r.crew.nama.replace(/\s+/g, '-').toLowerCase()}-${monthKey}.png`
                                link.href = canvas.toDataURL('image/png')
                                link.click()
                                el.innerHTML = ''
                              }

                              return (
                                <div key={r.crew.id}>
                                  <div className="gc-payroll-row-desktop" style={{ display: 'grid', gridTemplateColumns: '2fr 0.8fr 1fr 1fr 1fr 1fr 1.2fr 0.4fr', gap: 8, padding: '11px 0', borderBottom: '1px solid var(--mera-border)', alignItems: 'center' }}>
                                    <div onClick={() => setSelectedCrewDetail(r.crew)} style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--mera-text-primary)' }}>{r.crew.nama}</span>
                                      <span style={{ fontSize: 10, color: '#3B82F6', background: 'rgba(59,130,246,0.14)', padding: '1px 6px', borderRadius: 999, fontWeight: 700 }}>Detail ↗</span>
                                      {r.crew.status_gaji === 'INTERN' && (
                                        <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: 'rgba(59,130,246,0.14)', color: '#3B82F6' }}>INTERN</span>
                                      )}
                                    </div>
                                    <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>{r.shifts}</span>
                                    <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>{fmtRp(r.totalBase)}</span>
                                    <span style={{ fontSize: 12, color: r.totalLate > 0 ? '#D97706' : 'var(--mera-text-tertiary)' }}>{r.totalLate}m</span>
                                    <span style={{ fontSize: 12, color: r.totalPenalty > 0 ? '#EF4444' : 'var(--mera-text-tertiary)' }}>{r.totalPenalty > 0 ? `−${fmtRp(r.totalPenalty)}` : '—'}</span>
                                    <span style={{ fontSize: 12, color: r.totalBonus > 0 ? '#10B981' : 'var(--mera-text-tertiary)' }}>{r.totalBonus > 0 ? `+${fmtRp(r.totalBonus)}` : '—'}</span>
                                    <span style={{ fontSize: 13, fontWeight: 800, color: r.crew.status_gaji === 'INTERN' ? 'var(--mera-text-tertiary)' : 'var(--mera-text-primary)' }}>{fmtRp(r.net)}</span>
                                    <button type="button" onClick={handleDownload} style={{ background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 8, cursor: 'pointer', padding: 6, color: 'var(--mera-text-secondary)', display: 'inline-flex', justifyContent: 'center' }} title="Download Slip Gaji">
                                      <Download size={13} />
                                    </button>
                                  </div>

                                  <div className="gc-payroll-card-mobile" style={{ padding: '12px 0', borderBottom: '1px solid var(--mera-border)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                      <div onClick={() => setSelectedCrewDetail(r.crew)} style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <span style={{ fontSize: 14, fontWeight: 700 }}>{r.crew.nama}</span>
                                        {r.crew.status_gaji === 'INTERN' && <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: 'rgba(59,130,246,0.14)', color: '#3B82F6' }}>INTERN</span>}
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ fontSize: 15, fontWeight: 800 }}>{fmtRp(r.net)}</span>
                                        <button type="button" onClick={handleDownload} style={{ background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 8, cursor: 'pointer', padding: '5px 7px', color: 'var(--mera-text-secondary)', display: 'inline-flex' }}>
                                          <Download size={13} />
                                        </button>
                                      </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                      <span>{r.shifts} shift</span>·<span>Base {fmtRp(r.totalBase)}</span>
                                      {r.totalLate > 0 && <span style={{ color: '#D97706' }}>· {r.totalLate}m late</span>}
                                      {r.totalPenalty > 0 && <span style={{ color: '#EF4444' }}>· −{fmtRp(r.totalPenalty)}</span>}
                                      {r.totalBonus > 0 && <span style={{ color: '#10B981' }}>· +{fmtRp(r.totalBonus)}</span>}
                                    </div>
                                  </div>
                                </div>
                              )
                            })}

                            {payrollRows.length === 0 && <p style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: 'var(--mera-text-tertiary)' }}>Belum ada data absensi pada periode ini.</p>}

                            <p style={{ marginTop: 12, fontSize: 11, color: 'var(--mera-text-tertiary)' }}>
                              Net Pay = Base Rate − Penalty + Bonus · Penalty = ⌊late_min / 10⌋ × Rp 5.000 · INTERN: Rp 0
                            </p>
                          </section>
                        </>
                      )
                    )}
                  </div>
                )
              })()}

              {/* ═══════════════════════════════════════════════ */}
              {/* 4a. MÉRA HAUSE CAFE POS                         */}
              {/* ═══════════════════════════════════════════════ */}
              {view === 'cafe_pos' && (
                <CafePosView
                  cashierName={activeCrew?.nama || (role === 'owner' ? 'Owner' : 'Kasir Méra Hause')}
                  cashierId={activeCrew?.id}
                  role={role}
                  onOpenAttendance={() => setView('attendance')}
                  onLogout={handleLogout}
                />
              )}

              {/* ═══════════════════════════════════════════════ */}
              {/* 4b. MPC MEMBERS & RECEIPT QUEUE                 */}
              {/* ═══════════════════════════════════════════════ */}
              {view === 'members' && (
                <MembersBoard
                  staffName={activeCrew?.nama || (role === 'owner' ? 'Owner' : 'Crew')}
                  defaultCrewLocation={isActiveCafeCrew || isHauseSubdomain ? 'Crew Méra Hause' : 'Crew Méra Self Studio'}
                />
              )}

              {/* ═══════════════════════════════════════════════ */}
              {/* 5. ATTENDANCE                                   */}
              {/* ═══════════════════════════════════════════════ */}
              {view === 'attendance' && (
                <AttendanceBoard onLogout={handleLogout} />
              )}
            </>
          )}
        </main>
      </div>

      {/* ─── Floating Bottom Dock (Mobile / Tablet <= 900px) ─── */}
      <nav className="pos-bottom-dock">
        {navItems.map((item) => {
          const active = view === item.key
          return (
            <button
              key={item.key}
              className={`pos-dock-btn${active ? ' is-active' : ''}`}
              onClick={() => setView(item.key)}
            >
              <span>{item.icon}</span>
              <span className="pos-dock-label">{item.label.split(' ')[0]}</span>
            </button>
          )
        })}
      </nav>

      {/* Hidden payslip render target */}
      <div ref={payslipRef} style={{ position: 'fixed', left: -9999, top: -9999 }} />

      {/* ═══════════════════════════════════════════════════ */}
      {/* PAYMENT METHOD PICKER MODAL                         */}
      {/* ═══════════════════════════════════════════════════ */}
      {showPayModal && payTx && (() => {
        const payReg = registrations.find(r => r.id === payTx.registration_id) ?? null
        // Build merged addons: booking add-ons + any add-ons added during session
        const sessionAddonsArr: string[] = [];
        Object.entries(sessionAddons).forEach(([idStr, qty]) => {
          const prod = products.find(p => p.id === Number(idStr) && p.is_addon)
          if (prod) {
            for (let i = 0; i < qty; i++) sessionAddonsArr.push(prod.nama)
          }
        })
        const bookingSelected = (payReg?.addons as BookingAddons | null)?.selected_addons ?? []
        const mergedAddons: BookingAddons = {
          ...(payReg?.addons as BookingAddons | null),
          selected_addons: [...bookingSelected, ...sessionAddonsArr],
        }
        const allItems = calcBookingLineItems(products, mergedAddons)
        const subtotal = allItems.reduce((s, i) => s + i.price, 0)
        const discountAmt = Math.max(0, Math.min(subtotal, parseInt(discountInput || '0', 10) || 0))
        const grandTotal = subtotal - discountAmt

        // For ONLINE_QRIS: use snapshotted online computed_price if present (so studio add-ons
        // added via detail drawer are still detected as unpaid!), falling back to baseTotal.
        const isOnlineQris = payReg?.booking_type === 'ONLINE_QRIS'
        const baseLineItems = calcBookingLineItems(products, payReg?.addons as BookingAddons | null)
        const baseTotal = baseLineItems.reduce((s, i) => s + i.price, 0)
        const snappedOnline = (payReg?.addons as BookingAddons | null)?.computed_price
        const prepaidOnlineAmt = isOnlineQris
          ? Math.min(grandTotal, (snappedOnline && snappedOnline > 0) ? snappedOnline : baseTotal)
          : 0
        const hasOnlinePrepaid = isOnlineQris && prepaidOnlineAmt > 0 && grandTotal > prepaidOnlineAmt
        const remainingToPay = hasOnlinePrepaid ? Math.max(0, grandTotal - prepaidOnlineAmt) : grandTotal

        // Multi-leg studio split payment state
        const studioLegsPaid = paySplitLegs.reduce((s, l) => s + l.amount, 0)
        const splitUnallocated = Math.max(0, remainingToPay - studioLegsPaid)

        const canPay = paySplitMode
          ? (splitUnallocated === 0 && (paySplitLegs.length > 0 || prepaidOnlineAmt > 0))
          : hasOnlinePrepaid
            ? (addonPaymentPick !== null || remainingToPay === 0)
            : paymentMethodPick !== null

        const activeCashTarget = paySplitMode
          ? paySplitLegs.filter(l => l.method === 'CASH').reduce((s, l) => s + l.amount, 0)
          : remainingToPay
        const showCashCalculator = paySplitMode
          ? activeCashTarget > 0
          : ((hasOnlinePrepaid && addonPaymentPick === 'CASH') || (!hasOnlinePrepaid && paymentMethodPick === 'CASH'))

        const closePayModal = () => {
          setShowPayModal(false)
          setPayTx(null)
          setSessionAddons({})
          setAddonPaymentPick(null)
          setCashReceivedInput('')
          setPaySplitMode(false)
          setPaySplitLegs([])
          setPayNewLegMethod('CASH')
          setPayNewLegAmount('')
        }

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
            <div style={{ width: 'min(440px, 100%)', maxHeight: '90vh', overflow: 'auto', borderRadius: 24, background: '#1C1C1E', border: '1px solid rgba(139,26,26,0.2)', boxShadow: '0 24px 48px rgba(0,0,0,0.5)' }}>
              <div style={{ padding: '20px 22px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>Payment</h3>
                <button onClick={closePayModal} style={{ border: 'none', background: 'rgba(255,255,255,0.06)', borderRadius: 20, width: 30, height: 30, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.4)', cursor: 'pointer' }}>
                  <X size={14} />
                </button>
              </div>

              {/* Customer info */}
              {payReg && (
                <div style={{ padding: '12px 22px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{payReg.customer_name}</span>
                    {payReg.instagram_handle && <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>@{payReg.instagram_handle.replace('@', '')}</span>}
                  </div>
                  <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)', marginTop: 2 }}>
                    {payTx.session_id} · <span style={{ color: 'rgba(255,255,255,0.5)', fontWeight: 500 }}>{(payReg.addons as BookingAddons | null)?.room ?? toStudioBucket(payReg)}</span>
                    {(payReg.addons as BookingAddons | null)?.pax ? <span> · {(payReg.addons as BookingAddons | null)?.pax} pax</span> : null}
                  </p>
                  <div style={{ marginTop: 6 }}>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      fontSize: 11, fontWeight: 700, letterSpacing: '0.03em',
                      padding: '3px 10px', borderRadius: 20,
                      background: payReg.booking_type === 'ONLINE_QRIS' ? 'rgba(155,184,208,0.15)' : 'rgba(224,184,138,0.15)',
                      color: payReg.booking_type === 'ONLINE_QRIS' ? '#9BB8D0' : '#E0B88A',
                      border: `1px solid ${payReg.booking_type === 'ONLINE_QRIS' ? 'rgba(155,184,208,0.3)' : 'rgba(224,184,138,0.3)'}`,
                    }}>
                      {payReg.booking_type === 'ONLINE_QRIS' ? '💳 Booking via Online QRIS' : '📌 Booking via Keep Slot'}
                    </span>
                  </div>
                </div>
              )}

              {/* Product breakdown */}
              <div style={{ padding: '16px 22px 0' }}>
                <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 8, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Products</p>
                {allItems.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.2)', padding: '8px 0' }}>No products linked — price will be manual</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {allItems.map((item, i) => (
                      <div key={`item-${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, color: item.label.toLowerCase().includes('cetak') || item.label.toLowerCase().includes('print') ? '#E0B88A' : 'rgba(255,255,255,0.7)' }}>{item.label}</span>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{fmtRp(item.price)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {/* Subtotal */}
                <div style={{ borderTop: '0.5px solid rgba(255,255,255,0.08)', marginTop: 10, paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Subtotal</span>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{fmtRp(subtotal)}</span>
                </div>
                {/* Pre-paid line for Online QRIS */}
                {hasOnlinePrepaid && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <span style={{ fontSize: 12, color: '#A8C5A0' }}>✅ Pre-paid via Online QRIS</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#A8C5A0' }}>−{fmtRp(prepaidOnlineAmt)}</span>
                  </div>
                )}
              </div>

              {/* Session Add-Ons */}
              {products.filter(p => p.is_addon && p.is_active).length > 0 && (
                <div style={{ padding: '12px 22px 0' }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Add-on Studio</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {products.filter(p => p.is_addon && p.is_active).map(addon => {
                      const qty = sessionAddons[addon.id] ?? 0
                      return (
                        <div
                          key={addon.id}
                          style={{
                            display: 'inline-flex', alignItems: 'center',
                            border: `1px solid ${qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.1)'}`,
                            borderRadius: 10,
                            background: qty > 0 ? 'rgba(168,197,160,0.12)' : 'rgba(255,255,255,0.03)',
                          }}
                        >
                          <button
                            type="button"
                            disabled={qty === 0}
                            onClick={() => setSessionAddons(prev => {
                              const next = { ...prev }
                              if ((next[addon.id] ?? 0) <= 1) delete next[addon.id]
                              else next[addon.id] = (next[addon.id] ?? 0) - 1
                              return next
                            })}
                            style={{ width: 26, height: 26, border: 'none', background: 'transparent', color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.2)', fontWeight: 700, cursor: qty > 0 ? 'pointer' : 'default' }}
                          >−</button>
                          <span style={{ fontSize: 11, fontWeight: 600, padding: '0 4px', color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.65)' }}>
                            {addon.nama}{qty > 0 ? ` ×${qty}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSessionAddons(prev => ({ ...prev, [addon.id]: (prev[addon.id] ?? 0) + 1 }))}
                            style={{ width: 26, height: 26, border: 'none', background: 'transparent', color: '#A8C5A0', fontWeight: 700, cursor: 'pointer' }}
                          >+</button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Discount */}
              <div style={{ padding: '12px 22px 0' }}>
                <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Discount</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="number"
                    placeholder="0"
                    value={discountInput}
                    onChange={e => setDiscountInput(e.target.value)}
                    style={{ flex: '0 0 110px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#fff', padding: '8px 10px', fontSize: 13, outline: 'none' }}
                  />
                  <input
                    type="text"
                    placeholder="Reason (optional)"
                    value={discountReasonInput}
                    onChange={e => setDiscountReasonInput(e.target.value)}
                    style={{ flex: 1, border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#fff', padding: '8px 10px', fontSize: 13, outline: 'none' }}
                  />
                </div>
                {discountAmt > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                    <span style={{ fontSize: 13, color: '#C89696' }}>Discount</span>
                    <span style={{ fontSize: 13, color: '#C89696', fontWeight: 600 }}>−{fmtRp(discountAmt)}</span>
                  </div>
                )}
              </div>

              {/* Payment method — single vs multi-leg split */}
              <div style={{ padding: '12px 22px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', margin: 0, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    {paySplitMode ? 'Split Pembayaran (Multi Metode)' : hasOnlinePrepaid ? 'Add-on payment method' : 'Payment method'}
                  </p>
                  {remainingToPay > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaySplitMode(prev => {
                          const next = !prev
                          if (next) {
                            setPayNewLegAmount(String(remainingToPay))
                            setPayNewLegMethod('CASH')
                          } else {
                            setPaySplitLegs([])
                          }
                          return next
                        })
                      }}
                      style={{
                        border: `1px solid ${paySplitMode ? '#E0B88A' : 'rgba(255,255,255,0.14)'}`,
                        borderRadius: 999,
                        padding: '3px 10px',
                        fontSize: 10,
                        fontWeight: 700,
                        background: paySplitMode ? 'rgba(224,184,138,0.16)' : 'rgba(255,255,255,0.04)',
                        color: paySplitMode ? '#E0B88A' : 'rgba(255,255,255,0.6)',
                        cursor: 'pointer',
                      }}
                    >
                      {paySplitMode ? '← 1 Metode' : '+ Split Bayar'}
                    </button>
                  )}
                </div>

                {paySplitMode ? (
                  <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(224,184,138,0.22)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Existing legs */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {hasOnlinePrepaid && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: 8, background: 'rgba(168,197,160,0.1)', fontSize: 12 }}>
                          <span style={{ color: '#A8C5A0', fontWeight: 600 }}>🌐 Online QRIS (Pre-paid)</span>
                          <span style={{ color: '#A8C5A0', fontWeight: 700 }}>{fmtRp(prepaidOnlineAmt)}</span>
                        </div>
                      )}
                      {paySplitLegs.map((leg, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', fontSize: 12 }}>
                          <span style={{ color: '#fff', fontWeight: 600 }}>{formatMethodShort(leg.method)}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ color: '#E0B88A', fontWeight: 700 }}>{fmtRp(leg.amount)}</span>
                            <button
                              type="button"
                              onClick={() => setPaySplitLegs(prev => prev.filter((_, i) => i !== idx))}
                              style={{ border: 'none', background: 'rgba(200,150,150,0.18)', color: '#C89696', borderRadius: 6, width: 20, height: 20, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'grid', placeItems: 'center' }}
                            >×</button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Add leg input */}
                    {splitUnallocated > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '0.5px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                          {(['CASH', 'QRIS', 'TRANSFER'] as PaymentMethod[]).map(m => {
                            const labels: Record<string, string> = { CASH: '💵 Cash', QRIS: '📱 QRIS', TRANSFER: '🏦 Transfer' }
                            const active = payNewLegMethod === m
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPayNewLegMethod(m)}
                                style={{
                                  border: `1px solid ${active ? '#E0B88A' : 'rgba(255,255,255,0.1)'}`,
                                  borderRadius: 10, padding: '8px 6px', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                                  background: active ? 'rgba(224,184,138,0.15)' : 'rgba(255,255,255,0.03)',
                                  color: active ? '#E0B88A' : 'rgba(255,255,255,0.6)',
                                }}
                              >{labels[m]}</button>
                            )
                          })}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="number"
                            placeholder={`Nominal (sisa ${splitUnallocated})`}
                            value={payNewLegAmount}
                            onChange={e => setPayNewLegAmount(e.target.value)}
                            style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 13, fontWeight: 700, outline: 'none' }}
                          />
                          <button
                            type="button"
                            onClick={() => setPayNewLegAmount(String(splitUnallocated))}
                            style={{ padding: '0 10px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                          >Sisa</button>
                          <button
                            type="button"
                            onClick={() => {
                              const amt = Math.min(splitUnallocated, parseInt(payNewLegAmount || '0', 10) || 0)
                              if (amt <= 0) return
                              const nextLegs = [...paySplitLegs, { method: payNewLegMethod, amount: amt }]
                              setPaySplitLegs(nextLegs)
                              const nextRem = Math.max(0, remainingToPay - nextLegs.reduce((s, l) => s + l.amount, 0))
                              setPayNewLegAmount(nextRem > 0 ? String(nextRem) : '')
                              setPayNewLegMethod(payNewLegMethod === 'CASH' ? 'QRIS' : 'CASH')
                            }}
                            style={{ padding: '0 12px', borderRadius: 10, border: 'none', background: '#E0B88A', color: '#000', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >+ Tambah</button>
                        </div>
                      </div>
                    )}

                    {/* Remaining unallocated indicator */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, paddingTop: 4 }}>
                      <span style={{ color: splitUnallocated === 0 ? '#A8C5A0' : '#E0B88A', fontWeight: 600 }}>
                        {splitUnallocated === 0 ? '✅ Semua nominal sudah terbagi' : 'Sisa belum terbagi'}
                      </span>
                      <span style={{ color: splitUnallocated === 0 ? '#A8C5A0' : '#E0B88A', fontWeight: 800 }}>{fmtRp(splitUnallocated)}</span>
                    </div>
                  </div>
                ) : hasOnlinePrepaid ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    {(['CASH', 'QRIS', 'TRANSFER'] as PaymentMethod[]).map((m) => {
                      const labels: Record<string, string> = { CASH: '💵 Cash', QRIS: '📱 QRIS', TRANSFER: '🏦 Transfer' }
                      const selected = addonPaymentPick === m
                      return (
                        <button
                          key={m}
                          onClick={() => {
                            setAddonPaymentPick(m)
                            if (m !== 'CASH') setCashReceivedInput('')
                          }}
                          style={{
                            border: `1.5px solid ${selected ? '#E0B88A' : 'rgba(255,255,255,0.08)'}`,
                            borderRadius: 14,
                            background: selected ? 'rgba(224,184,138,0.12)' : 'rgba(255,255,255,0.04)',
                            color: '#fff',
                            padding: '14px 12px',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {labels[m]}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {(['CASH', 'QRIS', 'TRANSFER', 'ONLINE_QRIS'] as PaymentMethod[]).map((m) => {
                      const labels: Record<PaymentMethod, string> = { CASH: '💵 Cash', QRIS: '📱 QRIS', TRANSFER: '🏦 Transfer', ONLINE_QRIS: '🌐 Online QRIS' }
                      const selected = paymentMethodPick === m
                      return (
                        <button
                          key={m}
                          onClick={() => {
                            setPaymentMethodPick(m)
                            if (m !== 'CASH') setCashReceivedInput('')
                          }}
                          style={{
                            border: `1.5px solid ${selected ? '#622128' : 'rgba(255,255,255,0.08)'}`,
                            borderRadius: 14,
                            background: selected ? 'rgba(139,26,26,0.15)' : 'rgba(255,255,255,0.04)',
                            color: '#fff',
                            padding: '14px 12px',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {labels[m]}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Cash Received & Change Calculation */}
              {showCashCalculator && (
                <div style={{ padding: '12px 22px 0' }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    Uang Cash Diterima & Kembalian {paySplitMode ? `(Porsi Cash: ${fmtRp(activeCashTarget)})` : ''}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input
                      type="number"
                      placeholder="Nominal Cash Diterima (Rp)"
                      value={cashReceivedInput}
                      onChange={e => setCashReceivedInput(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(224,184,138,0.3)', background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 14, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                    />
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {[activeCashTarget, 50000, 100000, 150000, 200000].filter((val, idx, self) => val > 0 && self.indexOf(val) === idx).map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setCashReceivedInput(String(val))}
                          style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 600, background: cashReceivedInput === String(val) ? '#E0B88A' : 'rgba(255,255,255,0.06)', color: cashReceivedInput === String(val) ? '#000' : '#fff', cursor: 'pointer' }}
                        >
                          {val === activeCashTarget ? 'Pas' : fmtRp(val)}
                        </button>
                      ))}
                    </div>
                    {(() => {
                      const received = parseInt(cashReceivedInput, 10) || 0
                      if (received >= activeCashTarget && activeCashTarget > 0) {
                        const change = received - activeCashTarget
                        return (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(168,197,160,0.15)', border: '1px solid rgba(168,197,160,0.3)', borderRadius: 10, padding: '8px 12px', marginTop: 2 }}>
                            <span style={{ fontSize: 13, color: '#A8C5A0', fontWeight: 600 }}>💵 Kembalian:</span>
                            <span style={{ fontSize: 16, color: '#A8C5A0', fontWeight: 800 }}>{fmtRp(change)}</span>
                          </div>
                        )
                      } else if (received > 0 && received < activeCashTarget) {
                        return (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(200,150,150,0.15)', border: '1px solid rgba(200,150,150,0.3)', borderRadius: 10, padding: '8px 12px', marginTop: 2 }}>
                            <span style={{ fontSize: 12, color: '#C89696', fontWeight: 600 }}>⚠️ Kurang:</span>
                            <span style={{ fontSize: 13, color: '#C89696', fontWeight: 800 }}>{fmtRp(activeCashTarget - received)}</span>
                          </div>
                        )
                      }
                      return null
                    })()}
                  </div>
                </div>
              )}

              {/* Grand total */}
              <div style={{ padding: '14px 22px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '0.5px solid rgba(255,255,255,0.06)', marginTop: 14 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>Total</span>
                <span style={{ fontSize: 24, fontWeight: 800, color: '#A8C5A0' }}>{fmtRp(grandTotal)}</span>
              </div>

              {/* Remaining to pay (when Online QRIS pre-paid) */}
              {hasOnlinePrepaid && (
                <div style={{ padding: '0 22px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#E0B88A' }}>Remaining to pay</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: '#E0B88A' }}>{fmtRp(remainingToPay)}</span>
                </div>
              )}

              <div style={{ padding: '0 22px 22px' }}>
                <button
                  onClick={() => {
                    const recVal = parseInt(cashReceivedInput, 10) || 0
                    const changeVal = Math.max(0, recVal - activeCashTarget)
                    if (paySplitMode) {
                      const allLegs: PaymentLeg[] = [
                        ...(hasOnlinePrepaid ? [{ method: 'ONLINE_QRIS' as PaymentMethod, amount: prepaidOnlineAmt }] : []),
                        ...paySplitLegs,
                      ]
                      const primary = allLegs[0]?.method ?? 'CASH'
                      markTxPaid(payTx, primary, grandTotal, discountAmt, discountReasonInput, {
                        legs: allLegs,
                        cashReceived: recVal > 0 ? recVal : undefined,
                        changeAmt: recVal > 0 ? changeVal : undefined,
                      }, mergedAddons)
                    } else if (hasOnlinePrepaid) {
                      const allLegs: PaymentLeg[] = [
                        { method: 'ONLINE_QRIS', amount: prepaidOnlineAmt },
                        ...(remainingToPay > 0 ? [{ method: addonPaymentPick ?? 'CASH', amount: remainingToPay }] : []),
                      ]
                      markTxPaid(payTx, 'ONLINE_QRIS', grandTotal, discountAmt, discountReasonInput, {
                        legs: allLegs,
                        cashReceived: recVal > 0 ? recVal : undefined,
                        changeAmt: recVal > 0 ? changeVal : undefined,
                      }, mergedAddons)
                    } else if (paymentMethodPick) {
                      markTxPaid(payTx, paymentMethodPick, grandTotal, discountAmt, discountReasonInput, {
                        legs: [{ method: paymentMethodPick, amount: grandTotal }],
                        cashReceived: recVal > 0 ? recVal : undefined,
                        changeAmt: recVal > 0 ? changeVal : undefined,
                      }, mergedAddons)
                    }
                  }}
                  disabled={!canPay || actionLoading}
                  style={{
                    width: '100%',
                    border: 'none',
                    borderRadius: 14,
                    background: canPay ? '#622128' : 'rgba(255,255,255,0.06)',
                    color: canPay ? '#fff' : 'rgba(255,255,255,0.2)',
                    padding: '14px',
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: canPay ? 'pointer' : 'default',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {actionLoading ? 'Processing...' : paySplitMode
                    ? `Konfirmasi Split ${fmtRp(grandTotal)}`
                    : hasOnlinePrepaid
                      ? (remainingToPay > 0 ? `Pay Add-ons ${fmtRp(remainingToPay)}` : `Confirm ${fmtRp(grandTotal)}`)
                      : `Pay ${fmtRp(grandTotal)}`
                  }
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ═══════════════════════════════════════════════════ */}
      {/* RECEIPT + INSTAGRAM DM MODAL                        */}
      {/* ═══════════════════════════════════════════════════ */}
      {showReceiptModal && receiptTx && (() => {
        const reg = receiptReg
        const tx = receiptTx
        const igHandle = reg?.instagram_handle?.replace('@', '') ?? ''
        const igDmUrl = igHandle ? `https://ig.me/m/${igHandle}` : ''
        const receiptLineItems = calcLineItems(reg)
        const receiptSubtotal = receiptLineItems.reduce((s, i) => s + i.price, 0)
        const splitLegs = parseSplitNote(tx.discount_reason)
        const txPaymentLegs = getTxPaymentLegs(tx)
        const cashNote = parsePaymentCashNote(tx.discount_reason)
        const splitNote = splitLegs
          ? splitLegs.map(l => `${formatMethodShort(l.method)} ${fmtRp(l.amount)}`).join(' + ')
          : null

        // Draft add-ons price diff (for post-payment add-on purchases with separate payment method!)
        const draftSelectedArr: string[] = []
        Object.entries(txEditAddons).forEach(([name, qty]) => {
          for (let i = 0; i < qty; i++) draftSelectedArr.push(name)
        })
        const savedSelectedArr = (reg?.addons as BookingAddons | null)?.selected_addons ?? []
        const addonsDirty = JSON.stringify([...draftSelectedArr].sort()) !== JSON.stringify([...savedSelectedArr].sort())
        const draftItems = reg ? calcBookingLineItems(products, { ...(reg.addons as BookingAddons | null), selected_addons: draftSelectedArr }) : []
        const draftTotal = draftItems.reduce((s, i) => s + i.price, 0)
        const draftNet = Math.max(0, draftTotal - (tx.discount_amount ?? 0))
        const alreadyPaidTotal = txPaymentLegs.reduce((s, l) => s + l.amount, 0)
        const addonsPriceDelta = addonsDirty ? draftNet - alreadyPaidTotal : 0

        const downloadReceiptPng = async () => {
          if (!receiptRef.current) return
          const canvas = await html2canvas(receiptRef.current, {
            backgroundColor: '#ffffff',
            scale: 3,
            useCORS: true,
            logging: false,
          })
          const link = document.createElement('a')
          link.download = `receipt-${tx.session_id}.png`
          link.href = canvas.toDataURL('image/png')
          link.click()
        }

        const handleCopyAndOpen = async () => {
          await copyToClipboard(editableDmMessage)
          setDmCopied(true)
          setTimeout(() => setDmCopied(false), 3000)
          if (igDmUrl) {
            setTimeout(() => window.open(igDmUrl, '_blank'), 300)
          }
        }

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 16 }}>
            <div style={{ width: 'min(420px, 100%)', maxHeight: '90vh', overflow: 'auto', borderRadius: 24, background: '#1C1C1E', border: '1px solid rgba(139,26,26,0.2)', boxShadow: '0 24px 48px rgba(0,0,0,0.5)' }}>

              {/* Compact header */}
              <div style={{ padding: '20px 22px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 12, background: 'rgba(168,197,160,0.15)', display: 'grid', placeItems: 'center' }}>
                    <CheckCircle2 size={18} style={{ color: '#A8C5A0' }} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: 17, fontWeight: 700 }}>Payment Complete</h3>
                    <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>{tx.session_id}</p>
                  </div>
                </div>
                <button onClick={() => setShowReceiptModal(false)} style={{ border: 'none', background: 'rgba(255,255,255,0.06)', borderRadius: 20, width: 30, height: 30, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.4)', cursor: 'pointer' }}>
                  <X size={14} />
                </button>
              </div>

              {/* Compact summary strip */}
              <div style={{ padding: '14px 22px 0' }}>
                <div style={{ background: 'rgba(168,197,160,0.08)', border: '1px solid rgba(168,197,160,0.15)', borderRadius: 14, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>{reg?.customer_name ?? '—'}</p>
                    <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', margin: '2px 0 0' }}>
                      {igHandle ? `@${igHandle}` : 'No IG'} · {reg ? toStudioBucket(reg) : '—'}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: 20, fontWeight: 800, color: '#A8C5A0', margin: 0 }}>{fmtRp(tx.total_amount - tx.discount_amount)}</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', marginTop: 2 }}>
                      {tx.discount_amount > 0 && <span style={{ fontSize: 10, color: '#C89696' }}>−{fmtRp(tx.discount_amount)} disc.</span>}
                      <StatusPill label={formatTxPaymentBadge(tx)} color="#A8C5A0" />
                    </div>
                  </div>
                </div>
                {splitNote && (
                  <p style={{ fontSize: 11, color: '#E0B88A', marginTop: 6, textAlign: 'center', fontWeight: 600 }}>Split: {splitNote}</p>
                )}
              </div>

              {/* Line items breakdown */}
              {receiptLineItems.length > 0 && (
                <div style={{ padding: '10px 22px 0' }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Rincian Item</p>
                  <div style={{ background: 'rgba(255,255,255,0.02)', borderRadius: 12, padding: '10px 14px', border: '0.5px solid rgba(255,255,255,0.06)' }}>
                    {receiptLineItems.map((item, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: i < receiptLineItems.length - 1 ? 5 : 0 }}>
                        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>{item.label}</span>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtRp(item.price)}</span>
                      </div>
                    ))}
                    {receiptLineItems.length > 1 && (
                      <div style={{ borderTop: '0.5px solid rgba(255,255,255,0.07)', marginTop: 6, paddingTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>Subtotal</span>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtRp(receiptSubtotal)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── Edit Transaksi ── */}
              <div style={{ padding: '12px 22px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', margin: 0 }}>Edit Transaksi</p>
                  {txEditSaveState === 'saving' && <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.04em' }}>Menyimpan…</span>}
                  {txEditSaveState === 'saved' && <span style={{ fontSize: 10, color: '#A8C5A0', letterSpacing: '0.04em' }}>✓ Tersimpan</span>}
                  {txEditSaveState === 'error' && <span style={{ fontSize: 10, color: '#C89696', letterSpacing: '0.04em' }}>✕ Gagal simpan</span>}
                </div>
                <div style={{ background: 'rgba(255,255,255,0.02)', borderRadius: 14, padding: '14px 16px', border: '0.5px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', gap: 12 }}>

                  {/* Payment method / Payment Ledger */}
                  <div>
                    <p style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
                      {splitLegs ? 'Riwayat Pembayaran (Split)' : 'Metode Bayar'}
                    </p>
                    {splitLegs ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {splitLegs.map((leg, idx) => (
                          <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '0.5px solid rgba(255,255,255,0.08)' }}>
                            <select
                              value={leg.method}
                              onChange={e => {
                                const updatedLegs = splitLegs.map((l, i) => i === idx ? { ...l, method: e.target.value as PaymentMethod } : l)
                                const nextReason = buildDiscountReason(txEditDiscountReason, updatedLegs, cashNote)
                                saveTxEdit(tx.id, { payment_method: updatedLegs[0].method, discount_reason: nextReason })
                              }}
                              style={{ background: '#2C2C2E', color: '#fff', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, padding: '4px 8px', fontSize: 12, fontWeight: 600 }}
                            >
                              <option value="ONLINE_QRIS">🌐 Online QRIS</option>
                              <option value="CASH">💵 Cash</option>
                              <option value="QRIS">📱 QRIS</option>
                              <option value="TRANSFER">🏦 Transfer</option>
                            </select>
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#A8C5A0' }}>{fmtRp(leg.amount)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {(['CASH', 'TRANSFER', 'QRIS', 'ONLINE_QRIS'] as PaymentMethod[]).map(m => {
                          const labels: Record<PaymentMethod, string> = { CASH: '💵 Cash', TRANSFER: '🏦 Transfer', QRIS: '📱 QRIS', ONLINE_QRIS: '🌐 Online QRIS' }
                          const active = txEditMethod === m
                          return (
                            <button key={m}
                              onClick={() => {
                                setTxEditMethod(m)
                                saveTxEdit(tx.id, { payment_method: m })
                              }}
                              style={{
                                border: `1px solid ${active ? 'rgba(168,197,160,0.5)' : 'rgba(255,255,255,0.1)'}`,
                                borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                background: active ? 'rgba(168,197,160,0.15)' : 'rgba(255,255,255,0.04)',
                                color: active ? '#A8C5A0' : 'rgba(255,255,255,0.4)',
                                transition: 'all 0.15s',
                              }}
                            >{labels[m]}</button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Discount */}
                  <div>
                    <p style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>Diskon (Rp)</p>
                    <input
                      type="number"
                      placeholder="0"
                      value={txEditDiscount}
                      onChange={e => {
                        const val = e.target.value
                        setTxEditDiscount(val)
                        const amt = parseInt(val, 10) || 0
                        if (amt === 0) {
                          saveTxEdit(tx.id, { discount_amount: 0, discount_reason: buildDiscountReason(null, splitLegs, cashNote) }, 400)
                        } else if (txEditDiscountReason.trim()) {
                          saveTxEdit(tx.id, { discount_amount: amt, discount_reason: buildDiscountReason(txEditDiscountReason.trim(), splitLegs, cashNote) }, 400)
                        }
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 13, fontWeight: 600, outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>

                  {/* Discount reason — wajib jika diskon > 0 (Rule 8) */}
                  {(parseInt(txEditDiscount, 10) || 0) > 0 && (
                    <div>
                      <p style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
                        Alasan Diskon <span style={{ color: '#C89696' }}>*wajib</span>
                      </p>
                      <input
                        type="text"
                        placeholder="Misal: Pelanggan setia / promo"
                        value={txEditDiscountReason}
                        onChange={e => {
                          const reason = e.target.value
                          setTxEditDiscountReason(reason)
                          const amt = parseInt(txEditDiscount, 10) || 0
                          if (reason.trim() && amt > 0) {
                            saveTxEdit(tx.id, { discount_amount: amt, discount_reason: buildDiscountReason(reason.trim(), splitLegs, cashNote) }, 400)
                          }
                        }}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: `1px solid ${txEditDiscountReason.trim() ? 'rgba(255,255,255,0.1)' : 'rgba(200,150,150,0.4)'}`, background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                      />
                      {!txEditDiscountReason.trim() && (
                        <p style={{ fontSize: 10, color: '#C89696', marginTop: 4 }}>Isi alasan diskon untuk menyimpan</p>
                      )}
                    </div>
                  )}

                  {/* Add-ons — tambah/ubah add-on + catat pembayaran tambahan (Cash / QRIS / Transfer) */}
                  {products.filter(p => p.is_addon && p.is_active).length > 0 && reg && (
                    <div>
                      <p style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
                        Tambah / Ubah Add-on
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {products.filter(p => p.is_addon && p.is_active).map(addon => {
                          const qty = txEditAddons[addon.nama] || 0
                          return (
                            <div key={addon.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: '6px 12px', border: `1px solid ${qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.1)'}` }}>
                              <span style={{ flex: 1, fontSize: 13, color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.5)', fontWeight: qty > 0 ? 600 : 400 }}>{addon.nama}</span>
                              <button
                                disabled={qty <= 0}
                                onClick={() => setTxEditAddons(prev => ({ ...prev, [addon.nama]: Math.max(0, qty - 1) }))}
                                style={{ width: 28, height: 28, borderRadius: 8, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: qty > 0 ? 'pointer' : 'not-allowed', opacity: qty > 0 ? 1 : 0.3 }}
                              >−</button>
                              <span style={{ minWidth: 22, textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#fff' }}>{qty}</span>
                              <button
                                disabled={qty >= 20}
                                onClick={() => setTxEditAddons(prev => ({ ...prev, [addon.nama]: qty + 1 }))}
                                style={{ width: 28, height: 28, borderRadius: 8, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: qty < 20 ? 'pointer' : 'not-allowed', opacity: qty < 20 ? 1 : 0.3 }}
                              >+</button>
                            </div>
                          )
                        })}
                      </div>

                      {/* Inline settlement box whenever add-ons changed */}
                      {addonsDirty && (
                        <div style={{ marginTop: 10, padding: 12, borderRadius: 12, background: addonsPriceDelta > 0 ? 'rgba(224,184,138,0.1)' : 'rgba(155,184,208,0.1)', border: `1px solid ${addonsPriceDelta > 0 ? 'rgba(224,184,138,0.35)' : 'rgba(155,184,208,0.35)'}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: addonsPriceDelta > 0 ? '#E0B88A' : '#9BB8D0' }}>
                              {addonsPriceDelta > 0 ? 'Bayar Tambahan Add-on' : addonsPriceDelta < 0 ? 'Pengurangan Add-on' : 'Perubahan Add-on'}
                            </span>
                            <span style={{ fontSize: 15, fontWeight: 800, color: addonsPriceDelta > 0 ? '#E0B88A' : '#9BB8D0' }}>
                              {addonsPriceDelta > 0 ? `+${fmtRp(addonsPriceDelta)}` : fmtRp(addonsPriceDelta)}
                            </span>
                          </div>

                          {addonsPriceDelta > 0 && (
                            <>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                                {(['CASH', 'QRIS', 'TRANSFER'] as PaymentMethod[]).map(m => {
                                  const labels: Record<string, string> = { CASH: '💵 Cash', QRIS: '📱 QRIS', TRANSFER: '🏦 Transfer' }
                                  const selected = txAddonPayMethod === m
                                  return (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => { setTxAddonPayMethod(m); if (m !== 'CASH') setTxAddonCashReceived('') }}
                                      style={{
                                        border: `1.5px solid ${selected ? '#E0B88A' : 'rgba(255,255,255,0.1)'}`,
                                        borderRadius: 10, padding: '8px 6px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                        background: selected ? 'rgba(224,184,138,0.18)' : 'rgba(255,255,255,0.04)',
                                        color: selected ? '#fff' : 'rgba(255,255,255,0.6)',
                                      }}
                                    >{labels[m]}</button>
                                  )
                                })}
                              </div>
                              {txAddonPayMethod === 'CASH' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  <input
                                    type="number"
                                    placeholder="Uang Cash Diterima (opsional)"
                                    value={txAddonCashReceived}
                                    onChange={e => setTxAddonCashReceived(e.target.value)}
                                    style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid rgba(224,184,138,0.3)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 12, fontWeight: 600, boxSizing: 'border-box' }}
                                  />
                                  {(parseInt(txAddonCashReceived, 10) || 0) >= addonsPriceDelta && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#A8C5A0', fontWeight: 700 }}>
                                      <span>💵 Kembalian:</span>
                                      <span>{fmtRp((parseInt(txAddonCashReceived, 10) || 0) - addonsPriceDelta)}</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </>
                          )}

                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => {
                                const resetObj: Record<string, number> = {}
                                savedSelectedArr.forEach(name => { resetObj[name] = (resetObj[name] || 0) + 1 })
                                setTxEditAddons(resetObj)
                                setTxAddonCashReceived('')
                              }}
                              style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'transparent', color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                            >Batal</button>
                            <button
                              type="button"
                              disabled={txEditSaveState === 'saving'}
                              onClick={() => {
                                const rec = parseInt(txAddonCashReceived, 10) || undefined
                                void commitTxAddonsAndPayment(tx, reg, txEditAddons, txAddonPayMethod, rec)
                              }}
                              style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: 'none', background: '#622128', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                            >
                              {txEditSaveState === 'saving'
                                ? 'Menyimpan...'
                                : addonsPriceDelta > 0
                                  ? `Simpan & Catat ${formatMethodShort(txAddonPayMethod)} (+${fmtRp(addonsPriceDelta)})`
                                  : 'Simpan Perubahan Add-on'
                              }
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Primary action: 1-tap DM flow ── */}
              <div style={{ padding: '16px 22px 0' }}>
                <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginBottom: 10, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Quick Actions</p>

                {/* Big combo button: Copy DM + Open IG */}
                {igHandle ? (
                  <button
                    onClick={handleCopyAndOpen}
                    style={{
                      width: '100%', border: 'none', borderRadius: 14,
                      background: '#622128', color: '#fff', padding: '16px 14px',
                      fontSize: 14, fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    {dmCopied
                      ? <><CheckCircle2 size={16} /> Copied! Opening @{igHandle}...</>
                      : <><Send size={16} /> Copy DM & Open @{igHandle}</>
                    }
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      await copyToClipboard(editableDmMessage)
                      setDmCopied(true)
                      setTimeout(() => setDmCopied(false), 3000)
                    }}
                    style={{
                      width: '100%', border: 'none', borderRadius: 14,
                      background: '#622128', color: '#fff', padding: '16px 14px',
                      fontSize: 14, fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    {dmCopied ? <><CheckCircle2 size={16} /> DM Copied!</> : <><Copy size={16} /> Copy DM Message</>}
                  </button>
                )}

                {/* Secondary row: Receipt PNG + Photo Link */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
                  <button
                    onClick={downloadReceiptPng}
                    style={{
                      border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.6)',
                      padding: '12px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    <Download size={14} /> Receipt PNG
                  </button>
                  <button
                    onClick={async () => {
                      await copyToClipboard(`https://drive.google.com/drive/folders/${tx.session_id}`)
                      setSessionIdCopied(true)
                      setTimeout(() => setSessionIdCopied(false), 2000)
                    }}
                    style={{
                      border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.6)',
                      padding: '12px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    <Copy size={14} /> {sessionIdCopied ? 'Copied!' : 'Photo Link'}
                  </button>
                </div>
              </div>

              {/* ── Always-visible DM editor ── */}
              <div style={{ padding: '16px 22px 20px' }}>
                <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.35)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <MessageCircle size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                  Edit DM Template
                </span>
                <textarea
                  value={editableDmMessage}
                  onChange={e => setEditableDmMessage(e.target.value)}
                  style={{
                    width: '100%', minHeight: 180,
                    background: 'rgba(255,255,255,0.03)',
                    border: '0.5px solid rgba(255,255,255,0.06)',
                    borderRadius: 12, padding: '12px 14px',
                    fontFamily: 'var(--mera-font)', fontSize: 12, lineHeight: 1.6,
                    color: 'rgba(255,255,255,0.6)', resize: 'vertical', outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  onClick={() => setEditableDmMessage(buildDmMessage(tx, reg))}
                  style={{ border: 'none', background: 'rgba(255,255,255,0.06)', borderRadius: 8, color: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 600, padding: '4px 10px', cursor: 'pointer', marginTop: 6 }}
                >
                  Reset to default
                </button>
              </div>

              {/* Hidden thermal receipt for PNG export */}
              <div style={{ position: 'absolute', left: -9999, top: 0, zIndex: -1 }}>
                <div
                  ref={receiptRef}
                  style={{
                    width: 320, padding: '24px 20px',
                    background: '#ffffff',
                    fontFamily: "'Courier New', Courier, monospace",
                    color: '#1a1a1a',
                  }}
                >
                  <div style={{ textAlign: 'center', marginBottom: 12 }}>
                    <img src="/mera-logo-black.png" alt="Méra" style={{ height: 36 }} crossOrigin="anonymous" />
                  </div>
                  <div style={{ textAlign: 'center', marginBottom: 4 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, margin: 0 }}>MÉRA SELFSTUDIO</p>
                  </div>
                  <p style={{ textAlign: 'center', fontSize: 10, color: '#999', margin: '8px 0', letterSpacing: 2 }}>━━━━━━━━━━━━━━━━━━━━</p>
                  <div style={{ fontSize: 10, lineHeight: 1.8, marginBottom: 4 }}>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Session</span><span style={{ fontWeight: 700 }}>{tx.session_id}</span></p>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Date</span><span>{reg?.preferred_date ?? todayKey()}</span></p>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Time</span><span>{reg?.preferred_time ?? '—'}</span></p>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Studio</span><span>{reg ? toStudioBucket(reg) : '—'}</span></p>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Customer</span><span style={{ fontWeight: 700 }}>{reg?.customer_name ?? '—'}</span></p>
                    {igHandle && <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Instagram</span><span>@{igHandle}</span></p>}
                  </div>
                  <p style={{ textAlign: 'center', fontSize: 10, color: '#999', margin: '8px 0', letterSpacing: 2 }}>━━━━━━━━━━━━━━━━━━━━</p>
                  <div style={{ fontSize: 10, lineHeight: 2, marginBottom: 4 }}>
                    {receiptLineItems.map((item, i) => (
                      <p key={i} style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                        <span>{item.label}</span>
                        <span>{fmtRp(item.price)}</span>
                      </p>
                    ))}
                  </div>
                  <p style={{ textAlign: 'center', fontSize: 10, color: '#999', margin: '6px 0', letterSpacing: 2 }}>- - - - - - - - - - - - - - - -</p>
                  <div style={{ fontSize: 10, lineHeight: 2 }}>
                    {receiptLineItems.length > 1 && (
                      <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>{fmtRp(receiptSubtotal)}</span></p>
                    )}
                    {tx.discount_amount > 0 && (
                      <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between', color: '#c0392b' }}><span>Discount</span><span>−{fmtRp(tx.discount_amount)}</span></p>
                    )}
                  </div>
                  <p style={{ textAlign: 'center', fontSize: 10, color: '#999', margin: '6px 0', letterSpacing: 2 }}>━━━━━━━━━━━━━━━━━━━━</p>
                  <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}><span>TOTAL</span><span>{fmtRp(tx.total_amount - tx.discount_amount)}</span></p>
                  <p style={{ textAlign: 'center', fontSize: 10, color: '#999', margin: '6px 0', letterSpacing: 2 }}>━━━━━━━━━━━━━━━━━━━━</p>

                  <div style={{ fontSize: 10, lineHeight: 1.8, marginBottom: 4 }}>
                    <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                      <span>Booking Type</span>
                      <span style={{ fontWeight: 700 }}>{reg?.booking_type === 'ONLINE_QRIS' ? 'Online QRIS' : 'Keep Slot (Bayar Studio)'}</span>
                    </p>
                    {splitLegs && splitLegs.length >= 2 ? (
                      splitLegs.map((leg, idx) => (
                        <p key={idx} style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                          <span>{idx === 0 && leg.method === 'ONLINE_QRIS' ? 'Online Pre-paid' : `Bayar (${formatMethodShort(leg.method)})`}</span>
                          <span style={{ fontWeight: 700 }}>{fmtRp(leg.amount)}</span>
                        </p>
                      ))
                    ) : (
                      <>
                        {reg?.booking_type === 'ONLINE_QRIS' && (
                          <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                            <span>Online Pre-paid</span>
                            <span>{fmtRp(tx.total_amount - tx.discount_amount)}</span>
                          </p>
                        )}
                        <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                          <span>Payment Method</span>
                          <span style={{ fontWeight: 700 }}>{formatMethodShort(tx.payment_method ?? 'CASH')}</span>
                        </p>
                      </>
                    )}
                    {cashNote?.cashReceived !== undefined && (
                      <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                        <span>Cash Received</span>
                        <span>{fmtRp(cashNote.cashReceived)}</span>
                      </p>
                    )}
                    {cashNote?.changeAmt !== undefined && cashNote.changeAmt > 0 && (
                      <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>Change</span>
                        <span>{fmtRp(cashNote.changeAmt)}</span>
                      </p>
                    )}
                  </div>
                  <div style={{ textAlign: 'center', marginTop: 16 }}>
                    <p style={{ fontSize: 11, fontWeight: 600, margin: '0 0 4px' }}>Terima kasih! 🙏</p>
                    <p style={{ fontSize: 9, color: '#888', margin: 0 }}>Follow us @meraselfstudio</p>
                    <p style={{ fontSize: 8, color: '#bbb', margin: '8px 0 0' }}>{new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} · {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {role === 'crew' && (!isDashboardUnlocked || showCrewAttendanceOverlay) && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)', zIndex: 999, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ width: 'min(920px, 100%)', maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--mera-border)', borderRadius: 20, background: 'var(--mera-surface)', boxShadow: 'var(--mera-shadow-xl)' }}>
            <div style={{ padding: 14, borderBottom: '1px solid var(--mera-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>{isDashboardUnlocked ? 'Attendance Board' : 'Clock in to access dashboard'}</p>
              <button
                onClick={isDashboardUnlocked ? () => setShowCrewAttendanceOverlay(false) : handleLogout}
                style={{ border: '1px solid var(--mera-border-strong)', borderRadius: 10, background: 'var(--mera-surface-raised)', color: 'var(--mera-text-secondary)', fontWeight: 600, fontSize: 12, padding: '8px 14px' }}
              >
                {isDashboardUnlocked ? 'Close' : 'Back'}
              </button>
            </div>

            <div style={{ padding: 14 }}>
              <AttendanceBoard onLogout={handleLogout} onClockIn={(crewId) => {
                setActiveCrewId(crewId);
                localStorage.setItem('mera_pos_crew_id', crewId);
                const clockedCrew = crewList.find(c => c.id === crewId) ?? null;
                if (isCafeCrew(clockedCrew)) {
                  setView('cafe_pos');
                }
                setAttendance(prev => {
                  if (prev.some(a => a.crew_id === crewId && a.status === 'ACTIVE')) return prev;
                  return [...prev, { crew_id: crewId, status: 'ACTIVE' } as any];
                });
                setShowCrewAttendanceOverlay(false);
              }} />
            </div>
          </div>
        </div>
      )}

      {/* ─── Booking Detail Drawer ──────────────────────────── */}
      {detailReg && (() => {
        const reg = detailReg
        const linkedTx = transactions.find(t => t.registration_id === reg.id || t.session_id === reg.session_id) ?? null
        const isPaid = linkedTx?.status === 'PAID'
        const isEditable = !['COMPLETED', 'EXPIRED'].includes(reg.status)

        // Collect in-session add-ons for price preview
        const drawerSessionArr: string[] = []
        Object.entries(sessionAddons).forEach(([idStr, qty]) => {
          const prod = products.find(p => p.id === Number(idStr) && p.is_addon)
          if (prod) for (let i = 0; i < qty; i++) drawerSessionArr.push(prod.nama)
        })
        const previewAddons: BookingAddons = {
          ...(reg.addons as BookingAddons | null),
          product_id: editPackageId,
          // Convert editAddons to string[] for preview, merged with session add-ons
          selected_addons: (() => {
            const arr: string[] = [];
            Object.entries(editAddons).forEach(([name, qty]) => {
              for (let i = 0; i < qty; i++) arr.push(name)
            })
            return [...arr, ...drawerSessionArr]
          })(),
          pax: editPax,
        }
        const previewItems = calcBookingLineItems(products, previewAddons)
        const previewTotal = previewItems.reduce((s, i) => s + i.price, 0)

        const statusMap: Record<string, { color: string; label: string }> = {
          PENDING: { color: '#E0B88A', label: 'Pending' },
          VERIFIED: { color: '#9BB8D0', label: 'Verified' },
          PROCESSED: { color: '#A8C5A0', label: 'In Studio' },
          COMPLETED: { color: '#7FC29B', label: 'Completed' },
          EXPIRED: { color: '#C89696', label: 'Expired' },
        }

        const WEEKDAY_SLOTS = ['12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00']
        const WEEKEND_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00']
        const GRANMA_EVENING_ONLY_DATES = ['2026-12-19', '2026-12-20']
        const slotDate = editDateInput ? new Date(`${editDateInput}T12:00:00Z`) : new Date(Date.now() + 7 * 3600 * 1000)
        const slotDay = slotDate.getUTCDay()
        const rawTimeSlots = (slotDay === 0 || slotDay === 5 || slotDay === 6) ? WEEKEND_SLOTS : WEEKDAY_SLOTS
        const isGranmaDetail = ((reg.addons as BookingAddons | null)?.room ?? '').toLowerCase().includes('closet')
        const timeSlots = (isGranmaDetail && editDateInput && GRANMA_EVENING_ONLY_DATES.includes(editDateInput))
          ? rawTimeSlots.filter(s => s >= '18:00')
          : rawTimeSlots

        const inputSt: React.CSSProperties = { width: '100%', padding: '9px 12px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: '#fff', fontSize: 13, outline: 'none', boxSizing: 'border-box' }
        const labelSt: React.CSSProperties = { display: 'block', fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 7 }
        const fieldSt: React.CSSProperties = { marginBottom: 16 }

        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 900, display: 'flex', alignItems: 'stretch' }}>
            {/* Backdrop */}
            <div style={{ flex: 1, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(3px)' }} onClick={() => setDetailReg(null)} />
            {/* Drawer panel */}
            <div style={{ width: 420, background: '#1C1C1E', borderLeft: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '-16px 0 48px rgba(0,0,0,0.4)' }}>
              {/* Header */}
              <div style={{ padding: '18px 22px', borderBottom: '0.5px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 19, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.01em' }}>{reg.customer_name}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {reg.instagram_handle && <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>@{reg.instagram_handle.replace('@', '')}</span>}
                      <StatusPill label={statusMap[reg.status]?.label ?? reg.status} color={statusMap[reg.status]?.color ?? '#aaa'} />
                      {reg.checked_in_at && <StatusPill label={`✓ Check-in ${fmtTime(reg.checked_in_at)}`} color="#7FC29B" />}
                      {reg.booking_type === 'ONLINE_QRIS' && <StatusPill label="💳 QRIS" color="#9BB8D0" />}
                      {reg.booking_type === 'ONLINE_KEEPSLOT' && <StatusPill label="📌 Keep Slot" color="#E0B88A" />}
                    </div>
                  </div>
                  <button onClick={() => setDetailReg(null)} style={{ border: 'none', background: 'rgba(255,255,255,0.06)', borderRadius: 20, width: 30, height: 30, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', flexShrink: 0 }}>
                    <X size={14} />
                  </button>
                </div>
                {reg.session_id && (
                  <button
                    onClick={() => { void copyToClipboard(reg.session_id!); setSessionIdCopied(true); setTimeout(() => setSessionIdCopied(false), 2000) }}
                    style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.45)', background: 'rgba(255,255,255,0.06)', padding: '4px 12px', borderRadius: 20, border: 'none', cursor: 'pointer', letterSpacing: '0.03em' }}
                  >
                    <Copy size={10} />{sessionIdCopied ? 'Copied!' : reg.session_id}
                  </button>
                )}
              </div>

              {/* Booking details summary */}
              <div style={{ marginBottom: 18, marginTop: 8, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '0.5px solid rgba(255,255,255,0.06)' }}>
                <div style={{ fontSize: 12, color: '#A8C5A0', fontWeight: 700, marginBottom: 4 }}>Booking Details</div>
                <div style={{ fontSize: 12, color: '#fff', lineHeight: 1.7 }}>
                  <div>Package: <b>{products.find(p => p.id === editPackageId)?.nama || '-'}</b></div>
                  <div>Studio: <b>{previewAddons.room || '-'}</b></div>
                  <div>Payment Type: <b style={{ color: reg.booking_type === 'ONLINE_QRIS' ? '#9BB8D0' : '#E0B88A' }}>{reg.booking_type === 'ONLINE_QRIS' ? '💳 Online QRIS' : '📌 Keep Slot'}</b></div>
                  {/* Background is not a property of BookingAddons; show dash or add logic if needed */}
                  <div>Background: <b>-</b></div>
                  <div>Pax: <b>{editPax}</b></div>
                  <div>Add-ons: <b>{Object.entries(editAddons).filter(([_, v]) => v > 0).map(([k, v]) => `${k} (${v})`).join(', ') || '-'}</b></div>
                  {/* Debug: show selected_addons array for pricing logic */}
                  <div style={{ color: '#000000', fontSize: 11, marginTop: 4 }}>
                    <span>selected_addons: [
                      {(() => {
                        const arr: string[] = [];
                        Object.entries(editAddons).forEach(([name, qty]) => {
                          for (let i = 0; i < qty; i++) arr.push(name)
                        })
                        return arr.map(a => `'${a}'`).join(', ')
                      })()}
                      ]
                    </span>
                  </div>
                </div>
              </div>

              {/* Scrollable edit fields */}
              <div style={{ flex: 1, overflow: 'auto', padding: '18px 22px' }}>
                <div style={fieldSt}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                    <label style={{ ...labelSt, marginBottom: 0 }}>Date</label>
                    {dateSaveState === 'saving' && <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.04em' }}>Menyimpan…</span>}
                    {dateSaveState === 'saved' && <span style={{ fontSize: 10, color: '#A8C5A0', letterSpacing: '0.04em' }}>✓ Tersimpan</span>}
                    {dateSaveState === 'error' && <span style={{ fontSize: 10, color: '#C89696', letterSpacing: '0.04em' }}>✕ Gagal simpan</span>}
                  </div>
                  <input
                    type="date"
                    value={editDateInput}
                    disabled={!isEditable || dateSaveState === 'saving'}
                    style={{ ...inputSt, opacity: isEditable ? 1 : 0.5 }}
                    onChange={async (e) => {
                      const newDate = e.target.value
                      setEditDateInput(newDate)
                      if (!newDate || !detailReg || !isEditable) return

                      // Conflict check with current time slot
                      if (editTimeInput) {
                        const studioKey = toStudioBucket(detailReg)
                        const conflict = registrations.find(r =>
                          r.id !== detailReg.id &&
                          r.preferred_date === newDate &&
                          r.preferred_time === editTimeInput &&
                          toStudioBucket(r) === studioKey &&
                          ['PENDING', 'VERIFIED', 'PROCESSED'].includes(r.status)
                        )
                        if (conflict) {
                          const proceed = window.confirm(
                            `⚠️ Konflik Jadwal!\n\n${conflict.customer_name} sudah booking tanggal ${newDate} jam ${editTimeInput} di studio yang sama.\n\nTetap simpan?`
                          )
                          if (!proceed) {
                            setEditDateInput(detailReg.preferred_date || '')
                            return
                          }
                        }
                      }

                      setDateSaveState('saving')
                      const { error } = await (supabase.from('registrations') as any)
                        .update({ preferred_date: newDate })
                        .eq('id', detailReg.id)
                      if (error) {
                        setDateSaveState('error')
                        setEditDateInput(detailReg.preferred_date || '')
                        setTimeout(() => setDateSaveState('idle'), 3000)
                      } else {
                        setDateSaveState('saved')
                        setRegistrations(prev => prev.map(r => r.id === detailReg.id ? { ...r, preferred_date: newDate } : r))
                        setDetailReg(prev => prev ? { ...prev, preferred_date: newDate } : null)
                        setTimeout(() => setDateSaveState('idle'), 2000)
                      }
                    }}
                  />
                </div>

                <div style={fieldSt}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                    <label style={{ ...labelSt, marginBottom: 0 }}>Time</label>
                    {timeSaveState === 'saving' && <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.04em' }}>Menyimpan…</span>}
                    {timeSaveState === 'saved' && <span style={{ fontSize: 10, color: '#A8C5A0', letterSpacing: '0.04em' }}>✓ Tersimpan</span>}
                    {timeSaveState === 'error' && <span style={{ fontSize: 10, color: '#C89696', letterSpacing: '0.04em' }}>✕ Gagal simpan</span>}
                  </div>
                  <select
                    value={editTimeInput}
                    disabled={!isEditable || timeSaveState === 'saving'}
                    style={{ ...inputSt, opacity: isEditable ? 1 : 0.5 }}
                    onChange={async (e) => {
                      const newTime = e.target.value
                      setEditTimeInput(newTime)
                      if (!newTime || !detailReg || !isEditable) return

                      // Conflict check
                      const studioKey = toStudioBucket(detailReg)
                      const conflict = registrations.find(r =>
                        r.id !== detailReg.id &&
                        r.preferred_date === editDateInput &&
                        r.preferred_time === newTime &&
                        toStudioBucket(r) === studioKey &&
                        ['PENDING', 'VERIFIED', 'PROCESSED'].includes(r.status)
                      )
                      if (conflict) {
                        const proceed = window.confirm(
                          `⚠️ Konflik Jadwal!\n\n${conflict.customer_name} sudah booking jam ${newTime} di studio yang sama.\n\nTetap simpan?`
                        )
                        if (!proceed) {
                          setEditTimeInput(detailReg.preferred_time || '')
                          return
                        }
                      }

                      setTimeSaveState('saving')
                      const { error } = await (supabase.from('registrations') as any)
                        .update({ preferred_time: newTime })
                        .eq('id', detailReg.id)

                      if (error) {
                        setTimeSaveState('error')
                        setEditTimeInput(detailReg.preferred_time || '')
                        setTimeout(() => setTimeSaveState('idle'), 3000)
                      } else {
                        setTimeSaveState('saved')
                        setRegistrations(prev => prev.map(r =>
                          r.id === detailReg.id ? { ...r, preferred_time: newTime } : r
                        ))
                        setDetailReg(prev => prev ? { ...prev, preferred_time: newTime } : null)
                        setTimeout(() => setTimeSaveState('idle'), 2000)
                      }
                    }}
                  >
                    <option value="">Select time</option>
                    {timeSlots.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>

                <div style={fieldSt}>
                  <label style={labelSt}>Package</label>
                  <select
                    value={editPackageId ?? ''}
                    disabled={!isEditable}
                    style={{ ...inputSt, opacity: isEditable ? 1 : 0.5 }}
                    onChange={e => {
                      const newId = Number(e.target.value) || null
                      setEditPackageId(newId)
                      if (detailReg && isEditable) {
                        triggerAddonsSave(detailReg.id, editPax, editAddons, newId, detailReg.addons as BookingAddons | null)
                      }
                    }}
                  >
                    <option value="">Select package</option>
                    {products.filter(p => !p.is_addon && p.is_active).map(p => (
                      <option key={p.id} value={p.id}>{p.nama} ({p.kategori}) — {fmtRp(p.harga_dasar)}</option>
                    ))}
                  </select>
                </div>

                <div style={fieldSt}>
                  <label style={labelSt}>Pax (persons)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      disabled={!isEditable || editPax <= 1}
                      style={{ width: 32, height: 32, borderRadius: 16, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 20, fontWeight: 700, cursor: isEditable && editPax > 1 ? 'pointer' : 'not-allowed', opacity: isEditable && editPax > 1 ? 1 : 0.4, transition: 'opacity 0.15s' }}
                      onClick={() => {
                        if (!isEditable || editPax <= 1) return
                        const n = editPax - 1
                        setEditPax(n)
                        if (detailReg) triggerAddonsSave(detailReg.id, n, editAddons, editPackageId, detailReg.addons as BookingAddons | null)
                      }}
                    >−</button>
                    <span style={{ minWidth: 32, textAlign: 'center', fontSize: 18, fontWeight: 700, color: '#fff' }}>{editPax}</span>
                    <button
                      type="button"
                      disabled={!isEditable || editPax >= 20}
                      style={{ width: 32, height: 32, borderRadius: 16, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 20, fontWeight: 700, cursor: isEditable && editPax < 20 ? 'pointer' : 'not-allowed', opacity: isEditable && editPax < 20 ? 1 : 0.4, transition: 'opacity 0.15s' }}
                      onClick={() => {
                        if (!isEditable || editPax >= 20) return
                        const n = editPax + 1
                        setEditPax(n)
                        if (detailReg) triggerAddonsSave(detailReg.id, n, editAddons, editPackageId, detailReg.addons as BookingAddons | null)
                      }}
                    >+</button>
                  </div>
                </div>

                {products.filter(p => p.is_addon && p.is_active).length > 0 && (
                  <div style={fieldSt}>
                    <label style={labelSt}>Add-ons</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {products.filter(p => p.is_addon && p.is_active).map(addon => {
                        const qty = (editAddons as any)[addon.nama] || 0
                        return (
                          <div key={addon.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: '6px 12px', border: `1px solid ${qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.1)'}` }}>
                            <span style={{ flex: 1, color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.55)', fontWeight: qty > 0 ? 600 : 400 }}>{addon.nama}</span>
                            <button type="button" disabled={!isEditable || qty <= 0}
                              style={{ width: 28, height: 28, borderRadius: 14, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: isEditable && qty > 0 ? 'pointer' : 'not-allowed', opacity: isEditable && qty > 0 ? 1 : 0.4 }}
                              onClick={() => {
                                if (!isEditable || qty <= 0) return
                                const next = { ...editAddons, [addon.nama]: Math.max(0, qty - 1) }
                                setEditAddons(next)
                                if (detailReg) triggerAddonsSave(detailReg.id, editPax, next, editPackageId, detailReg.addons as BookingAddons | null)
                              }}>−</button>
                            <span style={{ minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: 700, color: '#fff' }}>{qty}</span>
                            <button type="button" disabled={!isEditable || qty >= 10}
                              style={{ width: 28, height: 28, borderRadius: 14, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: isEditable && qty < 10 ? 'pointer' : 'not-allowed', opacity: isEditable && qty < 10 ? 1 : 0.4 }}
                              onClick={() => {
                                if (!isEditable || qty >= 10) return
                                const next = { ...editAddons, [addon.nama]: qty + 1 }
                                setEditAddons(next)
                                if (detailReg) triggerAddonsSave(detailReg.id, editPax, next, editPackageId, detailReg.addons as BookingAddons | null)
                              }}>+</button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}


                {/* Price preview */}
                {previewItems.length > 0 && (
                  <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: 14, border: '0.5px solid rgba(255,255,255,0.07)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <p style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.05em', textTransform: 'uppercase', margin: 0 }}>Price Preview</p>
                      {addonsSaveState === 'saving' && <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.04em' }}>Menyimpan…</span>}
                      {addonsSaveState === 'saved' && <span style={{ fontSize: 10, color: '#A8C5A0', letterSpacing: '0.04em' }}>✓ Tersimpan</span>}
                      {addonsSaveState === 'error' && <span style={{ fontSize: 10, color: '#C89696', letterSpacing: '0.04em' }}>✕ Gagal simpan</span>}
                    </div>
                    {previewItems.map((item, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)' }}>{item.label}</span>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtRp(item.price)}</span>
                      </div>
                    ))}
                    <div style={{ borderTop: '0.5px solid rgba(255,255,255,0.08)', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>Total</span>
                      <span style={{ fontSize: 16, fontWeight: 800, color: '#A8C5A0' }}>{fmtRp(previewTotal)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer actions */}
              <div style={{ padding: '14px 22px', borderTop: '0.5px solid rgba(255,255,255,0.08)', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {reg.status === 'PENDING' && !isPaid && (
                    <button onClick={async () => { await advanceBooking(reg, 'VERIFIED'); setDetailReg(prev => prev ? { ...prev, status: 'VERIFIED' } : null) }} disabled={actionLoading} style={{ flex: 1, padding: '9px 12px', border: 'none', borderRadius: 10, background: 'rgba(155,184,208,0.18)', color: '#9BB8D0', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <Check size={13} /> Verify
                    </button>
                  )}
                  {reg.status === 'VERIFIED' && !isPaid && (
                    <button onClick={async () => { const tx = await advanceBooking(reg, 'PROCESSED'); if (tx) setDetailReg(prev => prev ? { ...prev, status: 'PROCESSED', session_id: tx.session_id } : null) }} disabled={actionLoading} style={{ flex: 1, padding: '9px 12px', border: 'none', borderRadius: 10, background: 'rgba(168,197,160,0.18)', color: '#A8C5A0', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <ChevronRight size={13} /> Process → Studio
                    </button>
                  )}
                  {reg.status === 'PROCESSED' && !isPaid && linkedTx && (
                    <button onClick={() => { setPayTx(linkedTx); setShowPayModal(true); setPaymentMethodPick(reg.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null); setDiscountInput(''); setDiscountReasonInput(''); setDetailReg(null) }} style={{ flex: 1, padding: '9px 12px', border: 'none', borderRadius: 10, background: 'rgba(168,197,160,0.18)', color: '#A8C5A0', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <CreditCard size={13} /> Pay Now
                    </button>
                  )}
                  {(reg.status === 'PROCESSED' && isPaid || reg.status === 'COMPLETED') && linkedTx && (
                    <button onClick={() => { openReceipt(linkedTx); setDetailReg(null) }} style={{ flex: 1, padding: '9px 12px', border: 'none', borderRadius: 10, background: 'rgba(127,194,155,0.18)', color: '#7FC29B', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <Send size={13} /> Receipt + DM
                    </button>
                  )}
                </div>
                {/* Reschedule booking button */}
                {!isPaid && reg.status !== 'COMPLETED' && (
                  <button
                    onClick={() => openReschedule(reg)}
                    disabled={actionLoading}
                    style={{ width: '100%', padding: '9px', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.85)', fontWeight: 600, fontSize: 12, cursor: actionLoading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: actionLoading ? 0.5 : 1 }}
                  >
                    <Calendar size={13} /> Reschedule Tanggal & Jam
                  </button>
                )}
                {/* Delete booking – available for any non-completed booking */}
                {!isPaid && reg.status !== 'COMPLETED' && (
                  <button
                    onClick={() => handleDeleteBooking(reg)}
                    disabled={actionLoading}
                    style={{ width: '100%', padding: '9px', border: '1px solid rgba(200,150,150,0.2)', borderRadius: 10, background: 'rgba(200,150,150,0.05)', color: '#C89696', fontWeight: 600, fontSize: 12, cursor: actionLoading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, opacity: actionLoading ? 0.5 : 1 }}
                  >
                    <X size={12} /> Hapus Booking
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {editRegTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)', zIndex: 999, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ width: 'min(400px, 100%)', background: 'var(--mera-surface)', borderRadius: 20, boxShadow: 'var(--mera-shadow-xl)', overflow: 'hidden' }}>
            <div style={{ padding: '20px', borderBottom: '1px solid var(--mera-border)' }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Reschedule Booking</h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--mera-text-tertiary)' }}>{editRegTarget.customer_name} — {toStudioBucket(editRegTarget)}</p>
            </div>
            <div style={{ padding: 20 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 6, color: 'var(--mera-text-secondary)' }}>New Date (YYYY-MM-DD)</label>
              <input
                type="date"
                value={editDateInput}
                onChange={e => setEditDateInput(e.target.value)}
                style={{ width: '100%', padding: '10px 14px', background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 10, color: 'var(--mera-text-primary)', marginBottom: 16 }}
              />

              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 6, color: 'var(--mera-text-secondary)' }}>New Time (e.g. 15:30)</label>
              <select
                value={editTimeInput}
                onChange={e => setEditTimeInput(e.target.value)}
                style={{ width: '100%', padding: '10px 14px', background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 10, color: 'var(--mera-text-primary)' }}
              >
                <option value="">Select Time</option>
                {/* Use real slot logic: weekday/weekend, filter out booked slots for shared studios */}
                {(() => {
                  if (!editDateInput) return [];
                  const d = new Date(`${editDateInput}T12:00:00Z`)
                  const day = d.getUTCDay()
                  // Synchronized with customer portal (BookingFlow.tsx & tiket/[id]/page.tsx)
                  const WEEKDAY_SLOTS = [
                    "12:00", "12:30", "13:00", "13:30", "14:00",
                    "14:30", "15:00", "15:30", "16:00", "16:30",
                    "17:00", "17:30", "18:00", "18:30", "19:00",
                    "19:30", "20:00", "20:30", "21:00"
                  ];
                  const WEEKEND_SLOTS = [
                    "09:00", "09:30", "10:00", "10:30",
                    "11:00", "11:30", "12:00", "12:30",
                    "13:00", "13:30", "14:00", "14:30",
                    "15:00", "15:30", "16:00", "16:30",
                    "17:00", "17:30", "18:00", "18:30",
                    "19:00", "19:30", "20:00", "20:30", "21:00"
                  ];
                  const CLOSED_DATES = ['2026-08-29'];
                  const GRANMA_EVENING_ONLY_DATES = ['2026-12-19', '2026-12-20'];
                  if (CLOSED_DATES.includes(editDateInput)) return [];
                  const baseSlots = (day === 0 || day === 5 || day === 6) ? WEEKEND_SLOTS : WEEKDAY_SLOTS;
                  // Find all bookings for this date for this studio (excluding current booking)
                  const targetRoom = (editRegTarget?.addons as BookingAddons | null)?.room
                  const isGranmaTarget = (targetRoom ?? '').toLowerCase().includes('closet')
                  const isSharedCloseUp = targetRoom === 'Close Up Room' || targetRoom === 'Pas Photo'
                  const booked = registrations
                    .filter(r => {
                      if (editRegTarget && r.id === editRegTarget.id) return false
                      if (r.preferred_date !== editDateInput || !['PENDING', 'VERIFIED', 'PROCESSED'].includes(r.status)) return false
                      const rRoom = (r.addons as BookingAddons | null)?.room
                      if (isSharedCloseUp) return rRoom === 'Close Up Room' || rRoom === 'Pas Photo'
                      return rRoom === targetRoom
                    })
                    .map(r => r.preferred_time);
                  // If today (WIB UTC+7), filter out past slots
                  const todayStr = todayKey();
                  let slots = baseSlots;
                  if (editDateInput === todayStr) {
                    const wibNow = new Date(Date.now() + 7 * 3600 * 1000);
                    const cur = `${String(wibNow.getUTCHours()).padStart(2, '0')}:${String(wibNow.getUTCMinutes()).padStart(2, '0')}`;
                    slots = slots.filter(s => s > cur);
                  }
                  if (isGranmaTarget && GRANMA_EVENING_ONLY_DATES.includes(editDateInput)) {
                    slots = slots.filter(s => s >= '18:00');
                  }
                  return slots.filter(s => !booked.includes(s)).map(t => (
                    <option key={t} value={t}>{t}</option>
                  ));
                })()}
              </select>
            </div>

            <div style={{ padding: 16, borderTop: '1px solid var(--mera-border)', display: 'flex', gap: 10 }}>
              <button
                onClick={() => setEditRegTarget(null)}
                style={{ flex: 1, padding: 12, border: '1px solid var(--mera-border-strong)', borderRadius: 10, background: 'transparent', color: 'var(--mera-text-primary)', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveReschedule}
                disabled={actionLoading}
                style={{ flex: 1, padding: 12, border: 'none', borderRadius: 10, background: 'var(--mera-accent)', color: '#000', fontWeight: 600, cursor: actionLoading ? 'not-allowed' : 'pointer' }}
              >
                {actionLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Manual Walk-in Customer (Tanpa Jam) Modal ── */}
      {showManualModal && (() => {
        const roomPkgs = getRoomPackages(manualRoom)
        const addonList = products.filter(p => p.is_addon && p.is_active)
        const previewAddonsArr: string[] = []
        Object.entries(manualAddons).forEach(([name, qty]) => {
          for (let i = 0; i < qty; i++) previewAddonsArr.push(name)
        })
        const previewItems = calcBookingLineItems(products, {
          room: manualRoom,
          product_id: manualPackageId ?? roomPkgs[0]?.id ?? null,
          selected_addons: previewAddonsArr,
          pax: manualPax,
        })
        const previewTotal = previewItems.reduce((s, i) => s + i.price, 0)

        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 260, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div style={{ background: '#1c1c1e', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 20, width: '100%', maxWidth: 480, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', color: '#fff' }}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Tambah Customer Manual</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>Walk-in / di luar jam slot booking (tanpa jam)</p>
                </div>
                <button onClick={() => setShowManualModal(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', padding: 4 }}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'grid', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>NAMA CUSTOMER *</label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={e => setManualName(e.target.value)}
                    placeholder="Contoh: Nadia Putri"
                    autoFocus
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>INSTAGRAM (OPSIONAL)</label>
                  <input
                    type="text"
                    value={manualIg}
                    onChange={e => setManualIg(e.target.value)}
                    placeholder="@username"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>STUDIO</label>
                    <select
                      value={manualRoom}
                      onChange={e => {
                        const r = e.target.value
                        setManualRoom(r)
                        const nextPkgs = getRoomPackages(r)
                        setManualPackageId(nextPkgs[0]?.id ?? null)
                      }}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.14)', background: '#2c2c2e', color: '#fff', fontSize: 13 }}
                    >
                      <option value="Basic Studio">Basic Studio</option>
                      <option value="Close Up Room">Close Up Room</option>
                      <option value="Pas Photo">Pas Photo</option>
                      <option value="Granma's Closet">Granma&apos;s Closet</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>JUMLAH ORANG</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 40 }}>
                      <button
                        type="button"
                        onClick={() => setManualPax(p => Math.max(1, p - 1))}
                        style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
                      >−</button>
                      <span style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 700 }}>{manualPax} orang</span>
                      <button
                        type="button"
                        onClick={() => setManualPax(p => p + 1)}
                        style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
                      >+</button>
                    </div>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>PAKET SESI</label>
                  <select
                    value={manualPackageId ?? ''}
                    onChange={e => setManualPackageId(e.target.value ? Number(e.target.value) : null)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.14)', background: '#2c2c2e', color: '#fff', fontSize: 13 }}
                  >
                    {roomPkgs.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.nama} — {fmtRp(p.harga_dasar)}
                      </option>
                    ))}
                  </select>
                </div>

                {addonList.length > 0 && (
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>ADD-ONS (OPSIONAL)</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {addonList.map(a => {
                        const qty = manualAddons[a.nama] ?? 0
                        return (
                          <div key={a.id} style={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.12)'}`, borderRadius: 9, background: qty > 0 ? 'rgba(168,197,160,0.12)' : 'rgba(255,255,255,0.04)' }}>
                            <button
                              type="button"
                              onClick={() => setManualAddons(prev => { const n = { ...prev }; if ((n[a.nama] ?? 0) <= 1) delete n[a.nama]; else n[a.nama] = (n[a.nama] ?? 0) - 1; return n })}
                              disabled={qty === 0}
                              style={{ width: 26, height: 26, border: 'none', background: 'transparent', color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.2)', fontWeight: 700, cursor: qty > 0 ? 'pointer' : 'default' }}
                            >−</button>
                            <span style={{ fontSize: 11, fontWeight: 600, padding: '0 4px', color: qty > 0 ? '#A8C5A0' : 'rgba(255,255,255,0.65)' }}>{a.nama}{qty > 0 ? ` ×${qty}` : ''}</span>
                            <button
                              type="button"
                              onClick={() => setManualAddons(prev => ({ ...prev, [a.nama]: (prev[a.nama] ?? 0) + 1 }))}
                              style={{ width: 26, height: 26, border: 'none', background: 'transparent', color: '#A8C5A0', fontWeight: 700, cursor: 'pointer' }}
                            >+</button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>MASUK KE KOLOM</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setManualInitialStatus('PROCESSED')}
                      style={{
                        padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                        border: manualInitialStatus === 'PROCESSED' ? '1.5px solid #A8C5A0' : '1px solid rgba(255,255,255,0.12)',
                        background: manualInitialStatus === 'PROCESSED' ? 'rgba(168,197,160,0.15)' : 'rgba(255,255,255,0.03)',
                        color: manualInitialStatus === 'PROCESSED' ? '#A8C5A0' : 'rgba(255,255,255,0.55)',
                      }}
                    >
                      In Studio (Langsung Proses)
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualInitialStatus('VERIFIED')}
                      style={{
                        padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                        border: manualInitialStatus === 'VERIFIED' ? '1.5px solid #9BB8D0' : '1px solid rgba(255,255,255,0.12)',
                        background: manualInitialStatus === 'VERIFIED' ? 'rgba(155,184,208,0.15)' : 'rgba(255,255,255,0.03)',
                        color: manualInitialStatus === 'VERIFIED' ? '#9BB8D0' : 'rgba(255,255,255,0.55)',
                      }}
                    >
                      Verified (Antri Dulu)
                    </button>
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>Estimasi Total</span>
                  <span style={{ fontSize: 16, fontWeight: 800, color: '#7FC29B' }}>{fmtRp(previewTotal)}</span>
                </div>
              </div>

              <div style={{ padding: '14px 20px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  style={{ flex: 1, padding: 11, borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'transparent', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleCreateManualBooking}
                  disabled={!manualName.trim() || manualSubmitting}
                  style={{ flex: 1, padding: 11, borderRadius: 10, border: 'none', background: '#622128', color: '#fff', fontWeight: 700, fontSize: 13, cursor: !manualName.trim() || manualSubmitting ? 'not-allowed' : 'pointer', opacity: !manualName.trim() || manualSubmitting ? 0.5 : 1 }}
                >
                  {manualSubmitting ? 'Menyimpan...' : 'Tambahkan ke POS'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Webcam QR Ticket Scanner Modal ── */}
      {showQrScannerModal && (
        <TicketQrScannerModal
          actionLoading={actionLoading}
          onClose={() => setShowQrScannerModal(false)}
          onConfirmAndPay={async (reg) => {
            const tx = await advanceBooking(reg, 'PROCESSED')
            setShowQrScannerModal(false)
            if (tx) {
              setPayTx(tx)
              setShowPayModal(true)
              setPaymentMethodPick(reg.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null)
              setDiscountInput('')
              setDiscountReasonInput('')
            }
          }}
          onConfirmInStudio={async (reg) => {
            await advanceBooking(reg, 'PROCESSED')
            setShowQrScannerModal(false)
          }}
          onOpenPayModal={(tx, reg) => {
            setShowQrScannerModal(false)
            setPayTx(tx)
            setShowPayModal(true)
            setPaymentMethodPick(reg.booking_type === 'ONLINE_QRIS' ? 'ONLINE_QRIS' : null)
            setDiscountInput('')
            setDiscountReasonInput('')
          }}
          onOpenDetail={(reg) => {
            setShowQrScannerModal(false)
            openDetail(reg)
          }}
          onOpenReceipt={(tx) => {
            setShowQrScannerModal(false)
            openReceipt(tx)
          }}
          onOpenManualWalkIn={() => {
            setShowQrScannerModal(false)
            openManualModal()
          }}
        />
      )}

      {/* ── Owner Crew Attendance Detail Modal ── */}
      {selectedCrewDetail && (
        <CrewAttendanceDetailModal
          crew={selectedCrewDetail}
          allCrews={crewList}
          onSelectCrew={c => setSelectedCrewDetail(c)}
          currentPeriodAtt={monthAtt}
          periodLabel={
            recapMode === 'monthly'
              ? new Date(monthKey + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
              : recapMode === 'weekly'
                ? getWeekRange(weekOffset).label
                : `${customStart} s/d ${customEnd}`
          }
          onClose={() => setSelectedCrewDetail(null)}
        />
      )}

      {/* ── Booking Member Action Modal (Input Stamp / Benefit or Upgrade Guest -> Member) ── */}
      {bookingMemberModalReg && (
        <BookingMemberActionModal
          registration={bookingMemberModalReg}
          staffName={role === 'owner' ? 'Owner' : activeCrew?.nama ?? 'Crew'}
          onClose={() => setBookingMemberModalReg(null)}
          onRegistrationLinked={updatedReg => {
            setRegistrations(prev => prev.map(item => (item.id === updatedReg.id ? updatedReg : item)))
            setDetailReg(prev => (prev?.id === updatedReg.id ? updatedReg : prev))
            setBookingMemberModalReg(updatedReg)
          }}
          onOpenMembersTab={() => setView('members')}
        />
      )}

    </div>
  )
}

