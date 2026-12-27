import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Award,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  CreditCard,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import {
  createPOSClient,
  MPC_HAUSE_STAMP_TARGET,
  type Attendance,
  type Crew,
  type Expense,
  type MpcMember,
  type MpcStampClaimWithMember,
  type Transaction,
} from '@mera/supabase'
import type { CafeOrder } from '../cafe/types'
import { CafeExpensesView } from '../cafe/CafeExpensesView'
import { restoreStockForVoidedOrder } from '../cafe/cafeStockSync'
import { isCafeCrew } from '../AttendanceBoard'
import { OwnerStudioExpensesView } from './OwnerStudioExpensesView'
import {
  fmtRp,
  fmtRpCompact,
  getOwnerDateRange,
  getWibToday,
  isCafeExpenseRow,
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

export const OwnerOverviewView: React.FC<OwnerOverviewViewProps> = ({ theme, onNavigate }) => {
  const [period, setPeriod] = useState<OwnerPeriodKey>('today')
  const [loading, setLoading] = useState(true)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [cafeOrders, setCafeOrders] = useState<CafeOrder[]>([])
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

  const range = useMemo(() => getOwnerDateRange(period), [period])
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
      const [
        txRes,
        cafeRes,
        expRes,
        attRes,
        todayAttRes,
        crewRes,
        voidOrdersRes,
        stampClaimsRes,
        pendingMembersRes,
      ] = await Promise.all([
        supabase
          .from('transactions')
          .select('*')
          .eq('status', 'PAID')
          .gte('created_at', range.startIso)
          .lte('created_at', range.endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('cafe_orders')
          .select('*')
          .eq('status', 'PAID')
          .gte('created_at', range.startIso)
          .lte('created_at', range.endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('expenses')
          .select('*')
          .gte('tanggal', range.startDate)
          .lte('tanggal', range.endDate)
          .order('tanggal', { ascending: false }),
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', range.startIso)
          .lte('clock_in', range.endIso)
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
      ])

      setTransactions((txRes.data || []) as Transaction[])
      setCafeOrders((cafeRes.data || []) as CafeOrder[])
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
  }, [range.endDate, range.endIso, range.startDate, range.startIso, todayStr])

  useEffect(() => {
    loadData()
  }, [loadData])

  const crewMap = useMemo(() => {
    const map = new Map<string, Crew>()
    crews.forEach((c) => map.set(c.id, c))
    return map
  }, [crews])

  const metrics = useMemo(() => {
    // Studio Revenue
    const studioRev = transactions.reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const studioCash = transactions
      .filter((t) => t.payment_method === 'CASH')
      .reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const studioNonCash = studioRev - studioCash

    // Hause Revenue
    const hauseRev = cafeOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0)
    const hauseCash = cafeOrders
      .filter((o) => o.payment_method === 'CASH')
      .reduce((s, o) => s + Number(o.total_amount || 0), 0)
    const hauseNonCash = hauseRev - hauseCash

    const totalRev = studioRev + hauseRev
    const totalCash = studioCash + hauseCash
    const totalNonCash = studioNonCash + hauseNonCash

    // Expenses Split
    let studioExp = 0
    let hauseExp = 0
    expenses.forEach((e) => {
      const amt = Number(e.jumlah || 0)
      if (isCafeExpenseRow(e)) hauseExp += amt
      else studioExp += amt
    })
    const totalExp = studioExp + hauseExp

    // Payroll estimate in period
    let studioPayroll = 0
    let hausePayroll = 0
    attendances.forEach((a) => {
      const crew = crewMap.get(a.crew_id)
      const isIntern = crew?.status_gaji === 'INTERN'
      const net = isIntern
        ? Number(a.base_rate || 0)
        : Math.max(0, Number(a.base_rate || 0) - Number(a.penalty_amount || 0)) + Number(a.bonus_amount || 0)
      if (isCafeCrew(crew)) hausePayroll += net
      else studioPayroll += net
    })
    const totalPayroll = studioPayroll + hausePayroll
    const netOperating = totalRev - totalExp
    const netAfterPayroll = totalRev - totalExp - totalPayroll

    const studioPct = totalRev > 0 ? Math.round((studioRev / totalRev) * 100) : 50
    const hausePct = totalRev > 0 ? 100 - studioPct : 50

    return {
      studioRev,
      studioCash,
      studioNonCash,
      studioCount: transactions.length,
      hauseRev,
      hauseCash,
      hauseNonCash,
      hauseCount: cafeOrders.length,
      totalRev,
      totalCash,
      totalNonCash,
      totalCount: transactions.length + cafeOrders.length,
      studioExp,
      hauseExp,
      totalExp,
      totalPayroll,
      netOperating,
      netAfterPayroll,
      studioPct,
      hausePct,
    }
  }, [transactions, cafeOrders, expenses, attendances, crewMap])

  const targetInfo = useMemo(
    () => computePeriodTarget(range.startDate, range.endDate),
    [range.startDate, range.endDate]
  )

  const studioTargetPct = targetInfo.perUnit > 0 ? Math.round((metrics.studioRev / targetInfo.perUnit) * 100) : 0
  const hauseTargetPct = targetInfo.perUnit > 0 ? Math.round((metrics.hauseRev / targetInfo.perUnit) * 100) : 0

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
                ['today', 'Hari Ini'],
                ['7d', '7 Hari'],
                ['cycle', 'Siklus 26–25'],
                ['month', 'Bulan Ini'],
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

            {/* Target Bar Studio */}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                  <Target size={11} />
                  {targetInfo.isSingleDay
                    ? `Target ${targetInfo.isWeekendDay ? 'Weekend' : 'Weekday'} (${fmtRpCompact(targetInfo.perUnit)})`
                    : `Target (${fmtRpCompact(targetInfo.perUnit)})`}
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
                {metrics.studioRev >= targetInfo.perUnit
                  ? `Tercapai (+${fmtRpCompact(metrics.studioRev - targetInfo.perUnit)})`
                  : `Kurang ${fmtRpCompact(targetInfo.perUnit - metrics.studioRev)}`}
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

            {/* Target Bar Méra Hause */}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                  <Target size={11} />
                  {targetInfo.isSingleDay
                    ? `Target ${targetInfo.isWeekendDay ? 'Weekend' : 'Weekday'} (${fmtRpCompact(targetInfo.perUnit)})`
                    : `Target (${fmtRpCompact(targetInfo.perUnit)})`}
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
                {metrics.hauseRev >= targetInfo.perUnit
                  ? `Tercapai (+${fmtRpCompact(metrics.hauseRev - targetInfo.perUnit)})`
                  : `Kurang ${fmtRpCompact(targetInfo.perUnit - metrics.hauseRev)}`}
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

      {/* Bottom Grid: Konfirmasi Owner (ACC Void & Approval) + Kru Hari Ini */}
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

        {/* Crew Today */}
        <div className="owner-card">
          <div className="owner-section-head">
            <div className="owner-section-title">
              <Users size={15} /> Kru Bertugas Hari Ini ({todayAttendances.length})
            </div>
            <button
              type="button"
              className="owner-icon-btn"
              onClick={() => onNavigate('attendance', 'payroll')}
            >
              <span>Payroll</span>
              <ArrowRight size={13} />
            </button>
          </div>

          {todayAttendances.length === 0 ? (
            <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 13 }}>
              Belum ada kru yang clock-in hari ini.
            </div>
          ) : (
            <div>
              {todayAttendances.map((a) => {
                const crew = crewMap.get(a.crew_id)
                const cafe = isCafeCrew(crew)
                return (
                  <div key={a.id} className="owner-feed-item">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                        <span>{crew?.nama || 'Kru'}</span>
                        <span className={`owner-pill ${cafe ? 'hause' : 'studio'}`}>
                          {cafe ? 'Hause' : 'Studio'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                        {a.shift_type} · In{' '}
                        {new Date(a.clock_in).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'Asia/Jakarta',
                        })}
                        {a.clock_out
                          ? ` · Out ${new Date(a.clock_out).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                              timeZone: 'Asia/Jakarta',
                            })}`
                          : ''}
                      </div>
                    </div>
                    <span className={`owner-pill ${a.status === 'ACTIVE' ? 'success' : ''}`}>
                      {a.status === 'ACTIVE' ? '● Aktif' : 'Selesai'}
                    </span>
                  </div>
                )
              })}
            </div>
          )}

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
    </div>
  )
}
