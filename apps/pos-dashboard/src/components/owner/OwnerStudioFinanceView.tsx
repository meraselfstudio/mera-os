import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Search,
  Send,
  TrendingUp,
  Users,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Expense, Transaction } from '@mera/supabase'
import {
  fmtRp,
  fmtWibShortDate,
  fmtWibTime,
  getOwnerDateRange,
  getStudioCycleRange,
  getWibToday,
  isCafeExpenseRow,
  toWibDateKey,
  type OwnerPeriodKey,
} from './ownerUtils'
import { fetchStudioSheetFinance, type StudioSheetFinanceData } from './studioSheetSync'
import '../cafe/cafePos.css'

const supabase = createPOSClient()

const STUDIO_EXPENSE_CATEGORIES = [
  'Operasional',
  'Perlengkapan',
  'Maintenance',
  'Marketing',
  'Lainnya',
] as const

export const OwnerStudioFinanceView: React.FC = () => {
  const [source, setSource] = useState<'pos' | 'sheet'>('pos')
  const [period, setPeriod] = useState<OwnerPeriodKey>('month')
  const [customStart, setCustomStart] = useState<string>(() => getWibToday())
  const [customEnd, setCustomEnd] = useState<string>(() => getWibToday())
  const [loading, setLoading] = useState(true)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [cycleStudioExpenses, setCycleStudioExpenses] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  // Live Google Sheet state (used for backfill of days not yet in DB + optional Arsip Sheet tab)
  const [sheetData, setSheetData] = useState<StudioSheetFinanceData | null>(null)
  const [sheetLoading, setSheetLoading] = useState(true)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [expandedDate, setExpandedDate] = useState<string | null>(null)
  const [expandedBackfillDate, setExpandedBackfillDate] = useState<string | null>(null)

  const range = useMemo(
    () =>
      period === 'month' || period === 'cycle'
        ? getStudioCycleRange()
        : getOwnerDateRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  )
  const cycleRange = useMemo(() => getStudioCycleRange(), [])

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2500)
  }

  const loadSheet = useCallback(async () => {
    setSheetLoading(true)
    setSheetError(null)
    try {
      const [data, expRes] = await Promise.all([
        fetchStudioSheetFinance(),
        supabase
          .from('expenses')
          .select('*')
          .gte('tanggal', cycleRange.startDate)
          .lte('tanggal', cycleRange.endDate),
      ])
      setSheetData(data)
      const studioExp = ((expRes.data || []) as Expense[])
        .filter((e) => !isCafeExpenseRow(e))
        .reduce((s, e) => s + Number(e.jumlah || 0), 0)
      setCycleStudioExpenses(studioExp)
    } catch (e: any) {
      setSheetError(e?.message || 'Gagal sinkronisasi Google Sheet Studio')
    } finally {
      setSheetLoading(false)
    }
  }, [cycleRange.endDate, cycleRange.startDate])

  useEffect(() => {
    loadSheet()
  }, [loadSheet])

  const loadPosFinance = useCallback(async () => {
    setLoading(true)
    try {
      const [txRes, expRes] = await Promise.all([
        supabase
          .from('transactions')
          .select('*')
          .eq('status', 'PAID')
          .gte('created_at', range.startIso)
          .lte('created_at', range.endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('expenses')
          .select('*')
          .gte('tanggal', range.startDate)
          .lte('tanggal', range.endDate),
      ])

      setTransactions((txRes.data || []) as Transaction[])
      const allExp = (expRes.data || []) as Expense[]
      setExpenses(allExp.filter((e) => !isCafeExpenseRow(e)))
    } catch (err) {
      console.error('OwnerStudioFinance load error:', err)
    } finally {
      setLoading(false)
    }
  }, [range.endDate, range.endIso, range.startDate, range.startIso])

  useEffect(() => {
    loadPosFinance()
  }, [loadPosFinance])

  const summary = useMemo(() => {
    const dbOmset = transactions.reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const dbCash = transactions
      .filter((t) => t.payment_method === 'CASH')
      .reduce((s, t) => s + Number(t.total_amount || 0), 0)
    const dbNonCash = dbOmset - dbCash
    const totalDiscount = transactions.reduce((s, t) => s + Number(t.discount_amount || 0), 0)

    // Backfill sales from spreadsheet for dates within the selected range that are not yet in DB
    const dbDates = new Set(transactions.map((t) => toWibDateKey(t.created_at)).filter(Boolean))
    const missingSheetDays = (sheetData?.dailyRows || []).filter(
      (d) =>
        Boolean(d.isoDate) &&
        d.isoDate >= range.startDate &&
        d.isoDate <= range.endDate &&
        !dbDates.has(d.isoDate) &&
        d.omset > 0
    )
    const sheetBackfillOmset = missingSheetDays.reduce((s, d) => s + Number(d.omset || 0), 0)
    const sheetBackfillCash = missingSheetDays.reduce((s, d) => s + Number(d.cash || 0), 0)
    const sheetBackfillQris = missingSheetDays.reduce((s, d) => s + Number(d.qris || 0), 0)
    const sheetBackfillSessions = missingSheetDays.reduce((s, d) => s + d.sessions.length, 0)

    const omset = dbOmset + sheetBackfillOmset
    const cash = dbCash + sheetBackfillCash
    const nonCash = dbNonCash + sheetBackfillQris
    const totalSessions = transactions.length + sheetBackfillSessions

    const expenseTotal = expenses.reduce((s, e) => s + Number(e.jumlah || 0), 0)
    const expenseCash = expenses
      .filter((e) => (e.metode_bayar || 'CASH').toUpperCase() === 'CASH')
      .reduce((s, e) => s + Number(e.jumlah || 0), 0)
    const sisaUangCash = cash - expenseCash

    const expenseByCategory = STUDIO_EXPENSE_CATEGORIES.map((cat) => {
      const total = expenses
        .filter((e) => (e.kategori || '').toLowerCase() === cat.toLowerCase())
        .reduce((s, e) => s + Number(e.jumlah || 0), 0)
      return { cat, total }
    })

    return {
      dbOmset,
      dbCash,
      dbNonCash,
      missingSheetDays,
      sheetBackfillOmset,
      sheetBackfillCash,
      sheetBackfillQris,
      sheetBackfillSessions,
      totalSessions,
      omset,
      cash,
      nonCash,
      totalDiscount,
      expenseTotal,
      expenseCash,
      sisaUangCash,
      expenseByCategory,
      netProfit: omset - expenseTotal,
    }
  }, [transactions, expenses, sheetData, range.startDate, range.endDate])

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return transactions
    return transactions.filter(
      (t) =>
        (t.session_id || '').toLowerCase().includes(q) ||
        (t.payment_method || '').toLowerCase().includes(q) ||
        (t.discount_reason || '').toLowerCase().includes(q)
    )
  }, [transactions, searchQuery])

  const buildReportText = () => {
    if (source === 'sheet' && sheetData) {
      return [
        `*LAPORAN FINANCE — MÉRA SELFSTUDIO (LIVE SHEET)*`,
        `Periode: ${sheetData.title}`,
        '',
        `Gross Omzet: *${fmtRp(sheetData.grossOmzet)}* (${sheetData.totalSessions} sesi)`,
        `• QRIS: ${fmtRp(sheetData.totalQris)}`,
        `• Cash / OTS: ${fmtRp(sheetData.totalCash)}`,
        `• Booking: ${sheetData.bookingCount} · OTS: ${sheetData.otsCount}`,
        '',
        `Bonus Kru (Sheet): ${fmtRp(sheetData.totalBonus)}`,
        `Expenses Studio (Siklus): ${fmtRp(cycleStudioExpenses)}`,
        `*Estimasi Net: ${fmtRp(sheetData.grossOmzet - cycleStudioExpenses - sheetData.totalBonus)}*`,
      ].join('\n')
    }
    return [
      `*LAPORAN FINANCE — MÉRA SELFSTUDIO*`,
      `Periode: ${range.label} (${range.startDate} s/d ${range.endDate})`,
      '',
      `Omzet Total: *${fmtRp(summary.omset)}* (${summary.totalSessions} sesi)`,
      ...(summary.sheetBackfillOmset > 0
        ? [
            `  ↳ Data Real DB: ${fmtRp(summary.dbOmset)} (${transactions.length} sesi)`,
            `  ↳ Tambahan Sheet (belum di DB): ${fmtRp(summary.sheetBackfillOmset)} (${summary.missingSheetDays.length} hari / ${summary.sheetBackfillSessions} sesi)`,
          ]
        : []),
      `• Cash: ${fmtRp(summary.cash)}`,
      `• QRIS / Transfer: ${fmtRp(summary.nonCash)}`,
      `• Diskon: ${fmtRp(summary.totalDiscount)}`,
      '',
      `Pengeluaran Studio (DB): ${fmtRp(summary.expenseTotal)}`,
      `Sisa Cash: ${fmtRp(summary.sisaUangCash)}`,
      `*Net Profit (Omzet - Expenses): ${fmtRp(summary.netProfit)}*`,
    ].join('\n')
  }

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildReportText())
      showToast('Laporan finance Studio disalin')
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

      {/* Source Switcher: Data Real DB (+ Sheet Backfill) as Primary vs Arsip Sheet */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '10px', border: '1px solid var(--hause-border)' }}>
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
        </div>

        <button
          type="button"
          onClick={() => {
            void loadPosFinance()
            void loadSheet()
          }}
          className="hause-icon-pill"
          title="Refresh data"
        >
          <RefreshCw size={13} />
          {sheetData?.fetchedAt && (
            <span style={{ fontSize: '11px' }}>{sheetData.fetchedAt}</span>
          )}
        </button>
      </div>

      {/* ═══ VIEW A: LIVE GOOGLE SHEET REKAP STUDIO ═══ */}
      {source === 'sheet' && (
        sheetLoading ? (
          <div style={{ textAlign: 'center', padding: '44px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
            Menarik data live dari Google Sheet Studio...
          </div>
        ) : sheetError || !sheetData ? (
          <div className="hause-card" style={{ padding: '20px', textAlign: 'center', color: 'var(--hause-danger)', fontSize: '13px' }}>
            {sheetError || 'Data sheet tidak tersedia'}
          </div>
        ) : (
          <>
            {/* Hero Omzet & Net Card */}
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
                <span style={{ fontSize: '11.5px', opacity: 0.8, fontWeight: 700 }}>{sheetData.title} · Live Sheet</span>
                <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.14)', fontWeight: 700 }}>
                  {sheetData.dailyRows.length} hari · {sheetData.totalSessions} sesi
                </span>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, marginTop: '4px' }} className="hause-num">
                {fmtRp(sheetData.grossOmzet)}
              </div>
              <div style={{ display: 'flex', gap: '14px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.14)', fontSize: '12px', flexWrap: 'wrap' }} className="hause-num">
                <span>Expenses: <strong style={{ color: '#FCA5A5' }}>{fmtRp(cycleStudioExpenses)}</strong></span>
                <span>Bonus Kru: <strong style={{ color: '#FDE68A' }}>{fmtRp(sheetData.totalBonus)}</strong></span>
                <span>Est. Net: <strong style={{ color: '#86EFAC' }}>{fmtRp(sheetData.grossOmzet - cycleStudioExpenses - sheetData.totalBonus)}</strong></span>
              </div>
            </div>

            {/* Cash (OTS) vs QRIS */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="hause-card" style={{ padding: '12px' }}>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Banknote size={13} /> Total Cash (OTS)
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

            {/* Booking vs OTS + Rata-rata Sesi */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="hause-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Tipe Kedatangan</div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Booking</span><strong className="hause-num">{sheetData.bookingCount} sesi</strong>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>OTS / Walk-in</span><strong className="hause-num">{sheetData.otsCount} sesi</strong>
                </div>
              </div>

              <div className="hause-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Rata-rata Performa</div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Per Hari</span>
                  <strong className="hause-num">
                    {fmtRp(sheetData.dailyRows.length > 0 ? sheetData.grossOmzet / sheetData.dailyRows.length : 0)}
                  </strong>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Per Sesi</span>
                  <strong className="hause-num">
                    {fmtRp(sheetData.totalSessions > 0 ? sheetData.grossOmzet / sheetData.totalSessions : 0)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Breakdown per Paket Studio */}
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Camera size={13} /> Ringkasan Paket Studio
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                  {sheetData.totalSessions} sesi
                </span>
              </div>
              {sheetData.packages.map((p) => (
                <div
                  key={p.name}
                  style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px' }}
                >
                  <span style={{ color: 'var(--hause-ink-muted)', fontWeight: 600 }}>
                    {p.name} <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>({p.count}x)</span>
                  </span>
                  <span style={{ fontWeight: 800, color: 'var(--hause-ink)' }} className="hause-num">
                    {fmtRp(p.revenue)}
                  </span>
                </div>
              ))}
            </div>

            {/* Omzet Harian (Tap to Expand Session Details) */}
            <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)', marginBottom: '2px' }}>
                Omzet Harian (Tap untuk detail sesi)
              </div>
              {sheetData.dailyRows.map((d) => {
                const open = expandedDate === d.dateStr
                return (
                  <div key={d.dateStr} style={{ borderTop: '1px solid var(--hause-border)', paddingTop: '7px' }}>
                    <button
                      type="button"
                      onClick={() => setExpandedDate(open ? null : d.dateStr)}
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
                          {d.sessions.length} sesi · Cash {fmtRp(d.cash)} · QRIS {fmtRp(d.qris)}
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
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, flexWrap: 'wrap', gap: '6px' }} className="hause-num">
                          <span style={{ color: 'var(--hause-ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Users size={12} /> Kru: {d.crews.length > 0 ? d.crews.join(', ') : '—'}
                          </span>
                          <span style={{ color: 'var(--hause-emerald)' }}>
                            Bonus: {fmtRp(d.bonus)}
                          </span>
                        </div>
                        {d.sessions.map((s, idx) => (
                          <div
                            key={`${d.dateStr}-${idx}`}
                            style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', paddingTop: '4px', borderTop: '1px solid var(--hause-border)', gap: '8px' }}
                          >
                            <span style={{ color: 'var(--hause-ink)' }}>
                              <strong>{s.name}</strong>{' '}
                              <span style={{ fontSize: '10.5px', color: 'var(--hause-ink-soft)' }}>
                                ({s.packageName} · {s.status}
                                {s.qrisAmount > 0 && s.cashAmount > 0
                                  ? ' · Split'
                                  : s.qrisAmount > 0
                                    ? ' · QRIS'
                                    : ' · Cash'}
                                )
                              </span>
                            </span>
                            <strong style={{ color: 'var(--hause-price)', whiteSpace: 'nowrap' }} className="hause-num">
                              {fmtRp(s.totalAmount)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Copy / Share WA */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button type="button" onClick={handleCopyReport} className="hause-btn-secondary" style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <Copy size={14} /> Salin Laporan
              </button>
              <button type="button" onClick={handleShareWa} className="hause-btn-primary" style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <Send size={14} /> Kirim ke WA
              </button>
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
              Memuat laporan finance Studio...
            </div>
          ) : (
            <>
              {/* Hero Omzet Card */}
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
                  <span style={{ fontSize: '11.5px', opacity: 0.78, fontWeight: 600 }}>
                    Omzet Studio · {range.label}
                  </span>
                  <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.14)', fontWeight: 700 }}>
                    {summary.totalSessions} sesi
                  </span>
                </div>
                <div style={{ fontSize: '28px', fontWeight: 800, marginTop: '4px' }} className="hause-num">
                  {fmtRp(summary.omset)}
                </div>
                {summary.sheetBackfillOmset > 0 && (
                  <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'flex', gap: '10px', flexWrap: 'wrap' }} className="hause-num">
                    <span>DB Real: <strong>{fmtRp(summary.dbOmset)}</strong> ({transactions.length} sesi)</span>
                    <span>+ Sheet (belum di DB): <strong style={{ color: '#FDE68A' }}>{fmtRp(summary.sheetBackfillOmset)}</strong> ({summary.missingSheetDays.length} hari)</span>
                  </div>
                )}
                <div style={{ display: 'flex', gap: '14px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.14)', fontSize: '12px', flexWrap: 'wrap' }} className="hause-num">
                  <span>Expenses (DB): <strong style={{ color: '#FCA5A5' }}>{fmtRp(summary.expenseTotal)}</strong></span>
                  <span>Net: <strong style={{ color: '#86EFAC' }}>{fmtRp(summary.netProfit)}</strong></span>
                </div>
              </div>

              {/* Cash vs QRIS */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div className="hause-card" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Banknote size={13} /> Cash Studio
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '3px' }} className="hause-num">
                    {fmtRp(summary.cash)}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--hause-emerald)', marginTop: '2px' }} className="hause-num">
                    Sisa Cash: {fmtRp(summary.sisaUangCash)}
                  </div>
                </div>
                <div className="hause-card" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <QrCode size={13} /> QRIS / Transfer
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--hause-price)', marginTop: '3px' }} className="hause-num">
                    {fmtRp(summary.nonCash)}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', marginTop: '2px' }} className="hause-num">
                    Diskon: {fmtRp(summary.totalDiscount)}
                  </div>
                </div>
              </div>

              {/* Expenses Summary by Studio Category (Read-only recap) */}
              <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Rekap Expenses Studio</span>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-danger)' }} className="hause-num">
                    {fmtRp(summary.expenseTotal)}
                  </span>
                </div>
                {summary.expenseByCategory.map((c) => (
                  <div
                    key={c.cat}
                    style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderTop: '1px solid var(--hause-border)', fontSize: '12.5px' }}
                  >
                    <span style={{ color: 'var(--hause-ink-muted)', fontWeight: 600 }}>{c.cat}</span>
                    <span style={{ fontWeight: 800, color: c.total > 0 ? 'var(--hause-ink)' : 'var(--hause-ink-soft)' }} className="hause-num">
                      {fmtRp(c.total)}
                    </span>
                  </div>
                ))}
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
                  {summary.missingSheetDays.map((d) => {
                    const open = expandedBackfillDate === d.dateStr
                    return (
                      <div key={d.dateStr} style={{ borderTop: '1px solid var(--hause-border)', paddingTop: '7px' }}>
                        <button
                          type="button"
                          onClick={() => setExpandedBackfillDate(open ? null : d.dateStr)}
                          style={{
                            width: '100%', border: 'none', background: 'transparent', padding: '2px 0',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', textAlign: 'left',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                              {d.dayName}, {d.dateLabel}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }} className="hause-num">
                              {d.sessions.length} sesi · Cash {fmtRp(d.cash)} · QRIS {fmtRp(d.qris)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                              {fmtRp(d.omset)}
                            </span>
                            {open ? <ChevronUp size={14} color="var(--hause-ink-soft)" /> : <ChevronDown size={14} color="var(--hause-ink-soft)" />}
                          </div>
                        </button>
                        {open && (
                          <div style={{ marginTop: '7px', padding: '9px', borderRadius: '9px', background: 'var(--hause-surface-soft)', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {d.sessions.map((s, idx) => (
                              <div key={`${d.dateStr}-bf-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', gap: '8px' }}>
                                <span style={{ color: 'var(--hause-ink)' }}>
                                  <strong>{s.name}</strong>{' '}
                                  <span style={{ fontSize: '10.5px', color: 'var(--hause-ink-soft)' }}>({s.packageName})</span>
                                </span>
                                <strong style={{ color: 'var(--hause-price)', whiteSpace: 'nowrap' }} className="hause-num">
                                  {fmtRp(s.totalAmount)}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Studio Transactions List */}
              <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                    Transaksi POS ({filteredTx.length})
                  </span>
                  <div style={{ position: 'relative', width: '200px', maxWidth: '100%' }}>
                    <Search
                      size={13}
                      style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--hause-ink-soft)' }}
                    />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari session ID..."
                      className="hause-input"
                      style={{ padding: '6px 9px 6px 28px', fontSize: '12px' }}
                    />
                  </div>
                </div>

                {filteredTx.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: 'var(--hause-ink-soft)', fontSize: '12.5px' }}>
                    Belum ada transaksi Studio di periode ini.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {filteredTx.map((t) => (
                      <div key={t.id} className="hause-menu-row" style={{ cursor: 'default' }}>
                        <div className="hause-menu-row-left">
                          <div className="hause-menu-name">{t.session_id}</div>
                          <div className="hause-menu-row-meta">
                            <span className="hause-menu-sku">{t.payment_method || '—'}</span>
                            <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>
                              {fmtWibShortDate(toWibDateKey(t.created_at))} · {fmtWibTime(t.created_at)}
                            </span>
                            {t.discount_amount > 0 && (
                              <span style={{ fontSize: '11px', color: 'var(--hause-danger)' }}>
                                Disc -{fmtRp(t.discount_amount)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-price)', flexShrink: 0 }} className="hause-num">
                          {fmtRp(t.total_amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Copy / Share WA */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button type="button" onClick={handleCopyReport} className="hause-btn-secondary" style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <Copy size={14} /> Salin Laporan
                </button>
                <button type="button" onClick={handleShareWa} className="hause-btn-primary" style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <Send size={14} /> Kirim ke WA
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
