import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Banknote,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { CafeOrder, CafeProduct } from './types'
import { DEFAULT_CAFE_PRODUCTS } from './defaultMenu'
import { bluetoothPrinter, type CafeRecapPrintData } from './bluetoothPrinter'
import { CafeClosingReceipt } from './CafeClosingReceipt'
import {
  HAUSE_EXPENSE_CATEGORIES,
  scanReceiptImage,
  type HauseExpenseCategory,
  type OcrParsedItem,
  type OcrReceiptResult,
} from './receiptOcr'
import { syncExpensesToHauseSheet } from './hauseSheetSync'
import './cafePos.css'

const supabase = createPOSClient()

interface ExpenseRow {
  id: string
  tanggal: string
  kategori: string
  keterangan: string
  jumlah: number
  metode_bayar?: 'CASH' | 'QRIS' | string
  created_at?: string
}

interface CafeExpensesViewProps {
  staffName?: string
  role?: 'owner' | 'crew' | null
}

type MergedSubTab = 'recap' | 'expenses'

function getWibDate(date = new Date()): string {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function toWibDateKey(isoStr?: string | null): string {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
  } catch {
    return (isoStr || '').slice(0, 10)
  }
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

const HAUSE_DRAWER_FLOAT = 100_000

const CAFE_EXPENSE_OR_FILTER =
  'kategori.ilike.Cafe%,keterangan.ilike.%[Méra Hause]%,keterangan.ilike.%[Nona]%,keterangan.ilike.%[Rara]%,keterangan.ilike.%[Izza]%,keterangan.ilike.%[Bhagas]%'

export const CafeExpensesView: React.FC<CafeExpensesViewProps> = ({
  staffName = 'Kru Méra Hause',
  role = 'crew',
}) => {
  const [subTab, setSubTab] = useState<MergedSubTab>('expenses')
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Rekap Closing state
  const todayWibDate = useMemo(() => getWibDate(), [])
  const yesterdayWibDate = useMemo(() => getWibDate(new Date(Date.now() - 24 * 60 * 60 * 1000)), [])
  const [selectedRecapDate, setSelectedRecapDate] = useState<string>(() => getWibDate())
  const [recapOrders, setRecapOrders] = useState<CafeOrder[]>([])
  const [recapLoading, setRecapLoading] = useState(false)
  const [products, setProducts] = useState<CafeProduct[]>(DEFAULT_CAFE_PRODUCTS)
  const [closingReceiptModal, setClosingReceiptModal] = useState<CafeRecapPrintData | null>(null)

  // Manual expense form state
  const [tanggal, setTanggal] = useState(() => getWibDate())
  const [kategori, setKategori] = useState<HauseExpenseCategory>('Bahan Baku')
  const [keterangan, setKeterangan] = useState('')
  const [jumlahInput, setJumlahInput] = useState('')
  const [metode, setMetode] = useState<'CASH' | 'QRIS'>('CASH')

  // OCR state
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const [ocrScanning, setOcrScanning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null)
  const [ocrResult, setOcrResult] = useState<OcrReceiptResult | null>(null)
  const [ocrItems, setOcrItems] = useState<OcrParsedItem[]>([])
  const [ocrMode, setOcrMode] = useState<'items' | 'total'>('items')

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2800)
  }

  const loadExpenses = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await (supabase.from('expenses') as any)
        .select('*')
        .or(CAFE_EXPENSE_OR_FILTER)
        .order('tanggal', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      setExpenses((data || []) as ExpenseRow[])
    } catch (e: any) {
      // Fallback to local cache if offline
      try {
        const cached = localStorage.getItem('mera_cafe_expenses_cache')
        if (cached) setExpenses(JSON.parse(cached))
      } catch {
        // ignore
      }
      showToast(`Gagal memuat: ${e?.message || 'error'}`)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadProducts = useCallback(async () => {
    try {
      const { data } = await (supabase.from('cafe_products') as any)
        .select('id, name, price, cost_price, is_available, sort_order')
      if (data && data.length > 0) {
        setProducts(data as CafeProduct[])
      }
    } catch {
      // keep default products
    }
  }, [])

  const loadRecapForDate = useCallback(async (dateStr: string) => {
    setRecapLoading(true)
    try {
      const isoStart = `${dateStr}T00:00:00+07:00`
      const isoEnd = `${dateStr}T23:59:59+07:00`

      const [{ data: ordData, error: ordErr }, { data: dayExpData }] = await Promise.all([
        (supabase.from('cafe_orders') as any)
          .select('*, items:cafe_order_items(*)')
          .eq('status', 'PAID')
          .gte('created_at', isoStart)
          .lte('created_at', isoEnd)
          .order('created_at', { ascending: false }),
        (supabase.from('expenses') as any)
          .select('*')
          .eq('tanggal', dateStr)
          .or(CAFE_EXPENSE_OR_FILTER)
          .order('created_at', { ascending: false }),
      ])

      if (ordErr) throw ordErr
      setRecapOrders((ordData || []) as CafeOrder[])

      // Ensure expenses for selected historical date are present in shared expenses state
      if (dayExpData && dayExpData.length > 0) {
        setExpenses((prev) => {
          const existingIds = new Set(prev.map((x) => x.id))
          const missing = (dayExpData as ExpenseRow[]).filter((x) => !existingIds.has(x.id))
          return missing.length > 0 ? [...prev, ...missing] : prev
        })
      }
    } catch {
      // Offline fallback: use valid UUID orders from local cache
      try {
        const cachedRaw = localStorage.getItem('mera_cafe_orders_cache')
        if (cachedRaw) {
          const cached: CafeOrder[] = JSON.parse(cachedRaw)
          const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
          setRecapOrders(
            cached.filter(
              (o) =>
                uuidRe.test(o.id || '') &&
                o.status === 'PAID' &&
                toWibDateKey(o.created_at) === dateStr
            )
          )
        }
      } catch {
        setRecapOrders([])
      }
    } finally {
      setRecapLoading(false)
    }
  }, [])

  useEffect(() => {
    loadExpenses()
    loadProducts()
  }, [loadExpenses, loadProducts])

  useEffect(() => {
    loadRecapForDate(selectedRecapDate)
  }, [selectedRecapDate, loadRecapForDate])

  // Keep local cache in sync
  useEffect(() => {
    try {
      localStorage.setItem('mera_cafe_expenses_cache', JSON.stringify(expenses))
    } catch {
      // ignore
    }
  }, [expenses])

  const todayTotal = useMemo(
    () =>
      expenses
        .filter((e) => (e.tanggal ? e.tanggal.slice(0, 10) : toWibDateKey(e.created_at)) === todayWibDate)
        .reduce((s, e) => s + (Number(e.jumlah) || 0), 0),
    [expenses, todayWibDate]
  )

  // Selected Date Expenses & Totals (shared live with Rekap Closing)
  const selectedDateExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => (e.tanggal ? e.tanggal.slice(0, 10) : toWibDateKey(e.created_at)) === selectedRecapDate
      ),
    [expenses, selectedRecapDate]
  )

  const totalSelectedExpenses = useMemo(
    () => selectedDateExpenses.reduce((sum, e) => sum + (Number(e.jumlah) || 0), 0),
    [selectedDateExpenses]
  )

  const cashSelectedExpenses = useMemo(
    () =>
      selectedDateExpenses
        .filter((e) => (e.metode_bayar ?? 'CASH').toUpperCase() === 'CASH')
        .reduce((sum, e) => sum + (Number(e.jumlah) || 0), 0),
    [selectedDateExpenses]
  )

  // Comprehensive Closing Recap for Selected Date
  const dateRecap = useMemo(() => {
    const costById = new Map(products.map((p) => [p.id, Number(p.cost_price) || 0]))
    const costByName = new Map(
      products.map((p) => [p.name.trim().toLowerCase(), Number(p.cost_price) || 0])
    )

    const omset = recapOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
    const cashTotal = recapOrders.reduce((sum, o) => {
      const amt = Number(o.total_amount) || 0
      if (o.payment_method === 'CASH') return sum + amt
      if (o.payment_method === 'CASH_QRIS') return sum + Math.min(amt, Number(o.cash_tendered) || 0)
      return sum
    }, 0)
    const qrisTotal = recapOrders.reduce((sum, o) => {
      const amt = Number(o.total_amount) || 0
      if (o.payment_method === 'QRIS') return sum + amt
      if (o.payment_method === 'CASH_QRIS') {
        return sum + Math.max(0, amt - (Number(o.cash_tendered) || 0))
      }
      return sum
    }, 0)
    const transferTotal = recapOrders
      .filter((o) => o.payment_method === 'TRANSFER')
      .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)

    let totalCups = 0
    let totalHpp = 0
    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>()
    const cashierMap = new Map<string, { cashier: string; count: number; total: number }>()

    recapOrders.forEach((o) => {
      const cName = o.cashier_name || 'Kasir Méra Hause'
      const curCashier = cashierMap.get(cName) ?? { cashier: cName, count: 0, total: 0 }
      curCashier.count += 1
      curCashier.total += Number(o.total_amount) || 0
      cashierMap.set(cName, curCashier)

      o.items?.forEach((it) => {
        const qty = Number(it.quantity) || 1
        const sub = Number(it.subtotal) || (Number(it.price) || 0) * qty
        totalCups += qty
        const unitCost =
          (it.product_id && costById.get(it.product_id)) ||
          costByName.get((it.product_name || '').trim().toLowerCase()) ||
          0
        totalHpp += unitCost * qty

        const curItem = itemMap.get(it.product_name) ?? { name: it.product_name, qty: 0, revenue: 0 }
        curItem.qty += qty
        curItem.revenue += sub
        itemMap.set(it.product_name, curItem)
      })
    })

    const topItems = [...itemMap.values()].sort((a, b) => b.qty - a.qty)
    const cashierRows = [...cashierMap.values()].sort((a, b) => b.total - a.total)
    const grossProfit = omset - totalHpp
    const cashSetoran = cashTotal - cashSelectedExpenses
    const netCashInDrawer = HAUSE_DRAWER_FLOAT + cashSetoran

    return {
      orderCount: recapOrders.length,
      omset,
      cashTotal,
      qrisTotal,
      transferTotal,
      totalCups,
      totalHpp,
      grossProfit,
      drawerFloat: HAUSE_DRAWER_FLOAT,
      cashSetoran,
      netCashInDrawer,
      topItems,
      cashierRows,
    }
  }, [recapOrders, products, cashSelectedExpenses])

  // Formatted data for thermal Bluetooth / Browser closing receipt
  const recapPrintData: CafeRecapPrintData = useMemo(
    () => ({
      dateStr: new Date(selectedRecapDate + 'T00:00:00').toLocaleDateString('id-ID', {
        dateStyle: 'full',
      }),
      printedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      cashierName: staffName,
      orderCount: dateRecap.orderCount,
      totalCups: dateRecap.totalCups,
      omset: dateRecap.omset,
      cashTotal: dateRecap.cashTotal,
      qrisTotal: dateRecap.qrisTotal,
      transferTotal: dateRecap.transferTotal,
      expenseTotal: totalSelectedExpenses,
      cashExpenses: cashSelectedExpenses,
      drawerFloat: dateRecap.drawerFloat,
      netCashInDrawer: dateRecap.netCashInDrawer,
      topItems: dateRecap.topItems,
      expenses: selectedDateExpenses.map((e) => ({
        keterangan: (e.keterangan || e.kategori).replace(/^\[Méra Hause\]\s*/i, ''),
        jumlah: Number(e.jumlah) || 0,
        metode_bayar: (e.metode_bayar ?? 'CASH').toUpperCase(),
      })),
    }),
    [
      selectedRecapDate,
      staffName,
      dateRecap,
      totalSelectedExpenses,
      cashSelectedExpenses,
      selectedDateExpenses,
    ]
  )

  const generateWhatsAppText = () => {
    const formattedDate = new Date(selectedRecapDate + 'T00:00:00').toLocaleDateString('id-ID', {
      dateStyle: 'full',
    })
    let msg = `*LAPORAN CLOSING KEUANGAN MÉRA HAUSE* ☕\n`
    msg += `📅 Tanggal: ${formattedDate}\n`
    msg += `🕒 Waktu Closing: ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB\n`
    msg += `👤 Petugas Kasir: ${staffName}\n`
    msg += `------------------------------------\n\n`
    msg += `📊 *RINGKASAN PENJUALAN*\n`
    msg += `• Total Pesanan: ${dateRecap.orderCount} transaksi\n`
    msg += `• Total Terjual: ${dateRecap.totalCups} cup\n`
    msg += `• Tunai (Cash): Rp ${dateRecap.cashTotal.toLocaleString('id-ID')}\n`
    msg += `• Non-Tunai (QRIS/TF): Rp ${(dateRecap.qrisTotal + dateRecap.transferTotal).toLocaleString('id-ID')}\n`
    msg += `*TOTAL OMSET: Rp ${dateRecap.omset.toLocaleString('id-ID')}*\n\n`

    msg += `💸 *PENGELUARAN / BELANJA OPERASIONAL*\n`
    if (selectedDateExpenses.length === 0) {
      msg += `• Tidak ada pengeluaran\n`
    } else {
      selectedDateExpenses.forEach((exp) => {
        const cleanLabel = (exp.keterangan || exp.kategori).replace(/^\[Méra Hause\]\s*/i, '')
        msg += `• ${cleanLabel} [${exp.metode_bayar || 'CASH'}]: -Rp ${(Number(exp.jumlah) || 0).toLocaleString('id-ID')}\n`
      })
      msg += `_Total Pengeluaran Kas Laci: -Rp ${cashSelectedExpenses.toLocaleString('id-ID')}_\n`
    }
    msg += `\n`

    msg += `💵 *KAS FISIK LACI (WAJIB COCOK DENGAN UANG LACI)*\n`
    msg += `• Modal Wajib Laci: Rp ${HAUSE_DRAWER_FLOAT.toLocaleString('id-ID')}\n`
    msg += `• Omset Tunai (+): Rp ${dateRecap.cashTotal.toLocaleString('id-ID')}\n`
    msg += `• Belanja Tunai (−): -Rp ${cashSelectedExpenses.toLocaleString('id-ID')}\n`
    msg += `*TOTAL FISIK LACI: Rp ${dateRecap.netCashInDrawer.toLocaleString('id-ID')}*\n`
    msg += `Setoran Cash (sisakan Rp 100.000 di laci): Rp ${dateRecap.cashSetoran.toLocaleString('id-ID')}\n\n`

    if (dateRecap.topItems.length > 0) {
      msg += `🏆 *MENU TERLARIS:*\n`
      dateRecap.topItems.slice(0, 5).forEach((item, i) => {
        msg += `${i + 1}. ${item.name} (${item.qty} cup)\n`
      })
      msg += `\n`
    }

    if (dateRecap.cashierRows.length > 1) {
      msg += `👥 *PERFORMA KASIR:*\n`
      dateRecap.cashierRows.forEach((row) => {
        msg += `• ${row.cashier}: ${row.count} trx (Rp ${row.total.toLocaleString('id-ID')})\n`
      })
      msg += `\n`
    }

    msg += `_Laporan dibuat otomatis dari Sistem POS Méra Hause_`
    return msg
  }

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(generateWhatsAppText())
      showToast('Teks rekap disalin! Siap kirim ke WhatsApp')
    } catch {
      showToast('Gagal menyalin teks rekap')
    }
  }

  const handleShareWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(generateWhatsAppText())}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

  const handlePrintClosingSlip = async () => {
    setClosingReceiptModal(recapPrintData)
    const res = await bluetoothPrinter.printRecap(recapPrintData)
    showToast(res.message)
  }

  // OCR Handlers
  const handleReceiptFile = async (file?: File | null) => {
    if (!file) return
    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl)
    const preview = URL.createObjectURL(file)
    setOcrPreviewUrl(preview)
    setOcrScanning(true)
    setOcrProgress(5)
    setOcrResult(null)
    setOcrItems([])

    try {
      const res = await scanReceiptImage(file, (pct) => setOcrProgress(pct))
      setOcrResult(res)
      setOcrItems(res.items)
      if (res.date) setTanggal(res.date)
      if (res.paymentMethod) setMetode(res.paymentMethod)
      if (res.items.length > 0) {
        setOcrMode('items')
      } else {
        setOcrMode('total')
        if (res.merchant) setKeterangan(res.merchant)
        if (res.total > 0) setJumlahInput(String(res.total))
      }
    } catch (err: any) {
      showToast(`Gagal scan struk: ${err?.message || 'coba foto ulang lebih jelas'}`)
    } finally {
      setOcrScanning(false)
    }
  }

  const clearOcr = () => {
    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl)
    setOcrPreviewUrl(null)
    setOcrResult(null)
    setOcrItems([])
    setOcrProgress(0)
    if (cameraInputRef.current) cameraInputRef.current.value = ''
    if (galleryInputRef.current) galleryInputRef.current.value = ''
  }

  const handleSaveOcrItems = async () => {
    const chosen = ocrItems.filter((i) => i.selected && i.name.trim() && i.amount > 0)
    if (chosen.length === 0) {
      showToast('Pilih minimal 1 item struk')
      return
    }
    setSaving(true)
    try {
      const payloads = chosen.map((it) => ({
        tanggal,
        kategori: `Cafe - ${it.category}`,
        keterangan: `[Méra Hause] ${it.name.trim()} (${staffName})`,
        jumlah: it.amount,
        metode_bayar: metode,
      }))
      const { data, error } = await (supabase.from('expenses') as any).insert(payloads).select()
      if (error) throw error

      setExpenses((prev) => [...((data || []) as ExpenseRow[]), ...prev])
      const sum = chosen.reduce((s, i) => s + i.amount, 0)
      const sheetRes = await syncExpensesToHauseSheet(
        tanggal,
        chosen.map((it) => ({
          name: it.name.trim(),
          amount: it.amount,
          category: it.category,
          payment: metode,
        }))
      )
      clearOcr()
      showToast(
        sheetRes.synced
          ? `${chosen.length} item (${fmtRp(sum)}) tersimpan & sync ke Sheet tgl ${sheetRes.sheet}!`
          : `${chosen.length} item struk (${fmtRp(sum)}) tersimpan`
      )
    } catch (err: any) {
      showToast(`Gagal menyimpan: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = parseInt(jumlahInput.replace(/\D/g, ''), 10) || 0
    if (!keterangan.trim() || amount <= 0) {
      showToast('Isi keterangan dan nominal > 0')
      return
    }

    setSaving(true)
    try {
      const payload = {
        tanggal,
        kategori: `Cafe - ${kategori}`,
        keterangan: `[Méra Hause] ${keterangan.trim()} (${staffName})`,
        jumlah: amount,
        metode_bayar: metode,
      }
      const { data, error } = await (supabase.from('expenses') as any)
        .insert(payload)
        .select()
        .single()
      if (error) throw error

      setExpenses((prev) => [data as ExpenseRow, ...prev])
      const itemName = keterangan.trim()
      const sheetRes = await syncExpensesToHauseSheet(tanggal, [
        { name: itemName, amount, category: kategori, payment: metode },
      ])
      setKeterangan('')
      setJumlahInput('')
      clearOcr()
      showToast(
        sheetRes.synced
          ? `Expenses ${fmtRp(amount)} tersimpan & sync ke Sheet tgl ${sheetRes.sheet}!`
          : `Expenses ${fmtRp(amount)} tersimpan`
      )
    } catch (err: any) {
      showToast(`Gagal menyimpan: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Hapus catatan expenses ini?')) return
    try {
      const { data, error } = await (supabase.from('expenses') as any)
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data || data.length === 0) {
        showToast('Gagal menghapus: jalankan migrasi SQL 038 di Supabase terlebih dahulu')
        return
      }
      setExpenses((prev) => prev.filter((x) => x.id !== id))
      showToast('Expenses dihapus')
    } catch (err: any) {
      showToast(`Gagal menghapus: ${err?.message || 'error'}`)
    }
  }

  const selectedOcrCount = ocrItems.filter((i) => i.selected && i.amount > 0).length
  const selectedOcrSum = ocrItems
    .filter((i) => i.selected && i.amount > 0)
    .reduce((s, i) => s + i.amount, 0)

  const todayExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => (e.tanggal ? e.tanggal.slice(0, 10) : toWibDateKey(e.created_at)) === todayWibDate
      ),
    [expenses, todayWibDate]
  )

  return (
    <div
      style={{
        padding: '14px 12px 104px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        maxWidth: '820px',
        margin: '0 auto',
        width: '100%',
      }}
    >
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '16px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#261815',
            color: '#FAF6F0',
            border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
            zIndex: 9999,
            maxWidth: '90vw',
          }}
        >
          {toast}
        </div>
      )}

      {/* Unified Top Switcher: Expenses & Rekap Closing */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div
          style={{
            display: 'flex',
            gap: '4px',
            background: 'var(--hause-surface-soft)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--hause-border)',
            flex: 1,
          }}
        >
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: 700,
              background: subTab === 'expenses' ? 'var(--hause-maroon)' : 'transparent',
              color: subTab === 'expenses' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <Wallet size={14} /> Expenses
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recap')}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: 700,
              background: subTab === 'recap' ? 'var(--hause-maroon)' : 'transparent',
              color: subTab === 'recap' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <TrendingUp size={14} /> Rekap Closing
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            loadExpenses()
            loadRecapForDate(selectedRecapDate)
          }}
          className="hause-icon-pill"
          title="Refresh data"
        >
          <RefreshCw size={13} />
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════ */}
      {/* TAB A: EXPENSES (OCR SCAN + INPUT MANUAL + RIWAYAT) */}
      {/* ═══════════════════════════════════════════════════ */}
      {subTab === 'expenses' && (
        <>
          {/* Hidden File Inputs for Camera & Gallery OCR */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => handleReceiptFile(e.target.files?.[0])}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => handleReceiptFile(e.target.files?.[0])}
          />

          {/* OCR Scanning Progress / Review Card (only shown when active) */}
          {(ocrScanning || ocrResult) && (
            <div
              className="hause-card"
              style={{
                padding: '15px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                borderColor: 'var(--hause-maroon)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                  {ocrScanning
                    ? `Membaca struk (${ocrProgress}%)...`
                    : `Hasil Scan · ${ocrResult?.merchant || 'Struk'}`}
                </span>
                <button
                  type="button"
                  onClick={clearOcr}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--hause-ink-muted)',
                    cursor: 'pointer',
                    padding: '2px',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {ocrScanning && (
                <div
                  style={{
                    height: '5px',
                    borderRadius: '999px',
                    background: 'var(--hause-surface-soft)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${ocrProgress}%`,
                      height: '100%',
                      background: 'var(--hause-maroon)',
                      transition: 'width 0.2s ease',
                    }}
                  />
                </div>
              )}

              {ocrPreviewUrl && (
                <img
                  src={ocrPreviewUrl}
                  alt="Struk"
                  style={{
                    width: '100%',
                    maxHeight: '140px',
                    objectFit: 'contain',
                    borderRadius: '10px',
                    background: 'var(--hause-surface-soft)',
                  }}
                />
              )}

              {!ocrScanning && ocrResult && (
                <>
                  {ocrItems.length > 0 && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '4px',
                        background: 'var(--hause-surface-soft)',
                        padding: '3px',
                        borderRadius: '9px',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setOcrMode('items')}
                        style={{
                          padding: '7px',
                          borderRadius: '7px',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: ocrMode === 'items' ? 'var(--hause-maroon)' : 'transparent',
                          color: ocrMode === 'items' ? '#fff' : 'var(--hause-ink-muted)',
                        }}
                      >
                        Per Item ({ocrItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOcrMode('total')
                          setKeterangan(ocrResult.merchant)
                          if (ocrResult.total > 0) setJumlahInput(String(ocrResult.total))
                        }}
                        style={{
                          padding: '7px',
                          borderRadius: '7px',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: ocrMode === 'total' ? 'var(--hause-maroon)' : 'transparent',
                          color: ocrMode === 'total' ? '#fff' : 'var(--hause-ink-muted)',
                        }}
                      >
                        Total ({fmtRp(ocrResult.total)})
                      </button>
                    </div>
                  )}

                  {ocrMode === 'items' && ocrItems.length > 0 && (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {ocrItems.map((it) => (
                          <div
                            key={it.id}
                            style={{
                              padding: '8px',
                              borderRadius: '10px',
                              background: 'var(--hause-surface-soft)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                              opacity: it.selected ? 1 : 0.45,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setOcrItems((prev) =>
                                    prev.map((x) => (x.id === it.id ? { ...x, selected: !x.selected } : x))
                                  )
                                }
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '6px',
                                  flexShrink: 0,
                                  cursor: 'pointer',
                                  border: it.selected ? 'none' : '1.5px solid var(--hause-border-strong)',
                                  background: it.selected ? 'var(--hause-maroon)' : 'transparent',
                                  color: '#fff',
                                  display: 'grid',
                                  placeItems: 'center',
                                }}
                              >
                                {it.selected && <Check size={12} strokeWidth={3} />}
                              </button>

                              <input
                                value={it.name}
                                onChange={(e) =>
                                  setOcrItems((prev) =>
                                    prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x))
                                  )
                                }
                                className="hause-input"
                                style={{ flex: 1, padding: '6px 8px', fontSize: '12.5px', fontWeight: 700 }}
                              />

                              <input
                                type="number"
                                inputMode="numeric"
                                value={it.amount}
                                onChange={(e) =>
                                  setOcrItems((prev) =>
                                    prev.map((x) =>
                                      x.id === it.id ? { ...x, amount: Number(e.target.value) || 0 } : x
                                    )
                                  )
                                }
                                className="hause-input"
                                style={{
                                  width: '92px',
                                  padding: '6px 8px',
                                  fontSize: '12.5px',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                }}
                              />
                            </div>

                            <div style={{ paddingLeft: '27px' }}>
                              <select
                                value={it.category}
                                onChange={(e) =>
                                  setOcrItems((prev) =>
                                    prev.map((x) =>
                                      x.id === it.id
                                        ? { ...x, category: e.target.value as HauseExpenseCategory }
                                        : x
                                    )
                                  )
                                }
                                className="hause-input"
                                style={{ width: 'auto', padding: '4px 8px', fontSize: '11px', fontWeight: 600 }}
                              >
                                {HAUSE_EXPENSE_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: '4px',
                          background: 'var(--hause-surface-soft)',
                          padding: '3px',
                          borderRadius: '10px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setMetode('CASH')}
                          style={{
                            padding: '8px',
                            borderRadius: '8px',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: metode === 'CASH' ? 'var(--hause-maroon)' : 'transparent',
                            color: metode === 'CASH' ? '#fff' : 'var(--hause-ink-muted)',
                          }}
                        >
                          Cash (Laci)
                        </button>
                        <button
                          type="button"
                          onClick={() => setMetode('QRIS')}
                          style={{
                            padding: '8px',
                            borderRadius: '8px',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: metode === 'QRIS' ? 'var(--hause-maroon)' : 'transparent',
                            color: metode === 'QRIS' ? '#fff' : 'var(--hause-ink-muted)',
                          }}
                        >
                          TF / QRIS
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={saving || selectedOcrCount === 0}
                        onClick={handleSaveOcrItems}
                        className="hause-btn-primary"
                        style={{
                          padding: '12px',
                          fontSize: '13px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <CheckCircle2 size={15} />
                        <span>
                          Simpan {selectedOcrCount} Item ({fmtRp(selectedOcrSum)})
                        </span>
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Unified Clean Input Card (Scan Struk + Manual Form) */}
          <form
            onSubmit={handleSubmit}
            className="hause-card"
            style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            {/* Header + Today's total */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                Catat Pengeluaran
              </span>
              <span
                style={{ fontSize: '12px', fontWeight: 700, color: todayTotal > 0 ? 'var(--hause-danger)' : 'var(--hause-ink-soft)' }}
                className="hause-num"
              >
                Hari ini: {todayTotal > 0 ? `-${fmtRp(todayTotal)}` : 'Rp 0'}
              </span>
            </div>

            {/* Subtle Scan Struk Shortcut Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '8px' }}>
              <button
                type="button"
                disabled={ocrScanning}
                onClick={() => cameraInputRef.current?.click()}
                className="hause-btn-secondary"
                style={{
                  padding: '10px',
                  fontSize: '12.5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {ocrScanning ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                <span>{ocrScanning ? `Scan ${ocrProgress}%...` : 'Foto Struk'}</span>
              </button>

              <button
                type="button"
                disabled={ocrScanning}
                onClick={() => galleryInputRef.current?.click()}
                className="hause-btn-secondary"
                style={{
                  padding: '10px',
                  fontSize: '12.5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <ImageIcon size={15} />
                <span>Galeri</span>
              </button>
            </div>

            {/* Category Pills */}
            <div className="hause-cat-strip">
              {HAUSE_EXPENSE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setKategori(cat)}
                  className={`hause-cat-pill${kategori === cat ? ' is-active' : ''}`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Item / Description */}
            <input
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Beli apa? (cth: Susu UHT, Es Batu)"
              className="hause-input"
            />

            {/* Amount + Date */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '8px' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '12px',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: 'var(--hause-ink-soft)',
                    pointerEvents: 'none',
                  }}
                >
                  Rp
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={jumlahInput}
                  onChange={(e) => setJumlahInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="0"
                  className="hause-input hause-num"
                  style={{ fontSize: '16px', fontWeight: 800, paddingLeft: '36px' }}
                />
              </div>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="hause-input"
              />
            </div>

            {/* Clean Segmented Payment Method Toggle */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
                background: 'var(--hause-surface-soft)',
                padding: '3px',
                borderRadius: '10px',
                border: '1px solid var(--hause-border)',
              }}
            >
              <button
                type="button"
                onClick={() => setMetode('CASH')}
                style={{
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  background: metode === 'CASH' ? 'var(--hause-maroon)' : 'transparent',
                  color: metode === 'CASH' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <Banknote size={14} /> Cash (Kas Laci)
              </button>
              <button
                type="button"
                onClick={() => setMetode('QRIS')}
                style={{
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  background: metode === 'QRIS' ? 'var(--hause-maroon)' : 'transparent',
                  color: metode === 'QRIS' ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                <QrCode size={14} /> TF / QRIS
              </button>
            </div>

            {/* Single Primary Submit CTA */}
            <button
              type="submit"
              disabled={saving || !keterangan.trim() || !jumlahInput}
              className="hause-btn-primary"
              style={{
                padding: '12px',
                fontSize: '13.5px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              {saving ? <CheckCircle2 size={15} /> : <Plus size={15} />}
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengeluaran'}</span>
            </button>
          </form>

          {/* Unified Clean Expense History Card (Today Only) */}
          <div className="hause-card" style={{ padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                Riwayat Hari Ini ({todayExpenses.length})
              </span>
              {todayTotal > 0 && (
                <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--hause-danger)' }} className="hause-num">
                  -{fmtRp(todayTotal)}
                </span>
              )}
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--hause-ink-soft)', fontSize: '12.5px' }}>
                Memuat riwayat...
              </div>
            ) : todayExpenses.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--hause-ink-soft)', fontSize: '12.5px' }}>
                Belum ada pengeluaran hari ini.
              </div>
            ) : (
              todayExpenses.map((exp) => (
                <div
                  key={exp.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    paddingTop: '9px',
                    borderTop: '1px solid var(--hause-border)',
                    fontSize: '12.5px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        color: 'var(--hause-ink)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {(exp.keterangan || exp.kategori).replace(/^\[Méra Hause\]\s*/i, '')}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', marginTop: '2px' }}>
                      {(exp.kategori || '').replace(/^Cafe\s*-\s*/i, '') || 'Bahan Baku'} ·{' '}
                      {(exp.metode_bayar ?? 'CASH').toUpperCase() === 'CASH' ? 'Cash' : 'TF / QRIS'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <span
                      style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-danger)' }}
                      className="hause-num"
                    >
                      -{fmtRp(exp.jumlah)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(exp.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--hause-ink-soft)',
                        cursor: 'pointer',
                        padding: '3px',
                      }}
                      title="Hapus"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* TAB B: REKAP CLOSING HARIAN & REKONSILIASI KAS LACI */}
      {/* ═══════════════════════════════════════════════════ */}
      {subTab === 'recap' && (
        <>
          {/* Compact Date Selector Row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setSelectedRecapDate(todayWibDate)}
                className={`hause-cat-pill${selectedRecapDate === todayWibDate ? ' is-active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '12px' }}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedRecapDate(yesterdayWibDate)}
                className={`hause-cat-pill${selectedRecapDate === yesterdayWibDate ? ' is-active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '12px' }}
              >
                Kemarin
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={14} color="var(--hause-ink-soft)" />
              <input
                type="date"
                value={selectedRecapDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedRecapDate(e.target.value)
                }}
                className="hause-input"
                style={{ width: 'auto', padding: '5px 10px', fontSize: '12px' }}
              />
            </div>
          </div>

          {recapLoading ? (
            <div style={{ textAlign: 'center', padding: '44px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
              Memuat rekap closing...
            </div>
          ) : (
            <>
              {/* 1. Hero Omset + Breakdown Cash / Non-Tunai */}
              <div
                className="hause-card"
                style={{
                  padding: '18px 16px 14px',
                  background: 'linear-gradient(135deg, #2B1A17 0%, #5B1E25 100%)',
                  color: '#FAF6F0',
                  border: 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', opacity: 0.82, fontWeight: 600 }}>
                    {new Date(selectedRecapDate + 'T00:00:00').toLocaleDateString('id-ID', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '2px 9px',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.14)',
                      fontWeight: 700,
                    }}
                  >
                    {dateRecap.orderCount} trx · {dateRecap.totalCups} cup
                  </span>
                </div>

                <div style={{ fontSize: '30px', fontWeight: 800, marginTop: '6px', letterSpacing: '-0.02em' }} className="hause-num">
                  {fmtRp(dateRecap.omset)}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                    marginTop: '14px',
                    paddingTop: '12px',
                    borderTop: '1px solid rgba(255,255,255,0.14)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', opacity: 0.72, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Banknote size={12} /> Cash
                    </div>
                    <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '2px' }} className="hause-num">
                      {fmtRp(dateRecap.cashTotal)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', opacity: 0.72, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <QrCode size={12} /> QRIS / TF
                    </div>
                    <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '2px', color: '#FDE68A' }} className="hause-num">
                      {fmtRp(dateRecap.qrisTotal + dateRecap.transferTotal)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Kas Laci — Clean Receipt-Style Ledger */}
              <div className="hause-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                  Kas Laci
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--hause-ink-muted)' }}>Modal wajib di laci</span>
                    <span style={{ fontWeight: 700, color: 'var(--hause-ink)' }} className="hause-num">
                      {fmtRp(HAUSE_DRAWER_FLOAT)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--hause-ink-muted)' }}>Omset cash masuk</span>
                    <span style={{ fontWeight: 700, color: 'var(--hause-ink)' }} className="hause-num">
                      +{fmtRp(dateRecap.cashTotal)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--hause-ink-muted)' }}>Belanja pakai cash</span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: cashSelectedExpenses > 0 ? 'var(--hause-danger)' : 'var(--hause-ink-soft)',
                      }}
                      className="hause-num"
                    >
                      -{fmtRp(cashSelectedExpenses)}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '10px',
                    borderTop: '1px dashed var(--hause-border-strong)',
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                    Total uang fisik di laci
                  </span>
                  <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--hause-emerald)' }} className="hause-num">
                    {fmtRp(dateRecap.netCashInDrawer)}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 11px',
                    borderRadius: '10px',
                    background: 'var(--hause-surface-soft)',
                    fontSize: '12px',
                  }}
                >
                  <span style={{ color: 'var(--hause-ink-muted)', fontWeight: 600 }}>
                    Setoran cash <span style={{ opacity: 0.75 }}>(sisakan 100rb di laci)</span>
                  </span>
                  <strong
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 800,
                      color: dateRecap.cashSetoran >= 0 ? 'var(--hause-price)' : 'var(--hause-danger)',
                    }}
                    className="hause-num"
                  >
                    {fmtRp(dateRecap.cashSetoran)}
                  </strong>
                </div>
              </div>

              {/* 3. Rincian Expenses Tanggal Ini */}
              <div className="hause-card" style={{ padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                      Expenses
                    </span>
                    {selectedDateExpenses.length > 0 && (
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--hause-danger)', marginLeft: '8px' }} className="hause-num">
                        -{fmtRp(totalSelectedExpenses)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTanggal(selectedRecapDate)
                      setSubTab('expenses')
                    }}
                    className="hause-icon-pill"
                    style={{ fontSize: '11.5px', fontWeight: 700, padding: '5px 10px' }}
                  >
                    <Plus size={12} /> Catat
                  </button>
                </div>

                {selectedDateExpenses.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--hause-ink-soft)', padding: '4px 0' }}>
                    Tidak ada pengeluaran di tanggal ini.
                  </div>
                ) : (
                  selectedDateExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        paddingTop: '8px',
                        borderTop: '1px solid var(--hause-border)',
                        fontSize: '12.5px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>
                          {(exp.keterangan || exp.kategori).replace(/^\[Méra Hause\]\s*/i, '')}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', marginTop: '1px' }}>
                          {(exp.kategori || '').replace(/^Cafe\s*-\s*/i, '') || 'Bahan Baku'} ·{' '}
                          {(exp.metode_bayar ?? 'CASH').toUpperCase() === 'CASH' ? 'Cash' : 'TF / QRIS'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <span style={{ fontWeight: 800, color: 'var(--hause-danger)' }} className="hause-num">
                          -{fmtRp(exp.jumlah)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--hause-ink-soft)',
                            cursor: 'pointer',
                            padding: '3px',
                          }}
                          title="Hapus"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* 4. Menu Terlaris (only when there are sales) */}
              {dateRecap.topItems.length > 0 && (
                <div className="hause-card" style={{ padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                      Menu Terjual
                    </span>
                    <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)' }}>
                      {dateRecap.totalCups} cup
                    </span>
                  </div>
                  {dateRecap.topItems.slice(0, 8).map((item) => (
                    <div
                      key={item.name}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: '7px',
                        borderTop: '1px solid var(--hause-border)',
                        fontSize: '12.5px',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>
                        {item.name}{' '}
                        <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', fontWeight: 600 }}>
                          ×{item.qty}
                        </span>
                      </span>
                      <span style={{ fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                        {fmtRp(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* 5. Kasir & Owner Margin (compact) */}
              {(dateRecap.cashierRows.length > 0 || (role === 'owner' && dateRecap.omset > 0)) && (
                <div className="hause-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {dateRecap.cashierRows.map((row, idx) => (
                    <div
                      key={row.cashier}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: idx > 0 ? '7px' : 0,
                        borderTop: idx > 0 ? '1px solid var(--hause-border)' : 'none',
                        fontSize: '12.5px',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: 'var(--hause-ink)' }}>
                        {row.cashier}{' '}
                        <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', fontWeight: 500 }}>
                          ({row.count} trx)
                        </span>
                      </span>
                      <span style={{ fontWeight: 800, color: 'var(--hause-ink)' }} className="hause-num">
                        {fmtRp(row.total)}
                      </span>
                    </div>
                  ))}

                  {role === 'owner' && dateRecap.omset > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: dateRecap.cashierRows.length > 0 ? '8px' : 0,
                        borderTop: dateRecap.cashierRows.length > 0 ? '1px solid var(--hause-border)' : 'none',
                        fontSize: '12.5px',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: 'var(--hause-emerald)' }}>
                        Est. Laba Kotor{' '}
                        <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', fontWeight: 500 }}>
                          (HPP {fmtRp(dateRecap.totalHpp)})
                        </span>
                      </span>
                      <span style={{ fontWeight: 800, color: 'var(--hause-emerald)' }} className="hause-num">
                        {fmtRp(dateRecap.grossProfit)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 6. Closing Action Buttons */}
              <div style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr 1.3fr', gap: '8px', marginTop: '2px' }}>
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="hause-btn-secondary"
                  style={{
                    padding: '11px 10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <Copy size={14} /> Salin
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  style={{
                    padding: '11px 10px',
                    borderRadius: '11px',
                    border: 'none',
                    background: '#1D7A4E',
                    color: '#fff',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <Send size={14} /> Kirim WA
                </button>
                <button
                  type="button"
                  onClick={() => setClosingReceiptModal(recapPrintData)}
                  className="hause-btn-primary"
                  style={{
                    padding: '11px 10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <Printer size={14} /> Cetak Struk
                </button>
              </div>
            </>
          )}
        </>
      )}

      {/* Closing Receipt Modal */}
      {closingReceiptModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.82)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            style={{
              background: 'var(--hause-surface-elevated)',
              borderRadius: '16px',
              padding: '20px',
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                Struk Closing Kasir
              </h3>
              <button
                type="button"
                onClick={() => setClosingReceiptModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--hause-ink-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <CafeClosingReceipt recap={closingReceiptModal} />

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setClosingReceiptModal(null)}
                className="hause-btn-secondary"
                style={{ flex: 1, padding: '10px', fontSize: '12.5px' }}
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handlePrintClosingSlip}
                className="hause-btn-primary"
                style={{
                  flex: 1.5,
                  padding: '10px',
                  fontSize: '12.5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Printer size={15} /> Cetak Struk Closing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
