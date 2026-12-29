export interface SheetDailyRow {
  day: number
  isoDate: string // YYYY-MM-DD (best-effort parsed from dateLabel + monthLabel)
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

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
}

function parseHauseDateLabelToISO(dateLabel: string, monthLabel: string): string {
  const m = dateLabel.trim().match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/)
  if (!m) return ''
  const day = Number(m[1])
  const monthKey = m[2].toLowerCase()
  const month = MONTH_NAME_MAP[monthKey] || MONTH_NAME_MAP[monthKey.slice(0, 3)]
  if (!month || day < 1 || day > 31) return ''

  let year = m[3] ? Number(m[3]) : 0
  if (!year) {
    const yearMatch = monthLabel.match(/\b(20\d{2})\b/)
    const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
    const refYear = yearMatch ? Number(yearMatch[1]) : nowWib.getUTCFullYear()
    const refMonth = nowWib.getUTCMonth() + 1
    // Handle Dec -> Jan cycle boundary when monthLabel doesn't specify exact year per row
    if (!yearMatch && refMonth === 1 && month === 12) {
      year = refYear - 1
    } else if (!yearMatch && refMonth === 12 && month === 1) {
      year = refYear + 1
    } else {
      year = refYear
    }
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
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
        isoDate: parseHauseDateLabelToISO(dateLabel, monthLabel),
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
