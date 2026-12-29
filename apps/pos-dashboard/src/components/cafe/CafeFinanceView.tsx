import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Send,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { CafeOrder, CafeProduct } from './types'
import { isCafeCrew } from '../AttendanceBoard'
import { HAUSE_EXPENSE_CATEGORIES } from './receiptOcr'
import {
  fetchHauseSheetDay,
  fetchHauseSheetFinance,
  type SheetDayDetail,
  type SheetFinanceData,
} from './hauseSheetSync'
import './cafePos.css'

const supabase = createPOSClient()

type PeriodKey = 'today' | 'yesterday' | 'month' | 'custom'

interface ExpenseRow {
  id: string
  tanggal: string
  kategori: string
  keterangan: string
  jumlah: number
  metode_bayar?: string
}

interface AttendanceRow {
  id: string
  crew_id: string
  clock_in: string
  base_rate: number
  penalty_amount: number
  bonus_amount: number
  status: string
}

interface CrewRow {
  id: string
  nama: string
  role: string
  status_gaji?: string
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

function getWibToday(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function getDateRange(
  period: PeriodKey,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string } {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  const y = nowWib.getUTCFullYear()
  const m = nowWib.getUTCMonth() // 0-indexed
  const d = nowWib.getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${y}-${pad(m + 1)}-${pad(d)}`

  if (period === 'today') {
    return { startDate: today, endDate: today, label: `Hari ini (${today})` }
  }
  if (period === 'yesterday') {
    const yest = new Date(nowWib.getTime() - 86400_000)
    const ys = `${yest.getUTCFullYear()}-${pad(yest.getUTCMonth() + 1)}-${pad(yest.getUTCDate())}`
    return { startDate: ys, endDate: ys, label: `Kemarin (${ys})` }
  }
  if (period === 'month') {
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    const s = `${y}-${pad(m + 1)}-01`
    const e = `${y}-${pad(m + 1)}-${pad(lastDay)}`
    return { startDate: s, endDate: e, label: `Bulan ini (1–${lastDay})` }
  }
  // custom range
  let s = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : today
  let e = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : s
  if (s > e) {
    const tmp = s
    s = e
    e = tmp
  }
  return { startDate: s, endDate: e, label: s === e ? s : `${s} s/d ${e}` }
}

export const CafeFinanceView: React.FC<{ isOwnerMode?: boolean }> = ({ isOwnerMode = false }) => {
  const [source, setSource] = useState<'sheet' | 'pos'>(isOwnerMode ? 'pos' : 'sheet')
  const [period, setPeriod] = useState<PeriodKey>(isOwnerMode ? 'month' : 'today')
  const [customStart, setCustomStart] = useState<string>(() => getWibToday())
  const [customEnd, setCustomEnd] = useState<string>(() => getWibToday())
  const [loading, setLoading] = useState(true)
  const [orders, setOrders] = useState<CafeOrder[]>([])
  const [products, setProducts] = useState<CafeProduct[]>([])
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [attendance, setAttendance] = useState<AttendanceRow[]>([])
  const [crewList, setCrewList] = useState<CrewRow[]>([])
  const [toast, setToast] = useState<string | null>(null)

  // Live Google Sheet state
  const [sheetData, setSheetData] = useState<SheetFinanceData | null>(null)
  const [sheetLoading, setSheetLoading] = useState(true)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [expandedDay, setExpandedDay] = useState<number | null>(null)
  const [dayDetails, setDayDetails] = useState<Record<number, SheetDayDetail>>({})
  const [loadingDay, setLoadingDay] = useState<number | null>(null)

  const range = useMemo(
    () => getDateRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  )

  const loadSheet = useCallback(async () => {
    setSheetLoading(true)
    setSheetError(null)
    try {
      const data = await fetchHauseSheetFinance()
      setSheetData(data)
    } catch (e: any) {
      setSheetError(e?.message || 'Gagal sinkronisasi Google Sheet')
    } finally {
      setSheetLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSheet()
  }, [loadSheet])

  const handleToggleDay = async (day: number) => {
    if (expandedDay === day) {
      setExpandedDay(null)
      return
    }
    setExpandedDay(day)
    if (!dayDetails[day]) {
      setLoadingDay(day)
      try {
        const det = await fetchHauseSheetDay(day)
        setDayDetails((prev) => ({ ...prev, [day]: det }))
      } catch {
        showToast(`Gagal memuat detail tgl ${day}`)
      } finally {
        setLoadingDay(null)
      }
    }
  }

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2500)
  }

  const loadFinance = useCallback(async () => {
    setLoading(true)
    try {
      const isoStart = `${range.startDate}T00:00:00+07:00`
      const isoEnd = `${range.endDate}T23:59:59+07:00`

      const [
        { data: ordData },
        { data: prodData },
        { data: expData },
        { data: attData },
        { data: crewData },
      ] = await Promise.all([
        (supabase.from('cafe_orders') as any)
          .select('*, items:cafe_order_items(*)')
          .eq('status', 'PAID')
          .gte('created_at', isoStart)
          .lte('created_at', isoEnd)
          .order('created_at', { ascending: false }),
        (supabase.from('cafe_products') as any).select('id, name, price, cost_price'),
        (supabase.from('expenses') as any)
          .select('*')
          .gte('tanggal', range.startDate)
          .lte('tanggal', range.endDate)
          .or('kategori.ilike.Cafe%,keterangan.ilike.%[Méra Hause]%,keterangan.ilike.%[Nona]%,keterangan.ilike.%[Izza]%,keterangan.ilike.%[Bhagas]%')
          .order('tanggal', { ascending: false }),
        (supabase.from('attendance') as any)
          .select('id, crew_id, clock_in, base_rate, penalty_amount, bonus_amount, status')
          .gte('clock_in', isoStart)
          .lte('clock_in', isoEnd),
        (supabase.from('crew') as any).select('id, nama, role, status_gaji').eq('is_active', true),
      ])

      setOrders((ordData || []) as CafeOrder[])
      setProducts((prodData || []) as CafeProduct[])
      setExpenses((expData || []) as ExpenseRow[])
      setAttendance((attData || []) as AttendanceRow[])
      setCrewList((crewData || []) as CrewRow[])
    } catch (e) {
      console.error('Failed to load finance:', e)
    } finally {
      setLoading(false)
    }
  }, [range.startDate, range.endDate])

  useEffect(() => {
    loadFinance()
  }, [loadFinance])

  const summary = useMemo(() => {
    const costById = new Map(products.map((p) => [p.id, Number(p.cost_price) || 0]))
    const costByName = new Map(products.map((p) => [p.name.trim().toLowerCase(), Number(p.cost_price) || 0]))

    let dbOmset = 0
    let dbCashTotal = 0
    let dbQrisTotal = 0
    let transferTotal = 0
    let totalHpp = 0
    let totalItems = 0
    const dbOrderDates = new Set<string>()
    const itemSales = new Map<string, { name: string; qty: number; revenue: number; profit: number }>()

    for (const o of orders) {
      if (o.created_at) {
        const wibKey = new Date(new Date(o.created_at).getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
        dbOrderDates.add(wibKey)
      }
      const amt = Number(o.total_amount) || 0
      dbOmset += amt
      if (o.payment_method === 'CASH') dbCashTotal += amt
      else if (o.payment_method === 'QRIS') dbQrisTotal += amt
      else if (o.payment_method === 'TRANSFER') transferTotal += amt
      else if (o.payment_method === 'CASH_QRIS') {
        const cPart = Math.min(amt, Number(o.cash_tendered) || 0)
        dbCashTotal += cPart
        dbQrisTotal += Math.max(0, amt - cPart)
      }

      for (const it of o.items || []) {
        const q = Number(it.quantity) || 1
        const sub = Number(it.subtotal) || (Number(it.price) || 0) * q
        const unitCost =
          (it.product_id && costById.get(it.product_id)) ||
          costByName.get((it.product_name || '').trim().toLowerCase()) ||
          0
        const itemCost = unitCost * q
        totalHpp += itemCost
        totalItems += q

        const key = it.product_name || 'Menu'
        const prev = itemSales.get(key) || { name: key, qty: 0, revenue: 0, profit: 0 }
        prev.qty += q
        prev.revenue += sub
        prev.profit += sub - itemCost
        itemSales.set(key, prev)
      }
    }

    // In Owner Mode, backfill sales from spreadsheet for dates in the selected period/cycle not yet in DB
    const missingSheetDays = isOwnerMode
      ? (sheetData?.dailyRows || []).filter(
          (d) =>
            Boolean(d.isoDate) &&
            d.isoDate >= range.startDate &&
            d.isoDate <= range.endDate &&
            !dbOrderDates.has(d.isoDate) &&
            d.omset > 0
        )
      : []
    const sheetBackfillOmset = missingSheetDays.reduce((s, d) => s + Number(d.omset || 0), 0)
    const sheetBackfillCash = missingSheetDays.reduce((s, d) => s + Number(d.cash || 0), 0)
    const sheetBackfillQris = missingSheetDays.reduce((s, d) => s + Number(d.qris || 0), 0)

    const omset = dbOmset + sheetBackfillOmset
    const cashTotal = dbCashTotal + sheetBackfillCash
    const qrisTotal = dbQrisTotal + sheetBackfillQris

    const expenseTotal = expenses.reduce((s, e) => s + (Number(e.jumlah) || 0), 0)
    const expenseCash = expenses
      .filter((e) => (e.metode_bayar || 'CASH').toUpperCase() === 'CASH')
      .reduce((s, e) => s + (Number(e.jumlah) || 0), 0)
    const expenseTf = expenseTotal - expenseCash
    const sisaUangCash = cashTotal - expenseCash

    const expenseByCategory = HAUSE_EXPENSE_CATEGORIES.map((cat) => {
      const total = expenses
        .filter((e) => (e.kategori || '').toLowerCase().includes(cat.toLowerCase()))
        .reduce((s, e) => s + (Number(e.jumlah) || 0), 0)
      return { cat, total }
    })

    const grossProfit = omset - totalHpp
    const netProfit = grossProfit - expenseTotal
    const marginPct = omset > 0 ? Math.round((grossProfit / omset) * 100) : 0

    // Cafe crew payroll estimate in period
    const cafeCrewMap = new Map(crewList.filter((c) => isCafeCrew(c)).map((c) => [c.id, c]))
    const payrollByCrew = new Map<string, { name: string; shifts: number; net: number }>()
    let totalPayroll = 0
    for (const a of attendance) {
      const c = cafeCrewMap.get(a.crew_id)
      if (!c) continue
      const isIntern = c.status_gaji === 'INTERN'
      const net = isIntern
        ? 0
        : Math.max(0, (Number(a.base_rate) || 0) - (Number(a.penalty_amount) || 0) + (Number(a.bonus_amount) || 0))
      totalPayroll += net
      const prev = payrollByCrew.get(c.id) || { name: c.nama, shifts: 0, net: 0 }
      prev.shifts += 1
      prev.net += net
      payrollByCrew.set(c.id, prev)
    }

    const topItems = Array.from(itemSales.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8)

    return {
      dbOmset,
      missingSheetDays,
      sheetBackfillOmset,
      sheetBackfillCash,
      sheetBackfillQris,
      omset,
      cashTotal,
      qrisTotal,
      transferTotal,
      totalHpp,
      grossProfit,
      expenseTotal,
      expenseCash,
      expenseTf,
      sisaUangCash,
      expenseByCategory,
      netProfit,
      marginPct,
      totalOrders: orders.length,
      totalItems,
      topItems,
      totalPayroll,
      payrollRows: Array.from(payrollByCrew.values()),
    }
  }, [orders, products, expenses, attendance, crewList, isOwnerMode, sheetData, range.startDate, range.endDate])

  const buildReportText = () => {
    const lines = [
      `*LAPORAN FINANCE — MÉRA HAUSE*`,
      `Periode: ${range.label} (${range.startDate} s/d ${range.endDate})`,
      '',
      `Omzet Total: *${fmtRp(summary.omset)}* (${summary.totalOrders} trx · ${summary.totalItems} item)`,
      ...(summary.sheetBackfillOmset > 0
        ? [
            `  ↳ Data Real DB: ${fmtRp(summary.dbOmset)}`,
            `  ↳ Tambahan Sheet (belum di DB): ${fmtRp(summary.sheetBackfillOmset)} (${summary.missingSheetDays.length} hari)`,
          ]
        : []),
      `• Cash: ${fmtRp(summary.cashTotal)}`,
      `• QRIS: ${fmtRp(summary.qrisTotal)}`,
      ...(summary.transferTotal > 0 ? [`• Transfer: ${fmtRp(summary.transferTotal)}`] : []),
      '',
      `Est. HPP: ${fmtRp(summary.totalHpp)}`,
      `Gross Profit: ${fmtRp(summary.grossProfit)} (${summary.marginPct}%)`,
      `Pengeluaran Cafe (DB): ${fmtRp(summary.expenseTotal)}`,
      `Est. Gaji Kru: ${fmtRp(summary.totalPayroll)}`,
      `*Net Profit (sebelum gaji): ${fmtRp(summary.netProfit)}*`,
      `*Net Setelah Gaji: ${fmtRp(summary.netProfit - summary.totalPayroll)}*`,
    ]
    return lines.join('\n')
  }

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildReportText())
      showToast('Laporan finance disalin')
    } catch {
      showToast('Gagal menyalin')
    }
  }

  const handleShareWa = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(buildReportText())}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div style={{ padding: '14px 12px 104px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '880px', margin: '0 auto', width: '100%' }}>
      {toast && (
        <div
          style={{
            position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
            background: '#261815', color: '#FAF6F0', border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, zIndex: 9999,
          }}
        >
          {toast}
        </div>
      )}

      {/* Source Switcher: Data Real DB (primary in Owner Mode) vs Live Sheet */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '10px', border: '1px solid var(--hause-border)' }}>
          {isOwnerMode ? (
            <>
              <button
                type="button"
                onClick={() => setSource('pos')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
                  background: source === 'pos' ? 'var(--hause-maroon)' : 'transparent',
                  color: source === 'pos' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <TrendingUp size={14} /> Data Real DB
              </button>
              <button
                type="button"
                onClick={() => setSource('sheet')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
                  background: source === 'sheet' ? 'var(--hause-maroon)' : 'transparent',
                  color: source === 'sheet' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <FileSpreadsheet size={14} /> Arsip Sheet
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSource('sheet')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
                  background: source === 'sheet' ? 'var(--hause-maroon)' : 'transparent',
                  color: source === 'sheet' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <FileSpreadsheet size={14} /> Live Sheet
              </button>
              <button
                type="button"
                onClick={() => setSource('pos')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
                  background: source === 'pos' ? 'var(--hause-maroon)' : 'transparent',
                  color: source === 'pos' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <TrendingUp size={14} /> POS Live
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isOwnerMode) {
              void loadFinance()
              void loadSheet()
            } else if (source === 'sheet') {
              void loadSheet()
            } else {
              void loadFinance()
            }
          }}
          className="hause-icon-pill"
          title="Refresh data"
        >
          <RefreshCw size={13} />
          {(source === 'sheet' || isOwnerMode) && sheetData?.fetchedAt && (
            <span style={{ fontSize: '11px' }}>{sheetData.fetchedAt}</span>
          )}
        </button>
      </div>

      {/* ═══ VIEW A: LIVE GOOGLE SHEET REKAP ═══ */}
      {source === 'sheet' && (
        sheetLoading ? (
          <div style={{ textAlign: 'center', padding: '44px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
            Menarik data live dari Google Sheet...
          </div>
        ) : sheetError || !sheetData ? (
          <div className="hause-card" style={{ padding: '20px', textAlign: 'center', color: 'var(--hause-danger)', fontSize: '13px' }}>
            {sheetError || 'Data sheet tidak tersedia'}
          </div>
        ) : (
          <>
            {/* Hero Omzet & Laba Bersih */}
            <div
              className="hause-card"
              style={{
                padding: '16px',
                background: 'linear-gradient(135deg, #2B1A17 0%, #5B1E25 100%)',
                color: '#FAF6F0',
                border: 'none',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11.5px', opacity: 0.8, fontWeight: 700 }}>{sheetData.monthLabel} · Live Sheet</span>
                <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.14)', fontWeight: 700 }}>
                  {sheetData.dailyRows.filter((d) => d.omset > 0).length} hari aktif
                </span>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, marginTop: '4px' }} className="hause-num">
                {fmtRp(sheetData.omset)}
              </div>
              <div style={{ display: 'flex', gap: '14px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.14)', fontSize: '12px', flexWrap: 'wrap' }} className="hause-num">
                <span>Expenses: <strong style={{ color: '#FCA5A5' }}>{fmtRp(sheetData.pengeluaran.total)}</strong></span>
                <span>Laba Bersih: <strong style={{ color: '#86EFAC' }}>{fmtRp(sheetData.labaBersih)}</strong></span>
              </div>
            </div>

            {/* Cash vs QRIS */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="hause-card" style={{ padding: '12px' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Banknote size={13} /> Total Cash
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '3px' }} className="hause-num">
                  {fmtRp(sheetData.totalCash)}
                </div>
              </div>
              <div className="hause-card" style={{ padding: '12px' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <QrCode size={13} /> Total QRIS
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--hause-price)', marginTop: '3px' }} className="hause-num">
                  {fmtRp(sheetData.totalQris)}
                </div>
              </div>
            </div>

            {/* Saldo Diharapkan vs Saldo Real */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="hause-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Saldo Diharapkan</div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Rekening</span><strong className="hause-num">{fmtRp(sheetData.saldoDiharapkan.rekening)}</strong>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Cash</span><strong className="hause-num">{fmtRp(sheetData.saldoDiharapkan.cash)}</strong>
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-emerald)', borderTop: '1px solid var(--hause-border)', paddingTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total</span><span className="hause-num">{fmtRp(sheetData.saldoDiharapkan.total)}</span>
                </div>
              </div>

              <div className="hause-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>{sheetData.saldoReal.label}</div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Rekening</span><strong className="hause-num">{fmtRp(sheetData.saldoReal.rekening)}</strong>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Cash</span><strong className="hause-num">{fmtRp(sheetData.saldoReal.cash)}</strong>
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-price)', borderTop: '1px solid var(--hause-border)', paddingTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total</span><span className="hause-num">{fmtRp(sheetData.saldoReal.total)}</span>
                </div>
              </div>
            </div>

            {/* Pengeluaran per Kategori */}
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Expenses</span>
                <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-danger)' }} className="hause-num">
                  {fmtRp(sheetData.pengeluaran.total)}
                </span>
              </div>
              {(
                [
                  ['Bahan Baku', sheetData.pengeluaran.bahanBaku],
                  ['Operasional', sheetData.pengeluaran.operasional],
                  ['Equipment', sheetData.pengeluaran.equipment],
                  ['Marketing', sheetData.pengeluaran.marketing],
                  ['Listrik', sheetData.pengeluaran.listrik],
                  ['Gaji', sheetData.pengeluaran.gaji],
                ] as Array<[string, number]>
              ).map(([lbl, val]) => (
                <div
                  key={lbl}
                  style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px' }}
                >
                  <span style={{ color: 'var(--hause-ink-muted)', fontWeight: 600 }}>{lbl}</span>
                  <span style={{ fontWeight: 800, color: val > 0 ? 'var(--hause-ink)' : 'var(--hause-ink-soft)' }} className="hause-num">
                    {fmtRp(val)}
                  </span>
                </div>
              ))}
            </div>

            {/* Omzet & Detail Pengeluaran Harian (Tap to Expand Live Sheet Day) */}
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', marginBottom: '2px' }}>
                Omzet Harian (Tap untuk detail belanja)
              </div>
              {sheetData.dailyRows
                .filter((d) => d.omset > 0 || d.cash > 0 || d.qris > 0)
                .map((d) => {
                  const open = expandedDay === d.day
                  const detail = dayDetails[d.day]
                  return (
                    <div key={d.day} style={{ borderTop: '1px solid var(--hause-border)', paddingTop: '7px' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleDay(d.day)}
                        style={{
                          width: '100%', border: 'none', background: 'transparent', padding: '2px 0',
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', textAlign: 'left',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                            {d.dayName}, {d.dateLabel}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }} className="hause-num">
                            Cash {fmtRp(d.cash)} · QRIS {fmtRp(d.qris)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                            {fmtRp(d.omset)}
                          </span>
                          {open ? <ChevronUp size={15} color="var(--hause-ink-soft)" /> : <ChevronDown size={15} color="var(--hause-ink-soft)" />}
                        </div>
                      </button>

                      {open && (
                        <div style={{ marginTop: '8px', padding: '10px', borderRadius: '10px', background: 'var(--hause-surface-soft)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {loadingDay === d.day ? (
                            <div style={{ fontSize: '12px', color: 'var(--hause-ink-soft)' }}>Memuat detail belanja...</div>
                          ) : detail ? (
                            <>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700 }} className="hause-num">
                                <span style={{ color: 'var(--hause-danger)' }}>Belanja: {fmtRp(detail.pengeluaranTotal)}</span>
                                <span style={{ color: 'var(--hause-emerald)' }}>Sisa Cash: {fmtRp(detail.sisaCash)}</span>
                              </div>
                              {detail.items.length > 0 ? (
                                detail.items.map((it, idx) => (
                                  <div
                                    key={idx}
                                    style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', paddingTop: '4px', borderTop: '1px solid var(--hause-border)' }}
                                  >
                                    <span style={{ color: 'var(--hause-ink)' }}>
                                      {it.name} <span style={{ fontSize: '10.5px', color: 'var(--hause-ink-soft)' }}>({it.category} · {it.payment})</span>
                                    </span>
                                    <strong style={{ color: 'var(--hause-danger)' }} className="hause-num">
                                      {fmtRp(it.amount)}
                                    </strong>
                                  </div>
                                ))
                              ) : (
                                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)' }}>Tidak ada pengeluaran hari ini.</div>
                              )}
                            </>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )
                })}
            </div>
          </>
        )
      )}

      {/* ═══ VIEW B: POS LIVE SUPABASE ═══ */}
      {source === 'pos' && (
        <>
          <div className="hause-cat-strip">
            {(
              [
                { key: 'today', label: 'Hari ini' },
                { key: 'yesterday', label: 'Kemarin' },
                { key: 'month', label: 'Bulan ini' },
                { key: 'custom', label: 'Rentang' },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`hause-cat-pill${period === p.key ? ' is-active' : ''}`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div
              className="hause-card"
              style={{
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                Rentang:
              </span>
              <input
                type="date"
                className="hause-input"
                style={{ width: 'auto', padding: '6px 9px', fontSize: '12px' }}
                value={customStart}
                onChange={(e) => {
                  if (e.target.value) setCustomStart(e.target.value)
                }}
              />
              <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)' }}>s/d</span>
              <input
                type="date"
                className="hause-input"
                style={{ width: 'auto', padding: '6px 9px', fontSize: '12px' }}
                value={customEnd}
                onChange={(e) => {
                  if (e.target.value) setCustomEnd(e.target.value)
                }}
              />
            </div>
          )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '44px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
          Memuat laporan finance...
        </div>
      ) : (
        <>
          {/* Main Net Profit Hero Card */}
          <div
            className="hause-card"
            style={{
              padding: '16px',
              background: 'linear-gradient(135deg, #2B1A17 0%, #5B1E25 100%)',
              color: '#FAF6F0',
              border: 'none',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11.5px', opacity: 0.78, fontWeight: 600 }}>Omzet · {range.label}</span>
              <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.14)', fontWeight: 700 }}>
                {summary.totalOrders} trx · {summary.totalItems} item
              </span>
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, marginTop: '4px' }} className="hause-num">
              {fmtRp(summary.omset)}
            </div>
            {summary.sheetBackfillOmset > 0 && (
              <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'flex', gap: '10px', flexWrap: 'wrap' }} className="hause-num">
                <span>DB Real: <strong>{fmtRp(summary.dbOmset)}</strong> ({summary.totalOrders} trx)</span>
                <span>+ Sheet (belum di DB): <strong style={{ color: '#FDE68A' }}>{fmtRp(summary.sheetBackfillOmset)}</strong> ({summary.missingSheetDays.length} hari)</span>
              </div>
            )}
            <div style={{ display: 'flex', gap: '14px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.14)', fontSize: '12px', flexWrap: 'wrap' }} className="hause-num">
              <span>Gross: <strong>{fmtRp(summary.grossProfit)}</strong> ({summary.marginPct}%)</span>
              <span>Net: <strong style={{ color: '#86EFAC' }}>{fmtRp(summary.netProfit)}</strong></span>
            </div>
          </div>

          {/* 3 Compact Financial Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
            <div className="hause-card" style={{ padding: '11px 12px' }}>
              <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600 }}>Est. HPP</div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--hause-gold)', marginTop: '3px' }} className="hause-num">
                {fmtRp(summary.totalHpp)}
              </div>
            </div>
            <div className="hause-card" style={{ padding: '11px 12px' }}>
              <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600 }}>Expenses</div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--hause-danger)', marginTop: '3px' }} className="hause-num">
                {fmtRp(summary.expenseTotal)}
              </div>
            </div>
            <div className="hause-card" style={{ padding: '11px 12px' }}>
              <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600 }}>Gaji Kru</div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '3px' }} className="hause-num">
                {fmtRp(summary.totalPayroll)}
              </div>
            </div>
          </div>

          {/* Payment Method Breakdown */}
          <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Metode Pembayaran</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
              <div style={{ padding: '9px 10px', borderRadius: '10px', background: 'var(--hause-surface-soft)' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Banknote size={12} /> Cash
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '3px' }} className="hause-num">
                  {fmtRp(summary.cashTotal)}
                </div>
              </div>
              <div style={{ padding: '9px 10px', borderRadius: '10px', background: 'var(--hause-surface-soft)' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <QrCode size={12} /> QRIS
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-price)', marginTop: '3px' }} className="hause-num">
                  {fmtRp(summary.qrisTotal)}
                </div>
              </div>
              <div style={{ padding: '9px 10px', borderRadius: '10px', background: 'var(--hause-surface-soft)' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CreditCard size={12} /> Transfer
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '3px' }} className="hause-num">
                  {fmtRp(summary.transferTotal)}
                </div>
              </div>
            </div>
          </div>

          {/* Sisa Uang Cash & Breakdown Kategori Pengeluaran (Sesuai Rekap Sheet) */}
          <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Rekap Cash &amp; Kategori Biaya</span>
              <span style={{ fontSize: '12px', fontWeight: 800, color: summary.sisaUangCash >= 0 ? 'var(--hause-emerald)' : 'var(--hause-danger)' }} className="hause-num">
                Sisa Cash: {fmtRp(summary.sisaUangCash)}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '12px' }}>
              <div style={{ padding: '7px 10px', borderRadius: '9px', background: 'var(--hause-surface-soft)', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--hause-ink-muted)' }}>Belanja Cash</span>
                <strong className="hause-num" style={{ color: 'var(--hause-danger)' }}>{fmtRp(summary.expenseCash)}</strong>
              </div>
              <div style={{ padding: '7px 10px', borderRadius: '9px', background: 'var(--hause-surface-soft)', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--hause-ink-muted)' }}>Belanja TF</span>
                <strong className="hause-num" style={{ color: 'var(--hause-ink)' }}>{fmtRp(summary.expenseTf)}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
              {summary.expenseByCategory.map((row) => (
                <div
                  key={row.cat}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '5px 0', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px',
                  }}
                >
                  <span style={{ color: 'var(--hause-ink-muted)', fontWeight: 600 }}>{row.cat}</span>
                  <span style={{ fontWeight: 800, color: row.total > 0 ? 'var(--hause-ink)' : 'var(--hause-ink-soft)' }} className="hause-num">
                    {fmtRp(row.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Penjualan Tambahan dari Spreadsheet (Hari yang belum masuk DB di periode ini) */}
          {summary.missingSheetDays.length > 0 && (
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <FileSpreadsheet size={13} color="var(--hause-price)" /> Penjualan Tambahan dari Sheet (Belum di DB)
                </span>
                <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                  +{fmtRp(summary.sheetBackfillOmset)} ({summary.missingSheetDays.length} hari)
                </span>
              </div>
              {summary.missingSheetDays.map((d) => (
                <div
                  key={`${d.isoDate}-${d.day}`}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
                    paddingTop: '6px', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>{d.dayName}, {d.dateLabel}</div>
                    <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }} className="hause-num">
                      Cash {fmtRp(d.cash)} · QRIS {fmtRp(d.qris)}
                    </div>
                  </div>
                  <strong style={{ color: 'var(--hause-price)', whiteSpace: 'nowrap' }} className="hause-num">
                    {fmtRp(d.omset)}
                  </strong>
                </div>
              ))}
            </div>
          )}

          {/* Top Selling Menu */}
          {summary.topItems.length > 0 && (
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={14} color="var(--hause-price)" /> Menu Terlaris
              </div>
              {summary.topItems.map((it) => (
                <div
                  key={it.name}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '7px 0', borderTop: '1px solid var(--hause-border)', fontSize: '13px',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>
                    {it.name} <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', fontWeight: 600 }}>×{it.qty}</span>
                  </div>
                  <div style={{ fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                    {fmtRp(it.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Crew Payroll Summary */}
          {summary.payrollRows.length > 0 && (
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Users size={14} color="var(--hause-gold)" /> Gaji Kru Méra Hause
              </div>
              {summary.payrollRows.map((p) => (
                <div
                  key={p.name}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '7px 0', borderTop: '1px solid var(--hause-border)', fontSize: '13px',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>
                    {p.name} <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', fontWeight: 600 }}>({p.shifts} shift)</span>
                  </div>
                  <div style={{ fontWeight: 800, color: 'var(--hause-ink)' }} className="hause-num">
                    {fmtRp(p.net)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent Expenses */}
          {expenses.length > 0 && (
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Wallet size={14} color="var(--hause-danger)" /> Expenses ({expenses.length})
              </div>
              {expenses.slice(0, 10).map((e) => (
                <div
                  key={e.id}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px',
                    padding: '7px 0', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>{e.keterangan || e.kategori}</div>
                    <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>{e.tanggal}</div>
                  </div>
                  <div style={{ fontWeight: 800, color: 'var(--hause-danger)', flexShrink: 0 }} className="hause-num">
                    -{fmtRp(e.jumlah)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Share Report Buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '8px' }}>
            <button
              type="button"
              onClick={handleCopyReport}
              className="hause-btn-secondary"
              style={{ padding: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <Copy size={15} /> Salin
            </button>
            <button
              type="button"
              onClick={handleShareWa}
              style={{
                padding: '12px', borderRadius: '12px', border: 'none', cursor: 'pointer',
                background: '#1D7A4E', color: '#fff', fontSize: '13.5px', fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}
            >
              <Send size={15} /> Kirim ke WA
            </button>
          </div>
        </>
      )}
        </>
      )}
    </div>
  )
}
