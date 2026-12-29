// =============================================================
// Méra SelfStudio — Live Google Sheet Rekap Parser (Backup Sheet)
// =============================================================

export interface StudioSheetSession {
  name: string
  status: string // 'Booking' | 'OTS' | ...
  packageName: string
  qrisAmount: number
  cashAmount: number
  totalAmount: number
  crew?: string
}

export interface StudioSheetDailyRow {
  dateStr: string // DD/MM/YYYY
  isoDate: string // YYYY-MM-DD
  dayName: string
  dateLabel: string
  omset: number
  cash: number
  qris: number
  bonus: number
  crews: string[]
  sessions: StudioSheetSession[]
}

export interface StudioSheetPackageSummary {
  name: string
  count: number
  revenue: number
}

export interface StudioSheetFinanceData {
  title: string
  grossOmzet: number
  totalQris: number
  totalCash: number
  totalBonus: number
  totalSessions: number
  bookingCount: number
  otsCount: number
  packages: StudioSheetPackageSummary[]
  dailyRows: StudioSheetDailyRow[]
  fetchedAt: string
}

const STUDIO_SHEET_ID = '1rKYSFjn6K7vpiVC9WCPal2T8YjUCX5auscJXwKPFxAI'
const STUDIO_SHEET_GID = '11112026'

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

function ddmmyyyyToISO(ddmmyyyy: string): string {
  const m = ddmmyyyy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return ''
  const dd = String(Number(m[1])).padStart(2, '0')
  const mm = String(Number(m[2])).padStart(2, '0')
  return `${m[3]}-${mm}-${dd}`
}

function formatDateFromDDMMYYYY(ddmmyyyy: string): { dayName: string; dateLabel: string } {
  const m = ddmmyyyy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return { dayName: '', dateLabel: ddmmyyyy }
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 5, 0, 0))
  const dayName = d.toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'UTC' })
  const dateLabel = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return { dayName, dateLabel }
}

async function fetchCsvText(): Promise<string> {
  // Primary: Vercel serverless proxy (avoids CORS in production)
  try {
    const res = await fetch(`/api/studio-sheet?gid=${STUDIO_SHEET_GID}&_t=${Date.now()}`, {
      cache: 'no-store',
    })
    if (res.ok) {
      const ct = res.headers.get('content-type') || ''
      const txt = await res.text()
      if (!ct.includes('text/html') && txt.includes(',')) {
        return txt
      }
    }
  } catch {
    // fall through to direct fetch (useful in local Vite dev without vercel dev)
  }

  const direct = await fetch(
    `https://docs.google.com/spreadsheets/d/${STUDIO_SHEET_ID}/gviz/tq?tqx=out:csv&gid=${STUDIO_SHEET_GID}`,
    { cache: 'no-store' }
  )
  if (!direct.ok) throw new Error(`Gagal memuat Google Sheet Studio (HTTP ${direct.status})`)
  return direct.text()
}

export async function fetchStudioSheetFinance(): Promise<StudioSheetFinanceData> {
  const csv = await fetchCsvText()
  const rows = parseCsv(csv)

  let title = 'Recap Studio'
  let headerGrossOmzet = 0
  let headerQris = 0
  let headerCash = 0

  // Scan top 6 rows for summary header values
  for (let i = 0; i < Math.min(6, rows.length); i++) {
    const r = rows[i]
    const c4 = (r[4] || '').trim()
    const c5 = (r[5] || '').trim()
    const c6 = (r[6] || '').trim().toLowerCase()
    const c7 = (r[7] || '').trim()

    if (c4.toLowerCase().startsWith('recap')) {
      title = c4
      if (c7 && parseRp(c7) > 0 && !headerQris) headerQris = parseRp(c7)
    }
    if (c4.toLowerCase().includes('gross omzet')) {
      headerGrossOmzet = parseRp(c5)
      if (c7 && parseRp(c7) > 0 && !headerCash) headerCash = parseRp(c7)
    }
    if (c6 === 'qris' && parseRp(c7) > 0) headerQris = parseRp(c7)
    if ((c6 === 'ots' || c6 === 'cash') && parseRp(c7) > 0) headerCash = parseRp(c7)
  }

  const dailyMap = new Map<string, StudioSheetDailyRow>()
  const packageMap = new Map<string, StudioSheetPackageSummary>()

  let currentDate = ''
  let totalSessions = 0
  let bookingCount = 0
  let otsCount = 0
  let computedQris = 0
  let computedCash = 0
  let computedOmzet = 0
  let totalBonus = 0

  for (let i = 3; i < rows.length; i++) {
    const r = rows[i]
    const rawDate = (r[1] || '').trim()
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(rawDate)) {
      currentDate = rawDate
    }

    const name = (r[3] || '').trim()
    const status = (r[4] || '').trim()
    const pkg = (r[5] || '').trim()

    // Skip header rows or empty trailing rows
    if (!currentDate || !name || name.toLowerCase() === 'name') continue

    const qrisBooking = parseRp(r[14])
    const cashBooking = parseRp(r[15])
    const qrisAdd = parseRp(r[16])
    const cashAdd = parseRp(r[17])
    const custPay = parseRp(r[18]) || parseRp(r[13])
    const rowOmzet = parseRp(r[19])
    const crew = (r[20] || '').trim()
    const bonus = parseRp(r[21])

    const qrisAmt = qrisBooking + qrisAdd
    const cashAmt = cashBooking + cashAdd
    const totalAmt = custPay || qrisAmt + cashAmt

    if (totalAmt <= 0 && !pkg) continue

    let dayEntry = dailyMap.get(currentDate)
    if (!dayEntry) {
      const { dayName, dateLabel } = formatDateFromDDMMYYYY(currentDate)
      dayEntry = {
        dateStr: currentDate,
        isoDate: ddmmyyyyToISO(currentDate),
        dayName,
        dateLabel,
        omset: 0,
        cash: 0,
        qris: 0,
        bonus: 0,
        crews: [],
        sessions: [],
      }
      dailyMap.set(currentDate, dayEntry)
    }

    dayEntry.sessions.push({
      name,
      status: status || 'OTS',
      packageName: pkg || 'Self Photo',
      qrisAmount: qrisAmt,
      cashAmount: cashAmt,
      totalAmount: totalAmt,
      crew: crew || undefined,
    })

    dayEntry.qris += qrisAmt
    dayEntry.cash += cashAmt
    dayEntry.omset += totalAmt
    if (rowOmzet > dayEntry.omset) {
      // Keep sheet's daily total if slightly higher due to unsplit cells
      dayEntry.omset = rowOmzet
    }
    if (crew && !dayEntry.crews.includes(crew)) {
      dayEntry.crews.push(crew)
    }
    if (bonus > 0) {
      dayEntry.bonus += bonus
      totalBonus += bonus
    }

    totalSessions += 1
    if (status.toLowerCase().includes('book')) bookingCount += 1
    else otsCount += 1

    computedQris += qrisAmt
    computedCash += cashAmt
    computedOmzet += totalAmt

    const pkgKey = pkg || 'Lainnya'
    const prevPkg = packageMap.get(pkgKey) || { name: pkgKey, count: 0, revenue: 0 }
    prevPkg.count += 1
    prevPkg.revenue += totalAmt
    packageMap.set(pkgKey, prevPkg)
  }

  const dailyRows = Array.from(dailyMap.values()).reverse() // newest first
  const packages = Array.from(packageMap.values()).sort((a, b) => b.revenue - a.revenue)

  return {
    title,
    grossOmzet: headerGrossOmzet || computedOmzet,
    totalQris: headerQris || computedQris,
    totalCash: headerCash || computedCash,
    totalBonus,
    totalSessions,
    bookingCount,
    otsCount,
    packages,
    dailyRows,
    fetchedAt: new Date().toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    }),
  }
}
