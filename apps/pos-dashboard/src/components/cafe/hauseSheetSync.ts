export interface SheetDailyRow {
  day: number
  dayName: string
  dateLabel: string
  omset: number
  cash: number
  qris: number
}

export interface SheetFinanceData {
  monthLabel: string
  kasBulanKemarin: number
  pemasukanBulanIni: number
  totalCash: number
  totalQris: number
  omset: number
  pengeluaran: {
    bahanBaku: number
    operasional: number
    equipment: number
    marketing: number
    listrik: number
    gaji: number
    total: number
  }
  labaBersih: number
  saldoDiharapkan: { rekening: number; cash: number; total: number }
  saldoReal: { label: string; rekening: number; cash: number; total: number }
  dailyRows: SheetDailyRow[]
  fetchedAt: string
}

export interface SheetDayExpenseItem {
  name: string
  amount: number
  category: string
  payment: string
}

export interface SheetDayDetail {
  day: number
  pemasukan: number
  cashIn: number
  qrisIn: number
  pengeluaranTotal: number
  cashOut: number
  tfOut: number
  sisaCash: number
  items: SheetDayExpenseItem[]
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(cell.trim())
        cell = ''
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim())
        rows.push(row)
        row = []
        cell = ''
        i++
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim())
        rows.push(row)
        row = []
        cell = ''
      } else {
        cell += ch
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    rows.push(row)
  }
  return rows
}

function parseRp(raw?: string): number {
  if (!raw) return 0
  const s = raw.replace(/[Rr][Pp]\.?/g, '').replace(/\s+/g, '').trim()
  if (!s) return 0
  const neg = s.startsWith('-')
  const digits = s.replace(/[^0-9]/g, '')
  if (!digits) return 0
  const val = parseInt(digits, 10)
  return neg ? -val : val
}

export async function fetchHauseSheetFinance(): Promise<SheetFinanceData> {
  const res = await fetch(`/api/hause-sheet?sheet=Finance&_t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Gagal memuat Google Sheet (HTTP ${res.status})`)
  const csv = await res.text()
  const rows = parseCsv(csv)

  const monthLabel = rows[0]?.[1] || 'Rekap Bulanan'
  let kasBulanKemarin = 0
  let pemasukanBulanIni = 0
  let totalCash = 0
  let totalQris = 0
  let omset = 0
  let bahanBaku = 0
  let operasional = 0
  let equipment = 0
  let marketing = 0
  let listrik = 0
  let gaji = 0
  let totalPengeluaran = 0
  let labaBersih = 0

  const saldoDiharapkan = { rekening: 0, cash: 0, total: 0 }
  const saldoReal = { label: 'Saldo Real', rekening: 0, cash: 0, total: 0 }
  const dailyRows: SheetDailyRow[] = []

  let saldoSection: 'expected' | 'real' | null = null

  for (const r of rows) {
    const label = (r[1] || '').trim().toLowerCase()
    const col2 = parseRp(r[2])
    const col3 = parseRp(r[3])

    if (label === 'kas bulan kemarin') kasBulanKemarin = col2 || col3
    else if (label === 'pemasukan bulan ini') pemasukanBulanIni = col2 || col3
    else if (label === 'total cash') totalCash = col2 || col3
    else if (label === 'total qris') totalQris = col2 || col3
    else if (label === 'omset') omset = col2 || col3
    else if (label === 'bahan baku') bahanBaku = col3 || col2
    else if (label === 'operasional') operasional = col3 || col2
    else if (label === 'equipment') equipment = col3 || col2
    else if (label === 'marketing') marketing = col3 || col2
    else if (label === 'listrik') listrik = col3 || col2
    else if (label === 'gaji' || label.startsWith('gaji ')) gaji = col3 || col2
    else if (label === 'total pengeluaran') totalPengeluaran = col3 || col2
    else if (label === 'laba bersih') labaBersih = col3 || col2

    // Right side: Saldo Diharapkan & Saldo Real (col 12 & 13)
    const rightLabel = (r[12] || '').trim()
    const rl = rightLabel.toLowerCase()
    const rightVal = parseRp(r[13])
    if (rl.includes('saldo diharapkan')) saldoSection = 'expected'
    else if (rl.includes('saldo real')) {
      saldoSection = 'real'
      saldoReal.label = rightLabel
    } else if (saldoSection === 'expected') {
      if (rl === 'saldo rekening') saldoDiharapkan.rekening = rightVal
      else if (rl === 'saldo cash') saldoDiharapkan.cash = rightVal
      else if (rl === 'total') saldoDiharapkan.total = rightVal
    } else if (saldoSection === 'real') {
      if (rl === 'saldo rekening') saldoReal.rekening = rightVal
      else if (rl === 'saldo cash') saldoReal.cash = rightVal
      else if (rl === 'total') {
        saldoReal.total = rightVal
        saldoSection = null
      }
    }

    // Middle columns (col 6..10): Daily Omzet table
    const dayName = (r[6] || '').trim()
    const dateLabel = (r[7] || '').trim()
    const dayMatch = dateLabel.match(/^(\d{1,2})\s+[A-Za-z]+/)
    if (dayName && dayMatch) {
      const dayNum = parseInt(dayMatch[1], 10)
      dailyRows.push({
        day: dayNum,
        dayName,
        dateLabel,
        omset: parseRp(r[8]),
        cash: parseRp(r[9]),
        qris: parseRp(r[10]),
      })
    }
  }

  // Fallback totals if not explicitly found
  if (!totalPengeluaran) totalPengeluaran = bahanBaku + operasional + equipment + marketing + listrik + gaji
  if (!omset) omset = pemasukanBulanIni + kasBulanKemarin
  if (!labaBersih) labaBersih = omset - totalPengeluaran

  return {
    monthLabel,
    kasBulanKemarin,
    pemasukanBulanIni,
    totalCash,
    totalQris,
    omset,
    pengeluaran: {
      bahanBaku,
      operasional,
      equipment,
      marketing,
      listrik,
      gaji,
      total: totalPengeluaran,
    },
    labaBersih,
    saldoDiharapkan,
    saldoReal,
    dailyRows,
    fetchedAt: new Date().toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    }),
  }
}

export async function fetchHauseSheetDay(day: number): Promise<SheetDayDetail> {
  const res = await fetch(`/api/hause-sheet?sheet=${day}&_t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Gagal memuat sheet tanggal ${day}`)
  const csv = await res.text()
  const rows = parseCsv(csv)

  const pemasukan = parseRp(rows[0]?.[4])
  const pengeluaranTotal = parseRp(rows[0]?.[6])
  const cashIn = parseRp(rows[2]?.[3])
  const qrisIn = parseRp(rows[2]?.[4])
  const cashOut = parseRp(rows[2]?.[5])
  const tfOut = parseRp(rows[2]?.[6])

  let sisaCash = cashIn - cashOut
  const items: SheetDayExpenseItem[] = []

  for (let i = 5; i < rows.length; i++) {
    const r = rows[i]
    const name = (r[1] || '').trim()
    const amount = parseRp(r[2])
    const category = (r[3] || '').trim()
    const payment = (r[4] || '').trim()
    if (name && amount > 0) {
      items.push({ name, amount, category: category || 'Bahan Baku', payment: payment || 'Cash' })
    }
    if ((r[5] || '').trim().toLowerCase() === 'sisa uang cash' && r[6]) {
      sisaCash = parseRp(r[6])
    }
  }

  return { day, pemasukan, cashIn, qrisIn, pengeluaranTotal, cashOut, tfOut, sisaCash, items }
}

const SHEET_WEBHOOK_STORAGE_KEY = 'mera_hause_sheet_webhook_url'

export function getHauseSheetWebhookUrl(): string {
  if (typeof window === 'undefined') return ''
  return (localStorage.getItem(SHEET_WEBHOOK_STORAGE_KEY) || '').trim()
}

export function setHauseSheetWebhookUrl(url: string) {
  if (typeof window === 'undefined') return
  const clean = url.trim()
  if (clean) localStorage.setItem(SHEET_WEBHOOK_STORAGE_KEY, clean)
  else localStorage.removeItem(SHEET_WEBHOOK_STORAGE_KEY)
}

export async function syncExpensesToHauseSheet(
  tanggal: string,
  items: Array<{ name: string; amount: number; category: string; payment: string }>
): Promise<{ synced: boolean; written?: number; sheet?: string; skipped?: boolean; error?: string }> {
  try {
    const day = parseInt((tanggal || '').slice(8, 10), 10) || new Date().getDate()
    const formattedItems = items.map((it) => ({
      name: it.name.trim(),
      amount: Math.round(Number(it.amount) || 0),
      category: it.category.replace(/^Cafe\s*-\s*/i, '').trim() || 'Bahan Baku',
      payment: it.payment.toUpperCase() === 'CASH' ? 'Cash' : 'TF',
    }))

    const res = await fetch('/api/hause-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day,
        items: formattedItems,
        webhookUrl: getHauseSheetWebhookUrl() || undefined,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (data?.ok) {
      return { synced: true, written: data.written || formattedItems.length, sheet: String(data.sheet || day) }
    }
    if (data?.skipped) {
      return { synced: false, skipped: true }
    }
    return { synced: false, error: data?.error || `HTTP ${res.status}` }
  } catch (err: any) {
    return { synced: false, error: err?.message || 'Network error' }
  }
}
