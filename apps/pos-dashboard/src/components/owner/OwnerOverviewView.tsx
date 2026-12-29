import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Award,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Coffee,
  CreditCard,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react'
import {
  createPOSClient,
  MPC_HAUSE_STAMP_TARGET,
  type Attendance,
  type Crew,
  type Expense,
  type MpcMember,
  type MpcStampClaimWithMember,
  type Registration,
  type Transaction,
} from '@mera/supabase'
import type { CafeOrder } from '../cafe/types'
import { CafeExpensesView } from '../cafe/CafeExpensesView'
import { restoreStockForVoidedOrder } from '../cafe/cafeStockSync'
import { isCafeCrew } from '../AttendanceBoard'
import { fetchHauseSheetFinance, type SheetFinanceData } from '../cafe/hauseSheetSync'
import {
  PIKET_CHECKLIST_ITEMS,
  fetchPiketChecklistFromDb,
  getItemPhotos,
  type PiketChecklistRecord,
} from '../PiketChecklistModal'
import { addDaysISO } from '../weeklyScheduleEngine'
import { OwnerStudioExpensesView } from './OwnerStudioExpensesView'
import { fetchStudioSheetFinance, type StudioSheetFinanceData } from './studioSheetSync'
import {
  fmtRp,
  fmtRpCompact,
  fmtWibShortDate,
  getHauseFullMonthRange,
  getOwnerDateRange,
  getStudioCycleRange,
  getWibToday,
  isCafeExpenseRow,
  toWibDateKey,
  type OwnerPeriodKey,
} from './ownerUtils'

const supabase = createPOSClient()

const WEEKDAY_TARGET_PER_UNIT = 1_000_000
const WEEKEND_TARGET_PER_UNIT = 2_000_000

interface OwnerOverviewViewProps {
  theme: 'light' | 'dark'
  onNavigate: (tab: 'finance' | 'attendance' | 'members' | 'settings', subTab?: string) => void
}

interface ParsedVoidRequest {
  by: string
  at: string
  reason: string
}

function parseVoidRequest(notes?: string | null): ParsedVoidRequest | null {
  if (!notes) return null
  const m = notes.match(/\[AJUKAN_VOID\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/)
  if (!m) return null
  return { by: m[1], at: m[2], reason: m[3] }
}

function stripVoidRequest(notes?: string | null): string {
  if (!notes) return ''
  return notes
    .replace(/\s*\|\s*\[AJUKAN_VOID\|[^\]]+\]/g, '')
    .replace(/\[AJUKAN_VOID\|[^\]]+\]\s*\|\s*/g, '')
    .replace(/\[AJUKAN_VOID\|[^\]]+\]/g, '')
    .trim()
}

function computePeriodTarget(startDate: string, endDate: string): {
  perUnit: number
  weekdays: number
  weekends: number
  isSingleDay: boolean
  isWeekendDay: boolean
  label: string
} {
  const cur = new Date(`${startDate}T12:00:00Z`)
  const end = new Date(`${endDate}T12:00:00Z`)
  let weekdays = 0
  let weekends = 0
  let guard = 0
  while (cur <= end && guard < 400) {
    const dow = cur.getUTCDay()
    if (dow === 0 || dow === 6) weekends += 1
    else weekdays += 1
    cur.setUTCDate(cur.getUTCDate() + 1)
    guard += 1
  }
  const perUnit = weekdays * WEEKDAY_TARGET_PER_UNIT + weekends * WEEKEND_TARGET_PER_UNIT
  const isSingleDay = weekdays + weekends === 1
  const isWeekendDay = isSingleDay && weekends === 1
  const label = isSingleDay
    ? isWeekendDay
      ? 'Target Weekend · Rp 2 jt / unit'
      : 'Target Weekday · Rp 1 jt / unit'
    : `${weekdays} WD (1jt) + ${weekends} WE (2jt) · ${fmtRpCompact(perUnit)} / unit`

  return { perUnit, weekdays, weekends, isSingleDay, isWeekendDay, label }
}

interface StudioTxWithReg extends Transaction {
  registrations?: Pick<Registration, 'id' | 'booking_type' | 'addons' | 'customer_name'> | null
}

export const OwnerOverviewView: React.FC<OwnerOverviewViewProps> = ({ theme, onNavigate }) => {
  const [period, setPeriod] = useState<OwnerPeriodKey>('today')
  const [customStart, setCustomStart] = useState<string>(() => getWibToday())
  const [customEnd, setCustomEnd] = useState<string>(() => getWibToday())
  const [loading, setLoading] = useState(true)
  const [transactions, setTransactions] = useState<StudioTxWithReg[]>([])
  const [cafeOrders, setCafeOrders] = useState<CafeOrder[]>([])
  const [todayCafeOrders, setTodayCafeOrders] = useState<CafeOrder[]>([])
  const [studioSheet, setStudioSheet] = useState<StudioSheetFinanceData | null>(null)
  const [hauseSheet, setHauseSheet] = useState<SheetFinanceData | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [attendances, setAttendances] = useState<Attendance[]>([])
  const [todayAttendances, setTodayAttendances] = useState<Attendance[]>([])
  const [crews, setCrews] = useState<Crew[]>([])

  // Owner confirmations queue (not scoped by period so nothing is missed)
  const [pendingVoidOrders, setPendingVoidOrders] = useState<CafeOrder[]>([])
  const [pendingStampClaims, setPendingStampClaims] = useState<MpcStampClaimWithMember[]>([])
  const [pendingMembers, setPendingMembers] = useState<MpcMember[]>([])
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [expenseTab, setExpenseTab] = useState<'studio' | 'hause'>('studio')
  const [expensesExpanded, setExpensesExpanded] = useState(true)
  const [now, setNow] = useState(() => new Date())

  // Dokumentasi Absen & Piket state (replaces Kru Bertugas Hari Ini)
  const [docTab, setDocTab] = useState<'absen' | 'piket'>('absen')
  const [docDate, setDocDate] = useState<string>(() => getWibToday())
  const [docAtts, setDocAtts] = useState<Attendance[]>([])
  const [docPiket, setDocPiket] = useState<PiketChecklistRecord>({})
  const [docLoading, setDocLoading] = useState(false)
  const [docLightbox, setDocLightbox] = useState<{ url: string; title: string; subtitle?: string } | null>(null)

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const wibDayLabel = useMemo(
    () =>
      now.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Jakarta',
      }),
    [now]
  )

  const wibTimeLabel = useMemo(
    () =>
      now.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      }),
    [now]
  )

  const range = useMemo(
    () => getOwnerDateRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  )
  const studioRange = useMemo(
    () => (period === 'month' || period === 'cycle' ? getStudioCycleRange() : range),
    [period, range]
  )
  const hauseRange = useMemo(
    () => (period === 'month' || period === 'cycle' ? getHauseFullMonthRange() : range),
    [period, range]
  )
  const todayStr = useMemo(() => getWibToday(), [])

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev))
    }, 3200)
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const expStartDate =
        studioRange.startDate <= hauseRange.startDate ? studioRange.startDate : hauseRange.startDate
      const expEndDate =
        studioRange.endDate >= hauseRange.endDate ? studioRange.endDate : hauseRange.endDate
      const attStartIso = `${expStartDate}T00:00:00+07:00`
      const attEndIso = `${expEndDate}T23:59:59+07:00`

      const [
        txRes,
        cafeRes,
        todayCafeRes,
        expRes,
        attRes,
        todayAttRes,
        crewRes,
        voidOrdersRes,
        stampClaimsRes,
        pendingMembersRes,
        studioSheetData,
        hauseSheetData,
      ] = await Promise.all([
        supabase
          .from('transactions')
          .select('*, registrations(id, booking_type, addons, customer_name)')
          .eq('status', 'PAID')
          .gte('created_at', studioRange.startIso)
          .lte('created_at', studioRange.endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('cafe_orders')
          .select('*, items:cafe_order_items(*)')
          .eq('status', 'PAID')
          .gte('created_at', hauseRange.startIso)
          .lte('created_at', hauseRange.endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('cafe_orders')
          .select('*, items:cafe_order_items(*)')
          .eq('status', 'PAID')
          .gte('created_at', `${todayStr}T00:00:00+07:00`)
          .lte('created_at', `${todayStr}T23:59:59+07:00`)
          .order('created_at', { ascending: false }),
        supabase
          .from('expenses')
          .select('*')
          .gte('tanggal', expStartDate)
          .lte('tanggal', expEndDate)
          .order('tanggal', { ascending: false }),
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', attStartIso)
          .lte('clock_in', attEndIso)
          .order('clock_in', { ascending: false }),
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', `${todayStr}T00:00:00+07:00`)
          .lte('clock_in', `${todayStr}T23:59:59+07:00`)
          .order('clock_in', { ascending: false }),
        supabase.from('crew').select('*').order('nama', { ascending: true }),
        // All PAID cafe orders that carry a pending void request tag
        (supabase.from('cafe_orders') as any)
          .select('*')
          .eq('status', 'PAID')
          .ilike('notes', '%[AJUKAN_VOID|%')
          .order('created_at', { ascending: false }),
        // Pending MPC stamp claims
        (supabase.from('mera_member_stamp_claims') as any)
          .select('*, mera_members(id, member_code, full_name, instagram_handle, hause_stamps, has_vip_badge, status)')
          .eq('approval_status', 'pending')
          .order('created_at', { ascending: true }),
        // Pending MPC member activations
        (supabase.from('mera_members') as any)
          .select('*')
          .eq('status', 'pending_payment')
          .order('created_at', { ascending: false })
          .limit(10),
        fetchStudioSheetFinance().catch(() => null),
        fetchHauseSheetFinance().catch(() => null),
      ])

      setTransactions((txRes.data || []) as StudioTxWithReg[])
      setCafeOrders((cafeRes.data || []) as CafeOrder[])
      setTodayCafeOrders((todayCafeRes.data || []) as CafeOrder[])
      setStudioSheet(studioSheetData)
      setHauseSheet(hauseSheetData)
      setExpenses((expRes.data || []) as Expense[])
      setAttendances((attRes.data || []) as Attendance[])
      setTodayAttendances((todayAttRes.data || []) as Attendance[])
      setCrews((crewRes.data || []) as Crew[])

      const rawVoids = (voidOrdersRes.data || []) as CafeOrder[]
      setPendingVoidOrders(rawVoids.filter((o) => Boolean(parseVoidRequest(o.notes))))
      setPendingStampClaims((stampClaimsRes.data || []) as MpcStampClaimWithMember[])
      setPendingMembers((pendingMembersRes.data || []) as MpcMember[])
    } catch (err) {
      console.error('OwnerOverview load error:', err)
    } finally {
      setLoading(false)
    }
  }, [
    studioRange.startDate,
    studioRange.endDate,
    studioRange.startIso,
    studioRange.endIso,
    hauseRange.startDate,
    hauseRange.endDate,
    hauseRange.startIso,
    hauseRange.endIso,
    todayStr,
  ])

  useEffect(() => {
    loadData()
  }, [loadData])

  const loadDocsForDate = useCallback(async (dateStr: string) => {
    setDocLoading(true)
    try {
      const [attRes, piketRec] = await Promise.all([
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', `${dateStr}T00:00:00+07:00`)
          .lte('clock_in', `${dateStr}T23:59:59+07:00`)
          .order('clock_in', { ascending: false }),
        fetchPiketChecklistFromDb(dateStr),
      ])
      setDocAtts((attRes.data || []) as Attendance[])
      setDocPiket(piketRec)
    } catch (err) {
      console.error('OwnerOverview loadDocsForDate error:', err)
    } finally {
      setDocLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDocsForDate(docDate)
  }, [docDate, loadDocsForDate])

  const crewMap = useMemo(() => {
    const map = new Map<string, Crew>()
    crews.forEach((c) => map.set(c.id, c))
    return map
  }, [crews])

  const metrics = useMemo(() => {
    // Studio Revenue & Performance Breakdown (DB Real + Missing Sheet Backfill)
    const studioDbRev = transactions.reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const studioDbCash = transactions
      .filter((t) => t.payment_method === 'CASH')
      .reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const studioDbNonCash = studioDbRev - studioDbCash
    const studioDiscount = transactions.reduce((s, t) => s + Number(t.discount_amount || 0), 0)

    const studioActiveDaysSet = new Set<string>()
    const studioRoomMap = new Map<string, { name: string; count: number; revenue: number }>()
    let studioTotalPax = 0
    let studioOnlineCount = 0
    let studioWalkinCount = 0
    for (const t of transactions) {
      const dk = toWibDateKey(t.created_at)
      if (dk) studioActiveDaysSet.add(dk)
      const reg = t.registrations
      const addons = reg?.addons
      const roomName =
        (addons?.room || '').trim() ||
        (addons?.variant || '').trim() ||
        'Self Photo'
      const prevRoom = studioRoomMap.get(roomName) || { name: roomName, count: 0, revenue: 0 }
      prevRoom.count += 1
      prevRoom.revenue += Number(t.total_amount || 0)
      studioRoomMap.set(roomName, prevRoom)
      studioTotalPax += Math.max(1, Number(addons?.pax || 1))
      const bt = (reg?.booking_type || '').toUpperCase()
      if (bt.includes('ONLINE')) studioOnlineCount += 1
      else studioWalkinCount += 1
    }

    // Backfill Studio sales from spreadsheet for dates in studioRange not yet in DB
    const missingStudioSheetDays = (studioSheet?.dailyRows || []).filter(
      (d) =>
        Boolean(d.isoDate) &&
        d.isoDate >= studioRange.startDate &&
        d.isoDate <= studioRange.endDate &&
        !studioActiveDaysSet.has(d.isoDate) &&
        d.omset > 0
    )
    let studioSheetRev = 0
    let studioSheetCash = 0
    let studioSheetQris = 0
    let studioSheetSessions = 0
    for (const d of missingStudioSheetDays) {
      studioActiveDaysSet.add(d.isoDate)
      studioSheetRev += Number(d.omset || 0)
      studioSheetCash += Number(d.cash || 0)
      studioSheetQris += Number(d.qris || 0)
      studioSheetSessions += d.sessions.length
      for (const s of d.sessions) {
        const roomName = (s.packageName || 'Self Photo').trim()
        const prevRoom = studioRoomMap.get(roomName) || { name: roomName, count: 0, revenue: 0 }
        prevRoom.count += 1
        prevRoom.revenue += Number(s.totalAmount || 0)
        studioRoomMap.set(roomName, prevRoom)
        if ((s.status || '').toLowerCase().includes('book')) studioOnlineCount += 1
        else studioWalkinCount += 1
      }
    }

    const studioRev = studioDbRev + studioSheetRev
    const studioCash = studioDbCash + studioSheetCash
    const studioNonCash = studioDbNonCash + studioSheetQris
    const studioCount = transactions.length + studioSheetSessions
    const studioActiveDays = Math.max(1, studioActiveDaysSet.size)
    const studioAvgPerSession = studioCount > 0 ? Math.round(studioRev / studioCount) : 0
    const studioAvgPerDay = studioRev > 0 ? Math.round(studioRev / studioActiveDays) : 0
    const studioRooms = Array.from(studioRoomMap.values()).sort((a, b) => b.revenue - a.revenue)

    // Hause Revenue & Top Selling Menu Today (DB Real + Missing Sheet Backfill)
    const hauseDbRev = cafeOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0)
    let hauseDbCash = 0
    let hauseDbQris = 0
    let hauseTransfer = 0
    let hauseTotalItems = 0
    const hauseActiveDaysSet = new Set<string>()
    const hauseMenuMap = new Map<string, { name: string; qty: number; revenue: number }>()

    for (const o of cafeOrders) {
      const dk = toWibDateKey(o.created_at)
      if (dk) hauseActiveDaysSet.add(dk)
      const amt = Number(o.total_amount || 0)
      if (o.payment_method === 'CASH') hauseDbCash += amt
      else if (o.payment_method === 'QRIS') hauseDbQris += amt
      else if (o.payment_method === 'TRANSFER') hauseTransfer += amt
      else if (o.payment_method === 'CASH_QRIS') {
        const cPart = Math.min(amt, Number(o.cash_tendered || 0))
        hauseDbCash += cPart
        hauseDbQris += Math.max(0, amt - cPart)
      }

      for (const it of o.items || []) {
        const q = Number(it.quantity) || 1
        hauseTotalItems += q
      }
    }

    // Backfill Méra Hause sales from spreadsheet for dates in hauseRange not yet in DB
    const missingHauseSheetDays = (hauseSheet?.dailyRows || []).filter(
      (d) =>
        Boolean(d.isoDate) &&
        d.isoDate >= hauseRange.startDate &&
        d.isoDate <= hauseRange.endDate &&
        !hauseActiveDaysSet.has(d.isoDate) &&
        d.omset > 0
    )
    let hauseSheetRev = 0
    let hauseSheetCash = 0
    let hauseSheetQris = 0
    for (const d of missingHauseSheetDays) {
      hauseActiveDaysSet.add(d.isoDate)
      hauseSheetRev += Number(d.omset || 0)
      hauseSheetCash += Number(d.cash || 0)
      hauseSheetQris += Number(d.qris || 0)
    }

    const hauseRev = hauseDbRev + hauseSheetRev
    const hauseCash = hauseDbCash + hauseSheetCash
    const hauseQris = hauseDbQris + hauseSheetQris

    for (const o of todayCafeOrders) {
      for (const it of o.items || []) {
        const q = Number(it.quantity) || 1
        const sub = Number(it.subtotal) || (Number(it.price) || 0) * q
        const key = (it.product_name || 'Menu').trim()
        const prev = hauseMenuMap.get(key) || { name: key, qty: 0, revenue: 0 }
        prev.qty += q
        prev.revenue += sub
        hauseMenuMap.set(key, prev)
      }
    }
    const hauseNonCash = hauseRev - hauseCash
    const hauseActiveDays = Math.max(1, hauseActiveDaysSet.size)
    const hauseAvgPerOrder = cafeOrders.length > 0 ? Math.round(hauseDbRev / cafeOrders.length) : 0
    const hauseAvgPerDay = hauseRev > 0 ? Math.round(hauseRev / hauseActiveDays) : 0
    const hauseTopMenus = Array.from(hauseMenuMap.values())
      .sort((a, b) => (b.qty !== a.qty ? b.qty - a.qty : b.revenue - a.revenue))
      .slice(0, 6)

    const totalRev = studioRev + hauseRev
    const totalCash = studioCash + hauseCash
    const totalNonCash = studioNonCash + hauseNonCash

    // Expenses Split (scoped to each unit's own date range)
    let studioExp = 0
    let hauseExp = 0
    expenses.forEach((e) => {
      const amt = Number(e.jumlah || 0)
      const d = (e.tanggal || '').slice(0, 10)
      if (isCafeExpenseRow(e)) {
        if (d >= hauseRange.startDate && d <= hauseRange.endDate) hauseExp += amt
      } else {
        if (d >= studioRange.startDate && d <= studioRange.endDate) studioExp += amt
      }
    })
    const totalExp = studioExp + hauseExp

    // Payroll estimate in period (scoped to each unit's own date range)
    let studioPayroll = 0
    let hausePayroll = 0
    attendances.forEach((a) => {
      const crew = crewMap.get(a.crew_id)
      const attDate = toWibDateKey(a.clock_in)
      const isIntern = crew?.status_gaji === 'INTERN'
      const net = isIntern
        ? Number(a.base_rate || 0)
        : Math.max(0, Number(a.base_rate || 0) - Number(a.penalty_amount || 0)) + Number(a.bonus_amount || 0)
      if (isCafeCrew(crew)) {
        if (attDate >= hauseRange.startDate && attDate <= hauseRange.endDate) hausePayroll += net
      } else {
        if (attDate >= studioRange.startDate && attDate <= studioRange.endDate) studioPayroll += net
      }
    })
    const totalPayroll = studioPayroll + hausePayroll
    const netOperating = totalRev - totalExp
    const netAfterPayroll = totalRev - totalExp - totalPayroll

    const studioPct = totalRev > 0 ? Math.round((studioRev / totalRev) * 100) : 50
    const hausePct = totalRev > 0 ? 100 - studioPct : 50

    return {
      studioRev,
      studioSheetDays: missingStudioSheetDays.length,
      studioSheetRev,
      studioCash,
      studioNonCash,
      studioDiscount,
      studioCount,
      studioActiveDays: studioActiveDaysSet.size,
      studioAvgPerSession,
      studioAvgPerDay,
      studioTotalPax,
      studioOnlineCount,
      studioWalkinCount,
      studioRooms,
      hauseRev,
      hauseSheetDays: missingHauseSheetDays.length,
      hauseSheetRev,
      hauseCash,
      hauseQris,
      hauseTransfer,
      hauseNonCash,
      hauseCount: cafeOrders.length,
      hauseActiveDays: hauseActiveDaysSet.size,
      hauseTotalItems,
      hauseAvgPerOrder,
      hauseAvgPerDay,
      hauseTopMenus,
      totalRev,
      totalCash,
      totalNonCash,
      totalCount: studioCount + cafeOrders.length,
      studioExp,
      hauseExp,
      totalExp,
      totalPayroll,
      netOperating,
      netAfterPayroll,
      studioPct,
      hausePct,
    }
  }, [transactions, cafeOrders, todayCafeOrders, studioSheet, hauseSheet, expenses, attendances, crewMap, studioRange, hauseRange])

  const studioTargetEnd = studioRange.endDate > todayStr ? todayStr : studioRange.endDate
  const hauseTargetEnd = hauseRange.endDate > todayStr ? todayStr : hauseRange.endDate

  const studioTargetInfo = useMemo(
    () => computePeriodTarget(studioRange.startDate, studioTargetEnd),
    [studioRange.startDate, studioTargetEnd]
  )
  const hauseTargetInfo = useMemo(
    () => computePeriodTarget(hauseRange.startDate, hauseTargetEnd),
    [hauseRange.startDate, hauseTargetEnd]
  )

  const studioTargetPct =
    studioTargetInfo.perUnit > 0 ? Math.round((metrics.studioRev / studioTargetInfo.perUnit) * 100) : 0
  const hauseTargetPct =
    hauseTargetInfo.perUnit > 0 ? Math.round((metrics.hauseRev / hauseTargetInfo.perUnit) * 100) : 0

  const totalPendingApprovals =
    pendingVoidOrders.length + pendingStampClaims.length + pendingMembers.length

  // ── Owner Confirmation Handlers ──
  const handleApproveVoid = async (ord: CafeOrder) => {
    const req = parseVoidRequest(ord.notes)
    setBusyKey(`void-acc-${ord.id}`)
    try {
      const stamp = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
      const reqPart = req?.by ? ` · Diajukan: ${req.by}` : ''
      const reasonPart = req?.reason ? ` · Alasan: ${req.reason}` : ''
      const auditNote = `[VOID oleh Owner · ${stamp}${reqPart}${reasonPart}]`
      const nextNotes = [stripVoidRequest(ord.notes), auditNote].filter(Boolean).join(' | ')

      const { error } = await (supabase.from('cafe_orders') as any)
        .update({ status: 'CANCELLED', notes: nextNotes })
        .eq('id', ord.id)
      if (error) throw new Error(error.message)

      const restored = await restoreStockForVoidedOrder(ord.order_number, 'Owner')
      setPendingVoidOrders((prev) => prev.filter((o) => o.id !== ord.id))
      setCafeOrders((prev) => prev.filter((o) => o.id !== ord.id))
      showToast(
        'ok',
        restored > 0
          ? `Void #${ord.order_number} di-ACC · ${restored} stok bahan dikembalikan`
          : `Void #${ord.order_number} di-ACC oleh Owner`
      )
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal ACC void transaksi.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleRejectVoid = async (ord: CafeOrder) => {
    setBusyKey(`void-rej-${ord.id}`)
    try {
      const stamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      const baseNotes = stripVoidRequest(ord.notes)
      const nextNotes = [baseNotes, `[VOID DITOLAK Owner · ${stamp}]`].filter(Boolean).join(' | ')

      const { error } = await (supabase.from('cafe_orders') as any)
        .update({ notes: nextNotes })
        .eq('id', ord.id)
      if (error) throw new Error(error.message)

      setPendingVoidOrders((prev) => prev.filter((o) => o.id !== ord.id))
      showToast('ok', `Pengajuan void #${ord.order_number} ditolak · transaksi tetap aktif`)
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menolak pengajuan void.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleApproveStampClaim = async (claim: MpcStampClaimWithMember) => {
    const m = claim.mera_members
    if (!m) {
      showToast('err', 'Data member tidak ditemukan.')
      return
    }
    setBusyKey(`stamp-acc-${claim.id}`)
    try {
      const stampsToAdd = claim.calculated_stamps === 2 ? 2 : 1
      const nextHause = Math.min(MPC_HAUSE_STAMP_TARGET, m.hause_stamps + stampsToAdd)
      const unlockVip = m.has_vip_badge || nextHause >= MPC_HAUSE_STAMP_TARGET

      const { error: claimErr } = await (supabase.from('mera_member_stamp_claims') as any)
        .update({
          approval_status: 'approved',
          calculated_stamps: stampsToAdd,
        })
        .eq('id', claim.id)
      if (claimErr) throw new Error(claimErr.message)

      const { error: memberErr } = await (supabase.from('mera_members') as any)
        .update({
          hause_stamps: nextHause,
          has_vip_badge: unlockVip,
        })
        .eq('id', m.id)
      if (memberErr) throw new Error(memberErr.message)

      await (supabase.from('mera_member_redemptions') as any).insert({
        member_id: m.id,
        benefit_type: 'hause_stamp_add',
        notes: `Struk ${claim.receipt_number ?? '-'} (${claim.receipt_date}, Rp ${Number(claim.detected_total).toLocaleString('id-ID')}) → +${stampsToAdd} Stamp (${m.hause_stamps} → ${nextHause})`,
        staff_name: 'Owner',
      })

      setPendingStampClaims((prev) => prev.filter((c) => c.id !== claim.id))
      showToast('ok', `Klaim stamp ${m.full_name} di-ACC (+${stampsToAdd} Stamp Hause)`)
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menyetujui klaim stamp.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleRejectStampClaim = async (claim: MpcStampClaimWithMember) => {
    setBusyKey(`stamp-rej-${claim.id}`)
    try {
      const { error } = await (supabase.from('mera_member_stamp_claims') as any)
        .update({ approval_status: 'rejected' })
        .eq('id', claim.id)
      if (error) throw new Error(error.message)

      setPendingStampClaims((prev) => prev.filter((c) => c.id !== claim.id))
      showToast('ok', 'Klaim stamp struk ditolak.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menolak klaim stamp.')
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div>
      {/* Top Row: Hari & Jam + Pills Rentang Tanggal + Refresh */}
      <div className="owner-overview-bar">
        <div className="owner-overview-bar-head">
          <div className="owner-overview-clock">
            <span className="owner-overview-clock-day">{wibDayLabel}</span>
            <span className="owner-overview-clock-dot">·</span>
            <span className="owner-overview-clock-time">{wibTimeLabel} WIB</span>
          </div>

          <button
            type="button"
            className="owner-icon-btn owner-overview-refresh-mobile"
            onClick={loadData}
            disabled={loading}
            title={`Refresh (${range.label})`}
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} />
          </button>
        </div>

        <div className="owner-overview-controls">
          <div className="owner-segmented owner-overview-pills" role="tablist" aria-label="Periode Laporan">
            {(
              [
                ['today', 'Hari ini'],
                ['yesterday', 'Kemarin'],
                ['month', 'Bulan ini'],
                ['custom', 'Rentang'],
              ] as Array<[OwnerPeriodKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`owner-seg-btn ${period === key ? 'active' : ''}`}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="owner-icon-btn owner-overview-refresh-desktop"
            onClick={loadData}
            disabled={loading}
            title={`Refresh (${range.label})`}
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {period === 'custom' && (
        <div
          className="owner-card"
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>
            Rentang Tanggal:
          </span>
          <input
            type="date"
            className="owner-input"
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12.5 }}
            value={customStart}
            onChange={(e) => {
              if (e.target.value) setCustomStart(e.target.value)
            }}
          />
          <span style={{ fontSize: 12, color: 'var(--mera-text-tertiary)' }}>s/d</span>
          <input
            type="date"
            className="owner-input"
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12.5 }}
            value={customEnd}
            onChange={(e) => {
              if (e.target.value) setCustomEnd(e.target.value)
            }}
          />
        </div>
      )}

      {/* Business Unit Split Card (Top) */}
      <div className="owner-card" style={{ marginBottom: 18 }}>
        <div className="owner-unit-grid">
          <div className="owner-unit-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
              <img
                src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
                alt="Méra"
                className="owner-unit-logo-mera"
              />
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)' }}>
                {metrics.studioCount} sesi · {metrics.studioPct}%
              </span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 4, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRp(metrics.studioRev)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
              Exp: {fmtRpCompact(metrics.studioExp)} · Net: {fmtRpCompact(metrics.studioRev - metrics.studioExp)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 4 }}>
              Cash {fmtRpCompact(metrics.studioCash)} · QRIS {fmtRpCompact(metrics.studioNonCash)}
            </div>
            {(period === 'month' || period === 'cycle') && (
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--mera-accent-bright)', marginTop: 4 }}>
                Siklus 26–25: {fmtWibShortDate(studioRange.startDate)} – {fmtWibShortDate(studioRange.endDate)}
                {metrics.studioSheetDays > 0 ? ` · +${metrics.studioSheetDays}h Sheet` : ''}
              </div>
            )}

            {/* Target Bar Studio */}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                  <Target size={11} />
                  {studioTargetInfo.isSingleDay
                    ? `Target ${studioTargetInfo.isWeekendDay ? 'Weekend' : 'Weekday'} (${fmtRpCompact(studioTargetInfo.perUnit)})`
                    : `Target (${fmtRpCompact(studioTargetInfo.perUnit)})`}
                </span>
                <span className={`owner-pill ${studioTargetPct >= 100 ? 'success' : 'studio'}`} style={{ padding: '1px 7px', fontSize: 10.5 }}>
                  {studioTargetPct >= 100 ? `✓ ${studioTargetPct}%` : `${studioTargetPct}%`}
                </span>
              </div>
              <div className="owner-target-track" style={{ height: 7 }}>
                <div
                  className={`owner-target-fill-studio${studioTargetPct >= 100 ? ' owner-target-fill-done' : ''}`}
                  style={{ width: `${Math.min(100, studioTargetPct)}%` }}
                />
              </div>
              <div style={{ fontSize: 10.5, color: studioTargetPct >= 100 ? 'var(--mera-success)' : 'var(--mera-text-tertiary)' }}>
                {metrics.studioRev >= studioTargetInfo.perUnit
                  ? `Tercapai (+${fmtRpCompact(metrics.studioRev - studioTargetInfo.perUnit)})`
                  : `Kurang ${fmtRpCompact(studioTargetInfo.perUnit - metrics.studioRev)}`}
              </div>
            </div>
          </div>

          <div className="owner-unit-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
              <img
                src="/mera%20hause%20logo.png"
                alt="Méra Hause"
                className="owner-unit-logo-hause"
              />
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)' }}>
                {metrics.hauseCount} order · {metrics.hausePct}%
              </span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 4, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRp(metrics.hauseRev)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
              Exp: {fmtRpCompact(metrics.hauseExp)} · Net: {fmtRpCompact(metrics.hauseRev - metrics.hauseExp)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 4 }}>
              Cash {fmtRpCompact(metrics.hauseCash)} · QRIS {fmtRpCompact(metrics.hauseNonCash)}
            </div>
            {(period === 'month' || period === 'cycle') && (
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--mera-gold)', marginTop: 4 }}>
                Full Bulan: {fmtWibShortDate(hauseRange.startDate)} – {fmtWibShortDate(hauseRange.endDate)}
                {metrics.hauseSheetDays > 0 ? ` · +${metrics.hauseSheetDays}h Sheet` : ''}
              </div>
            )}

            {/* Target Bar Méra Hause */}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                  <Target size={11} />
                  {hauseTargetInfo.isSingleDay
                    ? `Target ${hauseTargetInfo.isWeekendDay ? 'Weekend' : 'Weekday'} (${fmtRpCompact(hauseTargetInfo.perUnit)})`
                    : `Target (${fmtRpCompact(hauseTargetInfo.perUnit)})`}
                </span>
                <span className={`owner-pill ${hauseTargetPct >= 100 ? 'success' : 'hause'}`} style={{ padding: '1px 7px', fontSize: 10.5 }}>
                  {hauseTargetPct >= 100 ? `✓ ${hauseTargetPct}%` : `${hauseTargetPct}%`}
                </span>
              </div>
              <div className="owner-target-track" style={{ height: 7 }}>
                <div
                  className={`owner-target-fill-hause${hauseTargetPct >= 100 ? ' owner-target-fill-done' : ''}`}
                  style={{ width: `${Math.min(100, hauseTargetPct)}%` }}
                />
              </div>
              <div style={{ fontSize: 10.5, color: hauseTargetPct >= 100 ? 'var(--mera-success)' : 'var(--mera-text-tertiary)' }}>
                {metrics.hauseRev >= hauseTargetInfo.perUnit
                  ? `Tercapai (+${fmtRpCompact(metrics.hauseRev - hauseTargetInfo.perUnit)})`
                  : `Kurang ${fmtRpCompact(hauseTargetInfo.perUnit - metrics.hauseRev)}`}
              </div>
            </div>
          </div>
        </div>

        {/* Total Omzet Gabungan */}
        <div className="owner-kpi-card hero" style={{ marginTop: 14 }}>
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Omzet Gabungan</span>
            <TrendingUp size={16} />
          </div>
          <div className="owner-kpi-value">{fmtRp(metrics.totalRev)}</div>
          <div className="owner-kpi-sub">
            <span>Studio {fmtRpCompact(metrics.studioRev)}</span>
            <span>•</span>
            <span>Hause {fmtRpCompact(metrics.hauseRev)}</span>
            <span>•</span>
            <span>{metrics.totalCount} trx</span>
          </div>
        </div>

        {/* Estimasi Net Profit */}
        <div
          className="owner-unit-box"
          style={{
            marginTop: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Estimasi Net Profit</span>
            <Wallet size={16} style={{ color: 'var(--mera-success)' }} />
          </div>
          <div
            className="owner-kpi-value"
            style={{ color: metrics.netAfterPayroll >= 0 ? 'var(--mera-success)' : 'var(--mera-error)' }}
          >
            {fmtRp(metrics.netAfterPayroll)}
          </div>
          <div className="owner-kpi-sub">
            <span>Gross {fmtRpCompact(metrics.netOperating)}</span>
            <span>•</span>
            <span>Total Exp {fmtRpCompact(metrics.totalExp)}</span>
            <span>•</span>
            <span>Est. Gaji {fmtRpCompact(metrics.totalPayroll)}</span>
          </div>
        </div>

        {/* Payment Methods Summary */}
        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid var(--mera-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 12,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mera-text-secondary)' }}>
            <Banknote size={14} /> Total Cash: <strong style={{ color: 'var(--mera-text-primary)' }}>{fmtRp(metrics.totalCash)}</strong>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mera-text-secondary)' }}>
            <QrCode size={14} /> Total QRIS/Transfer: <strong style={{ color: 'var(--mera-text-primary)' }}>{fmtRp(metrics.totalNonCash)}</strong>
          </span>
        </div>
      </div>

      {/* Total Pengeluaran: Studio (Kiri) & Méra Hause (Kanan) */}
      <div className="owner-grid-2">
        <div
          className={`owner-kpi-card owner-exp-selectable${expenseTab === 'studio' ? ' is-selected' : ''}`}
          onClick={() => {
            setExpenseTab('studio')
            setExpensesExpanded(true)
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setExpenseTab('studio')
              setExpensesExpanded(true)
            }
          }}
        >
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Pengeluaran Studio</span>
            <TrendingDown size={16} style={{ color: 'var(--mera-error)' }} />
          </div>
          <div className="owner-kpi-value">{fmtRp(metrics.studioExp)}</div>
          <div className="owner-kpi-sub">
            <span>Omzet {fmtRpCompact(metrics.studioRev)}</span>
            <span>•</span>
            <span>Net {fmtRpCompact(metrics.studioRev - metrics.studioExp)}</span>
          </div>
        </div>

        <div
          className={`owner-kpi-card owner-exp-selectable${expenseTab === 'hause' ? ' is-selected' : ''}`}
          onClick={() => {
            setExpenseTab('hause')
            setExpensesExpanded(true)
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setExpenseTab('hause')
              setExpensesExpanded(true)
            }
          }}
        >
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Pengeluaran Méra Hause</span>
            <TrendingDown size={16} style={{ color: 'var(--mera-error)' }} />
          </div>
          <div className="owner-kpi-value">{fmtRp(metrics.hauseExp)}</div>
          <div className="owner-kpi-sub">
            <span>Omzet {fmtRpCompact(metrics.hauseRev)}</span>
            <span>•</span>
            <span>Net {fmtRpCompact(metrics.hauseRev - metrics.hauseExp)}</span>
          </div>
        </div>
      </div>

      {/* Input Pengeluaran Studio & Méra Hause */}
      <div className="owner-card" style={{ marginBottom: 18 }}>
        <div className="owner-expense-header">
          <div className="owner-segmented owner-expense-tabs">
            <button
              type="button"
              className={`owner-seg-btn ${expenseTab === 'studio' ? 'active' : ''}`}
              onClick={() => {
                setExpenseTab('studio')
                setExpensesExpanded(true)
              }}
            >
              <Camera size={14} /> Studio Expenses
            </button>
            <button
              type="button"
              className={`owner-seg-btn ${expenseTab === 'hause' ? 'active' : ''}`}
              onClick={() => {
                setExpenseTab('hause')
                setExpensesExpanded(true)
              }}
            >
              <Coffee size={14} /> Hause Expenses
            </button>
          </div>

          <button
            type="button"
            className="owner-icon-btn"
            onClick={() => setExpensesExpanded((prev) => !prev)}
            title={expensesExpanded ? 'Tutup form expenses' : 'Buka form expenses'}
          >
            {expensesExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>{expensesExpanded ? 'Tutup' : 'Input'}</span>
          </button>
        </div>

        {expensesExpanded && (
          <div className="hause-root owner-embedded-expenses">
            {expenseTab === 'studio' ? (
              <OwnerStudioExpensesView />
            ) : (
              <CafeExpensesView staffName="Owner" role="owner" />
            )}
          </div>
        )}
      </div>

      {/* ═══ OVERVIEW MÉRA SELFSTUDIO ═══ */}
      <div className="owner-card" style={{ marginBottom: 14 }}>
        <div className="owner-section-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <img
              src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
              alt="Méra SelfStudio"
              style={{ height: 22, width: 'auto', objectFit: 'contain' }}
            />
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--mera-text-primary)', lineHeight: 1.2 }}>
                Overview Studio
              </div>
              <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                {studioRange.label}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="owner-icon-btn"
            onClick={() => onNavigate('finance', 'studio')}
          >
            <span>Finance Studio</span>
            <ArrowRight size={13} />
          </button>
        </div>

        {/* Studio KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, marginBottom: 12 }}>
          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Total Sesi</div>
            <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {metrics.studioCount} <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--mera-text-tertiary)' }}>sesi</span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              {metrics.studioOnlineCount} booking · {metrics.studioWalkinCount} walk-in
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Rata-rata / Sesi</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRpCompact(metrics.studioAvgPerSession)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              ~{metrics.studioTotalPax} tamu
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Rata-rata / Hari</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRpCompact(metrics.studioAvgPerDay)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              {metrics.studioActiveDays} hari aktif
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Net Studio</div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginTop: 2,
                fontVariantNumeric: 'tabular-nums',
                color: metrics.studioRev - metrics.studioExp >= 0 ? 'var(--mera-success)' : 'var(--mera-error)',
              }}
            >
              {fmtRpCompact(metrics.studioRev - metrics.studioExp)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              Diskon {fmtRpCompact(metrics.studioDiscount)}
            </div>
          </div>
        </div>

        {/* Studio Room / Package Breakdown */}
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mera-text-secondary)', marginBottom: 8 }}>
            Performa per Ruangan / Paket
          </div>
          {metrics.studioRooms.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--mera-text-tertiary)', padding: '12px 0', textAlign: 'center' }}>
              Belum ada sesi Studio pada periode ini.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {metrics.studioRooms.slice(0, 6).map((room) => {
                const share = metrics.studioRev > 0 ? Math.round((room.revenue / metrics.studioRev) * 100) : 0
                return (
                  <div key={room.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                      <span style={{ fontWeight: 600, color: 'var(--mera-text-primary)' }}>
                        {room.name}{' '}
                        <span style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', fontWeight: 500 }}>
                          ({room.count} sesi · {share}%)
                        </span>
                      </span>
                      <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtRp(room.revenue)}</strong>
                    </div>
                    <div className="owner-target-track" style={{ height: 5 }}>
                      <div
                        className="owner-target-fill-studio"
                        style={{ width: `${Math.max(4, share)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ═══ OVERVIEW MÉRA HAUSE ═══ */}
      <div className="owner-card" style={{ marginBottom: 18 }}>
        <div className="owner-section-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <img
              src="/mera%20hause%20logo.png"
              alt="Méra Hause"
              className="owner-unit-logo-hause"
              style={{ height: 22 }}
            />
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--mera-text-primary)', lineHeight: 1.2 }}>
                Overview Méra Hause
              </div>
              <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                {hauseRange.label}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="owner-icon-btn"
            onClick={() => onNavigate('finance', 'hause_finance')}
          >
            <span>Finance Hause</span>
            <ArrowRight size={13} />
          </button>
        </div>

        {/* Hause KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, marginBottom: 12 }}>
          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Total Order</div>
            <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {metrics.hauseCount} <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--mera-text-tertiary)' }}>trx</span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              {metrics.hauseTotalItems} item terjual
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Rata-rata / Order</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRpCompact(metrics.hauseAvgPerOrder)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              Cash {fmtRpCompact(metrics.hauseCash)}
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Rata-rata / Hari</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRpCompact(metrics.hauseAvgPerDay)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              {metrics.hauseActiveDays} hari aktif
            </div>
          </div>

          <div className="owner-unit-box" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>Net Hause</div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginTop: 2,
                fontVariantNumeric: 'tabular-nums',
                color: metrics.hauseRev - metrics.hauseExp >= 0 ? 'var(--mera-success)' : 'var(--mera-error)',
              }}
            >
              {fmtRpCompact(metrics.hauseRev - metrics.hauseExp)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
              QRIS {fmtRpCompact(metrics.hauseNonCash)}
            </div>
          </div>
        </div>

        {/* Hause Top Selling Menu (Today) */}
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mera-text-secondary)', marginBottom: 8 }}>
            Menu Terlaris Hari Ini ({fmtWibShortDate(todayStr)})
          </div>
          {metrics.hauseTopMenus.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--mera-text-tertiary)', padding: '12px 0', textAlign: 'center' }}>
              Belum ada penjualan menu Méra Hause hari ini.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(() => {
                const maxQty = Math.max(1, metrics.hauseTopMenus[0]?.qty || 1)
                return metrics.hauseTopMenus.map((item, idx) => {
                  const pct = Math.round((item.qty / maxQty) * 100)
                  return (
                    <div key={item.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                        <span style={{ fontWeight: 600, color: 'var(--mera-text-primary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              width: 18,
                              height: 18,
                              borderRadius: 6,
                              background: idx === 0 ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                              color: idx === 0 ? '#FFF' : 'var(--mera-text-secondary)',
                              display: 'inline-grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span>{item.name}</span>
                          <span style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', fontWeight: 600 }}>
                            ×{item.qty}
                          </span>
                        </span>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtRp(item.revenue)}</strong>
                      </div>
                      <div className="owner-target-track" style={{ height: 5 }}>
                        <div
                          className="owner-target-fill-hause"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Konfirmasi Owner (ACC Void & Approval) + Dokumentasi Absen & Piket */}
      <div className="owner-grid-2">
        {/* ACC Transaksi Void & Konfirmasi Owner */}
        <div className="owner-card">
          <div className="owner-section-head">
            <div className="owner-section-title">
              <ShieldAlert size={15} style={{ color: totalPendingApprovals > 0 ? 'var(--mera-warning)' : 'var(--mera-success)' }} />
              Konfirmasi Owner
            </div>
            {totalPendingApprovals > 0 ? (
              <span className="owner-pill danger">{totalPendingApprovals} menunggu</span>
            ) : (
              <span className="owner-pill success">Semua ACC</span>
            )}
          </div>

          {toast && (
            <div
              style={{
                marginBottom: 12,
                padding: '9px 12px',
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 600,
                background: toast.type === 'ok' ? 'var(--mera-success-bg)' : 'var(--mera-error-bg)',
                color: toast.type === 'ok' ? 'var(--mera-success)' : 'var(--mera-error)',
              }}
            >
              {toast.text}
            </div>
          )}

          {totalPendingApprovals === 0 ? (
            <div
              style={{
                padding: '26px 12px',
                textAlign: 'center',
                color: 'var(--mera-text-secondary)',
                fontSize: 13,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={26} style={{ color: 'var(--mera-success)', opacity: 0.85 }} />
              <span>Tidak ada pengajuan void atau item yang menunggu konfirmasi Owner.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* 1. Pengajuan Void Transaksi Méra Hause */}
              {pendingVoidOrders.map((ord) => {
                const req = parseVoidRequest(ord.notes)
                const isBusy = busyKey === `void-acc-${ord.id}` || busyKey === `void-rej-${ord.id}`
                return (
                  <div key={ord.id} className="owner-approval-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span className="owner-pill danger">Void Hause</span>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>#{ord.order_number}</span>
                      </div>
                      <span style={{ fontWeight: 700, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                        {fmtRp(Number(ord.total_amount || 0))}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)', lineHeight: 1.45 }}>
                      <div>
                        Alasan: <strong style={{ color: 'var(--mera-text-primary)' }}>{req?.reason || '-'}</strong>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
                        Diajukan {req?.by || 'Crew'} · {req?.at || '-'} · {ord.payment_method || 'CASH'}
                        {ord.customer_name ? ` · ${ord.customer_name}` : ''}
                      </div>
                    </div>

                    <div className="owner-approval-actions">
                      <button
                        type="button"
                        className="owner-btn-approve"
                        disabled={isBusy}
                        onClick={() => void handleApproveVoid(ord)}
                      >
                        <Check size={13} />
                        <span>{busyKey === `void-acc-${ord.id}` ? 'Memproses...' : 'ACC Void'}</span>
                      </button>
                      <button
                        type="button"
                        className="owner-btn-reject"
                        disabled={isBusy}
                        onClick={() => void handleRejectVoid(ord)}
                      >
                        <X size={13} />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                )
              })}

              {/* 2. Klaim Stamp Struk Member (MPC) */}
              {pendingStampClaims.map((claim) => {
                const m = claim.mera_members
                const isBusy = busyKey === `stamp-acc-${claim.id}` || busyKey === `stamp-rej-${claim.id}`
                const stamps = claim.calculated_stamps === 2 ? 2 : 1
                return (
                  <div key={claim.id} className="owner-approval-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span className="owner-pill hause">Stamp MPC</span>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{m?.full_name || 'Member'}</span>
                      </div>
                      <span className="owner-pill studio">+{stamps} Stamp</span>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                      Struk {claim.receipt_number || '-'} · {fmtRp(Number(claim.detected_total || 0))} · {claim.receipt_date}
                    </div>

                    <div className="owner-approval-actions">
                      <button
                        type="button"
                        className="owner-btn-approve"
                        disabled={isBusy}
                        onClick={() => void handleApproveStampClaim(claim)}
                      >
                        <Check size={13} />
                        <span>{busyKey === `stamp-acc-${claim.id}` ? 'Memproses...' : 'ACC Stamp'}</span>
                      </button>
                      <button
                        type="button"
                        className="owner-btn-reject"
                        disabled={isBusy}
                        onClick={() => void handleRejectStampClaim(claim)}
                      >
                        <X size={13} />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                )
              })}

              {/* 3. Member Baru Menunggu Aktivasi */}
              {pendingMembers.map((member) => (
                <div key={member.id} className="owner-approval-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span className="owner-pill studio">Aktivasi MPC</span>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{member.full_name}</span>
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>
                      {member.member_code}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                    Menunggu konfirmasi pembayaran &amp; aktivasi kartu member
                    {member.instagram_handle ? ` · @${member.instagram_handle.replace(/^@/, '')}` : ''}
                  </div>

                  <div className="owner-approval-actions">
                    <button
                      type="button"
                      className="owner-icon-btn"
                      onClick={() => onNavigate('members')}
                    >
                      <span>Konfirmasi di Members</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dokumentasi Absen & Piket (Menggantikan Kru Bertugas Hari Ini) */}
        <div className="owner-card">
          {(() => {
            const sourceAtts = docDate === todayStr && docAtts.length === 0 ? todayAttendances : docAtts
            const absenPhotos = sourceAtts
              .filter((a) => !(a.shift_type || '').trim().toLowerCase().startsWith('fee '))
              .flatMap((a) => {
                const crew = crewMap.get(a.crew_id)
                const crewName = crew?.nama || 'Kru'
                const cafe = isCafeCrew(crew)
                const items: Array<{
                  key: string
                  url: string
                  crewName: string
                  isCafe: boolean
                  kind: 'Masuk' | 'Pulang'
                  time: string
                  shift: string
                }> = []
                if (a.photo_in_url) {
                  items.push({
                    key: `${a.id}-in`,
                    url: a.photo_in_url,
                    crewName,
                    isCafe: cafe,
                    kind: 'Masuk',
                    time: new Date(a.clock_in).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Jakarta',
                    }),
                    shift: a.shift_type,
                  })
                }
                if (a.photo_out_url && a.clock_out) {
                  items.push({
                    key: `${a.id}-out`,
                    url: a.photo_out_url,
                    crewName,
                    isCafe: cafe,
                    kind: 'Pulang',
                    time: new Date(a.clock_out).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Jakarta',
                    }),
                    shift: a.shift_type,
                  })
                }
                return items
              })

            const piketDoneCount = PIKET_CHECKLIST_ITEMS.filter((i) => docPiket[i.id]?.checked).length
            const piketPhotoTotal = PIKET_CHECKLIST_ITEMS.reduce(
              (sum, i) => sum + getItemPhotos(docPiket[i.id]).length,
              0
            )

            return (
              <>
                <div className="owner-section-head">
                  <div className="owner-section-title">
                    <ImageIcon size={15} /> Dokumentasi Absen &amp; Piket
                  </div>
                  <button
                    type="button"
                    className="owner-icon-btn"
                    onClick={() => onNavigate('attendance', 'live_board')}
                  >
                    <span>Absensi</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {/* Date Picker + Tab Switcher */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
                  <div className="owner-segmented" style={{ padding: 3 }}>
                    <button
                      type="button"
                      className={`owner-seg-btn ${docTab === 'absen' ? 'active' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => setDocTab('absen')}
                    >
                      <Camera size={12} /> Absen ({absenPhotos.length})
                    </button>
                    <button
                      type="button"
                      className={`owner-seg-btn ${docTab === 'piket' ? 'active' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => setDocTab('piket')}
                    >
                      <ClipboardCheck size={12} /> Piket ({piketPhotoTotal})
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="owner-icon-btn"
                      style={{ padding: 5 }}
                      onClick={() => setDocDate((d) => addDaysISO(d, -1))}
                      title="Hari sebelumnya"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <input
                      type="date"
                      className="owner-input"
                      style={{ width: 'auto', padding: '4px 7px', fontSize: 11.5 }}
                      value={docDate}
                      onChange={(e) => {
                        if (e.target.value) setDocDate(e.target.value)
                      }}
                    />
                    <button
                      type="button"
                      className="owner-icon-btn"
                      style={{ padding: 5 }}
                      onClick={() => setDocDate((d) => addDaysISO(d, 1))}
                      title="Hari berikutnya"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>

                {/* Tab Content: Foto Absen */}
                {docTab === 'absen' && (
                  docLoading ? (
                    <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 12.5 }}>
                      Memuat foto absensi…
                    </div>
                  ) : absenPhotos.length === 0 ? (
                    <div style={{ padding: '22px 12px', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 12.5, background: 'var(--mera-surface-raised)', borderRadius: 12, border: '1px dashed var(--mera-border)' }}>
                      Belum ada foto absensi pada {fmtWibShortDate(docDate)}.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))', gap: 8 }}>
                      {absenPhotos.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setDocLightbox({
                              url: item.url,
                              title: `Foto ${item.kind} — ${item.crewName}`,
                              subtitle: `${fmtWibShortDate(docDate)} · ${item.time} WIB · ${item.shift}`,
                            })
                          }
                          style={{
                            padding: 0,
                            textAlign: 'left',
                            background: 'var(--mera-surface-raised)',
                            border: '1px solid var(--mera-border)',
                            borderRadius: 11,
                            overflow: 'hidden',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ position: 'relative', aspectRatio: '4/3', background: '#000' }}>
                            <img
                              src={item.url}
                              alt={`${item.crewName} ${item.kind}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                              loading="lazy"
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: 5,
                                left: 5,
                                fontSize: 9.5,
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: 999,
                                background: item.kind === 'Masuk' ? 'rgba(16,185,129,0.9)' : 'rgba(59,130,246,0.9)',
                                color: '#FFF',
                              }}
                            >
                              {item.kind} · {item.time}
                            </span>
                            <span
                              style={{
                                position: 'absolute',
                                right: 5,
                                bottom: 5,
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                background: 'rgba(0,0,0,0.6)',
                                color: '#FFF',
                                display: 'grid',
                                placeItems: 'center',
                              }}
                            >
                              <ZoomIn size={11} />
                            </span>
                          </div>
                          <div style={{ padding: '6px 8px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {item.crewName}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--mera-text-secondary)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {item.isCafe ? 'Hause' : 'Studio'} · {item.shift}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )
                )}

                {/* Tab Content: Foto Piket */}
                {docTab === 'piket' && (
                  docLoading ? (
                    <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 12.5 }}>
                      Memuat foto piket…
                    </div>
                  ) : piketPhotoTotal === 0 ? (
                    <div style={{ padding: '22px 12px', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 12.5, background: 'var(--mera-surface-raised)', borderRadius: 12, border: '1px dashed var(--mera-border)' }}>
                      Belum ada foto piket pada {fmtWibShortDate(docDate)} ({piketDoneCount}/{PIKET_CHECKLIST_ITEMS.length} area selesai).
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
                      {PIKET_CHECKLIST_ITEMS.map((item, idx) => {
                        const st = docPiket[item.id]
                        const photos = getItemPhotos(st)
                        const isDone = Boolean(st?.checked)
                        if (photos.length === 0 && !isDone) return null
                        return (
                          <div
                            key={item.id}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 10,
                              background: 'var(--mera-surface-raised)',
                              border: `1px solid ${isDone ? 'rgba(16,185,129,0.32)' : 'var(--mera-border)'}`,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 12, fontWeight: 700 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                {isDone ? <CheckCircle2 size={13} color="#10B981" /> : <Circle size={13} color="var(--mera-text-tertiary)" />}
                                {idx + 1}. {item.label}
                              </span>
                              <span style={{ fontSize: 10.5, color: '#10B981' }}>{photos.length} foto</span>
                            </div>
                            {photos.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {photos.map((url, pIdx) => (
                                  <button
                                    key={`${item.id}-${pIdx}`}
                                    type="button"
                                    onClick={() =>
                                      setDocLightbox({
                                        url,
                                        title: `Foto Piket — ${item.label}`,
                                        subtitle: `${fmtWibShortDate(docDate)} · Foto ${pIdx + 1}/${photos.length}`,
                                      })
                                    }
                                    style={{
                                      width: 64,
                                      height: 64,
                                      padding: 0,
                                      borderRadius: 8,
                                      overflow: 'hidden',
                                      border: '1px solid var(--mera-border-strong)',
                                      background: '#000',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <img
                                      src={url}
                                      alt={`${item.label} ${pIdx + 1}`}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                      loading="lazy"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                )}
              </>
            )
          })()}

          {/* Quick Shortcuts */}
          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid var(--mera-border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 8,
            }}
          >
            <button
              type="button"
              className="owner-icon-btn"
              onClick={() => onNavigate('finance', 'studio')}
              style={{ justifyContent: 'center' }}
            >
              <CreditCard size={13} /> Studio
            </button>
            <button
              type="button"
              className="owner-icon-btn"
              onClick={() => onNavigate('finance', 'hause_finance')}
              style={{ justifyContent: 'center' }}
            >
              <Coffee size={13} /> Hause
            </button>
            <button
              type="button"
              className="owner-icon-btn"
              onClick={() => onNavigate('members')}
              style={{ justifyContent: 'center' }}
            >
              <Award size={13} /> Member
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox Preview Foto Absen / Piket */}
      {docLightbox && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2500,
            background: 'rgba(0,0,0,0.88)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setDocLightbox(null)}
        >
          <div
            style={{
              maxWidth: 540,
              width: '100%',
              background: '#18181A',
              borderRadius: 14,
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.16)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: '#FFF' }}>{docLightbox.title}</div>
                {docLightbox.subtitle && (
                  <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)', marginTop: 2 }}>{docLightbox.subtitle}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDocLightbox(null)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#FFF',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ background: '#000', display: 'flex', justifyContent: 'center' }}>
              <img
                src={docLightbox.url}
                alt={docLightbox.title}
                style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain', display: 'block' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
