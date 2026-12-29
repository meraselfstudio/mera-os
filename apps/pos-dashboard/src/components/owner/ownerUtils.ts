// =============================================================
// Méra OS — Owner Dashboard Shared Utilities (WIB, Formatting, Expense Split)
// =============================================================

export type OwnerPeriodKey = 'today' | 'yesterday' | 'month' | 'custom' | '7d' | 'cycle'

export function fmtRp(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

export function fmtRpCompact(n: number): string {
  const abs = Math.abs(n || 0)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.0', '')}M`
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.0', '')}jt`
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)}rb`
  return `${sign}Rp ${Math.round(abs)}`
}

export function getWibToday(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function toWibDateKey(isoStr?: string | null): string {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    if (Number.isNaN(d.getTime())) return isoStr.slice(0, 10)
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000)
    return wib.toISOString().slice(0, 10)
  } catch {
    return isoStr.slice(0, 10)
  }
}

export function fmtWibTime(isoStr?: string | null): string {
  if (!isoStr) return '—'
  try {
    return new Date(isoStr).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    })
  } catch {
    return '—'
  }
}

export function fmtWibShortDate(dateKey: string): string {
  if (!dateKey) return '—'
  try {
    const d = new Date(`${dateKey}T12:00:00+07:00`)
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Jakarta',
    })
  } catch {
    return dateKey
  }
}

export interface OwnerDateRange {
  startDate: string
  endDate: string
  startIso: string
  endIso: string
  label: string
}

/** Studio cycle is ALWAYS 26th -> 25th */
export function getStudioCycleRange(): OwnerDateRange {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  const y = nowWib.getUTCFullYear()
  const m = nowWib.getUTCMonth()
  const d = nowWib.getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')

  const startObj = d >= 26 ? new Date(Date.UTC(y, m, 26)) : new Date(Date.UTC(y, m - 1, 26))
  const endObj = d >= 26 ? new Date(Date.UTC(y, m + 1, 25)) : new Date(Date.UTC(y, m, 25))

  const startDate = `${startObj.getUTCFullYear()}-${pad(startObj.getUTCMonth() + 1)}-26`
  const endDate = `${endObj.getUTCFullYear()}-${pad(endObj.getUTCMonth() + 1)}-25`

  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00+07:00`,
    endIso: `${endDate}T23:59:59+07:00`,
    label: `Siklus 26–25 (${fmtWibShortDate(startDate)} – ${fmtWibShortDate(endDate)})`,
  }
}

/** Méra Hause cycle is ALWAYS full 1 month: 1st -> last day of month (28/29/30/31) */
export function getHauseFullMonthRange(): OwnerDateRange {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  const y = nowWib.getUTCFullYear()
  const m = nowWib.getUTCMonth()
  const pad = (n: number) => String(n).padStart(2, '0')
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()

  const startDate = `${y}-${pad(m + 1)}-01`
  const endDate = `${y}-${pad(m + 1)}-${pad(lastDay)}`

  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00+07:00`,
    endIso: `${endDate}T23:59:59+07:00`,
    label: `Full Bulan 1–${lastDay} (${fmtWibShortDate(startDate)} – ${fmtWibShortDate(endDate)})`,
  }
}

export function getCustomDateRange(rawStart?: string, rawEnd?: string): OwnerDateRange {
  const today = getWibToday()
  let startDate = rawStart && /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : today
  let endDate = rawEnd && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) ? rawEnd : startDate
  if (startDate > endDate) {
    const tmp = startDate
    startDate = endDate
    endDate = tmp
  }
  const label =
    startDate === endDate
      ? fmtWibShortDate(startDate)
      : `${fmtWibShortDate(startDate)} – ${fmtWibShortDate(endDate)}`
  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00+07:00`,
    endIso: `${endDate}T23:59:59+07:00`,
    label,
  }
}

export function getOwnerDateRange(
  period: OwnerPeriodKey,
  customStart?: string,
  customEnd?: string
): OwnerDateRange {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  const y = nowWib.getUTCFullYear()
  const m = nowWib.getUTCMonth()
  const d = nowWib.getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${y}-${pad(m + 1)}-${pad(d)}`

  if (period === 'cycle') {
    return getStudioCycleRange()
  }
  if (period === 'month') {
    return getHauseFullMonthRange()
  }
  if (period === 'custom') {
    return getCustomDateRange(customStart, customEnd)
  }

  let startDate = today
  let endDate = today
  let label = `Hari Ini (${fmtWibShortDate(today)})`

  if (period === 'yesterday') {
    const yest = new Date(nowWib.getTime() - 86_400_000)
    const ys = `${yest.getUTCFullYear()}-${pad(yest.getUTCMonth() + 1)}-${pad(yest.getUTCDate())}`
    startDate = ys
    endDate = ys
    label = `Kemarin (${fmtWibShortDate(ys)})`
  } else if (period === '7d') {
    const start = new Date(nowWib.getTime() - 6 * 86_400_000)
    startDate = `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())}`
    label = '7 Hari Terakhir'
  }

  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00+07:00`,
    endIso: `${endDate}T23:59:59+07:00`,
    label,
  }
}

export function isCafeExpenseRow(e?: { kategori?: string | null; keterangan?: string | null } | null): boolean {
  if (!e) return false
  const cat = (e.kategori || '').toLowerCase().trim()
  const ket = (e.keterangan || '').toLowerCase()
  return (
    cat.startsWith('cafe') ||
    cat.includes('hause') ||
    cat === 'bahan baku' ||
    cat === 'staffmeal' ||
    cat === 'equipment' ||
    ket.includes('[méra hause]') ||
    ket.includes('[mera hause]') ||
    ket.includes('[nona]') ||
    ket.includes('[izza]') ||
    ket.includes('[bhagas]') ||
    ket.includes('(nona)') ||
    ket.includes('(izza)') ||
    ket.includes('(bhagas)')
  )
}

export async function sha256Hex(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message)
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function isOwnerSubdomainHost(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.location.hostname === 'owner.meraselfstudio.com' ||
    window.location.hostname.startsWith('owner.') ||
    new URLSearchParams(window.location.search).get('mode') === 'owner'
  )
}
