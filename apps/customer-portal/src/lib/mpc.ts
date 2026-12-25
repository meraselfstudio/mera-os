// ============================================================================
// customer-portal — src/lib/mpc.ts
// Client-side session storage, dynamic QRIS, and FreeKasir OCR parser for MPC
// ============================================================================

import {
    calculateHauseStamps,
    getHauseDayType,
    getWibTodayString,
    type MpcDayType,
    type MpcOcrStatus,
} from '@mera/supabase'

export const MPC_SESSION_KEY = 'mera_member_session'
const LEGACY_MPC_SESSION_KEY = 'mpc_session'

export interface MpcSession {
    member_id: string
    member_code: string
    instagram_handle: string
    full_name: string
    birth_date: string
}

export function getMpcSession(): MpcSession | null {
    if (typeof window === 'undefined') return null
    try {
        const raw =
            window.localStorage.getItem(MPC_SESSION_KEY) ??
            window.localStorage.getItem(LEGACY_MPC_SESSION_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<MpcSession>
        if (parsed && parsed.member_id && parsed.member_code && parsed.instagram_handle) {
            return parsed as MpcSession
        }
        return null
    } catch {
        return null
    }
}

export function setMpcSession(session: MpcSession): void {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(MPC_SESSION_KEY, JSON.stringify(session))
        window.localStorage.removeItem(LEGACY_MPC_SESSION_KEY)
    } catch {
        // Ignore storage quota errors
    }
}

export function clearMpcSession(): void {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.removeItem(MPC_SESSION_KEY)
        window.localStorage.removeItem(LEGACY_MPC_SESSION_KEY)
    } catch {
        // Ignore
    }
}

// ── Dynamic QRIS Generator (Méra Selfstudio) ────────────────────────────────
function crc16(data: string): string {
    let crc = 0xffff
    for (let i = 0; i < data.length; i++) {
        crc ^= data.charCodeAt(i) << 8
        for (let j = 0; j < 8; j++) {
            if ((crc & 0x8000) > 0) {
                crc = (crc << 1) ^ 0x1021
            } else {
                crc = crc << 1
            }
        }
        crc &= 0xffff
    }
    return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function generateMpcDynamicQRIS(amount: number): string {
    const REAL_STATIC =
        '00020101021126690021ID.CO.BANKMANDIRI.WWW01189360000801777298280211717772982880303UMI51440014ID.CO.QRIS.WWW0215ID10253901525400303UMI5204274153033605802ID5915Mera Selfstudio6015Mojokerto (Kab)61056136362070703A0163042FA3'
    let base = REAL_STATIC.slice(0, -8)
    base = base.replace('010211', '010212')

    const amountStr = Math.round(amount).toString()
    const amountLen = amountStr.length.toString().padStart(2, '0')
    const amountField = `54${amountLen}${amountStr}`

    const idx = base.indexOf('5802ID')
    if (idx !== -1) {
        base = base.slice(0, idx) + amountField + base.slice(idx)
    } else {
        base += amountField
    }

    base += '6304'
    return base + crc16(base)
}

// ── Client-Side Avatar Image Compression ────────────────────────────────────
/**
 * Compresses an image file in the browser WITHOUT cropping (preserves original
 * aspect ratio, scales longest edge to maxSize, default 1200px, quality 0.85)
 * so the full photo stays intact for zooming/panning on the 4R card printer.
 */
export async function compressAvatarImage(
    file: File,
    maxSize = 1200,
    quality = 0.85,
): Promise<{ blob: Blob; previewUrl: string }> {
    const objectUrl = URL.createObjectURL(file)
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image()
            el.onload = () => resolve(el)
            el.onerror = () => reject(new Error('Gagal membaca file gambar.'))
            el.src = objectUrl
        })

        const srcW = img.naturalWidth || img.width
        const srcH = img.naturalHeight || img.height
        const scale = Math.min(1, maxSize / Math.max(srcW, srcH))
        const targetW = Math.max(1, Math.round(srcW * scale))
        const targetH = Math.max(1, Math.round(srcH * scale))

        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
            throw new Error('Browser tidak mendukung kompresi gambar.')
        }

        ctx.fillStyle = '#FAF8F5'
        ctx.fillRect(0, 0, targetW, targetH)
        ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, targetW, targetH)

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                b => (b ? resolve(b) : reject(new Error('Gagal mengompres foto profil.'))),
                'image/jpeg',
                quality,
            )
        })

        const previewUrl = URL.createObjectURL(blob)
        return { blob, previewUrl }
    } finally {
        URL.revokeObjectURL(objectUrl)
    }
}

// ── FreeKasir Receipt OCR Parser ────────────────────────────────────────────
export interface ParsedReceiptResult {
    rawText: string
    hasMeraKeyword: boolean
    dateMatchesToday: boolean
    detectedReceiptNumber: string | null
    detectedTotal: number
    receiptDate: string
    dayType: MpcDayType
    calculatedStamps: 0 | 1 | 2
    ocrStatus: MpcOcrStatus
    warnings: string[]
}

const MONTH_MAP: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', mei: '05', may: '05',
    jun: '06', jul: '07', agu: '08', agt: '08', aug: '08', sep: '09',
    okt: '10', oct: '10', nov: '11', des: '12', dec: '12',
}

function parseRupiahNumber(raw: string): number {
    // Strip currency prefix and whitespace
    const cleaned = raw.replace(/[^0-9.,]/g, '')
    if (!cleaned) return 0
    // Handle Indonesian thousands separators (e.g. 55.000 or 55,000) and optional .00 decimal
    const withoutCents = cleaned.replace(/[.,]\d{2}$/, '')
    const digitsOnly = withoutCents.replace(/[.,]/g, '')
    const n = Number(digitsOnly)
    return Number.isFinite(n) ? n : 0
}

export function parseFreeKasirReceipt(rawText: string, todayWib = getWibTodayString()): ParsedReceiptResult {
    const normalized = rawText.replace(/\r/g, '\n')
    const upper = normalized.toUpperCase()
    const lines = normalized
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean)

    // 1. Keyword check: MERA / HAUSE
    const hasMeraKeyword = /\b(MERA|M[EÉ]RA|HAUSE|HOUSE)\b/i.test(upper)

    // 2. Date matching against todayWib (YYYY-MM-DD)
    const [ty, tm, td] = todayWib.split('-')
    const tdNum = String(Number(td))
    const tmNum = String(Number(tm))
    const tyShort = ty.slice(-2)

    let dateMatchesToday = false
    // Pattern A: DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
    const numericDateMatches = normalized.matchAll(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/g)
    for (const m of numericDateMatches) {
        const p1 = String(Number(m[1]))
        const p2 = String(Number(m[2]))
        const p3 = m[3]
        const yearMatches = p3 === ty || p3 === tyShort
        if (yearMatches && ((p1 === tdNum && p2 === tmNum) || (p1 === tmNum && p2 === tdNum))) {
            dateMatchesToday = true
            break
        }
    }
    // Pattern B: YYYY-MM-DD or YYYY/MM/DD
    if (!dateMatchesToday && new RegExp(`${ty}[/\\-.]0?${tmNum}[/\\-.]0?${tdNum}`).test(normalized)) {
        dateMatchesToday = true
    }
    // Pattern C: DD MMM YYYY (e.g. 10 Des 2026)
    if (!dateMatchesToday) {
        const textDateMatches = normalized.matchAll(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{2,4})/g)
        for (const m of textDateMatches) {
            const dStr = String(Number(m[1]))
            const monKey = m[2].slice(0, 3).toLowerCase()
            const monNum = MONTH_MAP[monKey]
            const yStr = m[3]
            if (monNum && dStr === tdNum && Number(monNum) === Number(tm) && (yStr === ty || yStr === tyShort)) {
                dateMatchesToday = true
                break
            }
        }
    }

    // 3. Receipt number extraction
    let detectedReceiptNumber: string | null = null
    const receiptPatterns = [
        /(?:NO\.?\s*(?:STRUK|NOTA|TRX|ORDER|INV|RECEIPT)?|STRUK|TRX|INV|ORDER)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{3,24})/i,
        /#\s*([A-Z0-9][A-Z0-9\-]{3,20})/i,
    ]
    for (const pattern of receiptPatterns) {
        const match = normalized.match(pattern)
        if (match && match[1]) {
            const candidate = match[1].trim().toUpperCase()
            // Avoid matching pure dates or short noise
            if (candidate.length >= 4 && !/^\d{2}[/-]\d{2}[/-]\d{2,4}$/.test(candidate)) {
                detectedReceiptNumber = candidate
                break
            }
        }
    }

    // 4. Total amount extraction
    let detectedTotal = 0
    for (const line of lines) {
        if (/(?:GRAND\s*TOTAL|TOTAL\s*BAYAR|TOTAL\s*BELANJA|^TOTAL\b|\bTOTAL\b)/i.test(line) && !/SUB\s*TOTAL/i.test(line)) {
            const nums = line.match(/(?:RP\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})/gi)
            if (nums && nums.length > 0) {
                const parsed = parseRupiahNumber(nums[nums.length - 1])
                if (parsed >= 5_000 && parsed <= 10_000_000) {
                    detectedTotal = Math.max(detectedTotal, parsed)
                }
            }
        }
    }
    // Fallback: look for SUBTOTAL or BAYAR / TUNAI / QRIS lines
    if (detectedTotal === 0) {
        for (const line of lines) {
            if (/(?:SUB\s*TOTAL|BAYAR|QRIS|TUNAI|CASH)/i.test(line)) {
                const nums = line.match(/(?:RP\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})/gi)
                if (nums && nums.length > 0) {
                    const parsed = parseRupiahNumber(nums[nums.length - 1])
                    if (parsed >= 5_000 && parsed <= 10_000_000) {
                        detectedTotal = Math.max(detectedTotal, parsed)
                    }
                }
            }
        }
    }

    const warnings: string[] = []
    if (!hasMeraKeyword) warnings.push('Kata kunci "MERA" / "HAUSE" tidak terbaca jelas')
    if (!dateMatchesToday) warnings.push(`Tanggal struk belum terkonfirmasi cocok dengan hari ini (${todayWib})`)
    if (detectedTotal === 0) warnings.push('Nominal TOTAL belanja belum terbaca otomatis')
    if (detectedTotal > 0 && detectedTotal < 50_000) {
        warnings.push('Total terbaca di bawah Rp 50.000 (syarat min. Rp 50.000 untuk +1 Stamp, min. Rp 150.000 untuk +2 Stamp)')
    }
    if (!detectedReceiptNumber) warnings.push('Nomor struk tidak terbaca jelas')

    const dayType = getHauseDayType(todayWib)
    const calculatedStamps = calculateHauseStamps(dayType, detectedTotal)
    const ocrStatus: MpcOcrStatus =
        hasMeraKeyword && dateMatchesToday && detectedTotal >= 50_000 ? 'verified' : 'manual_review'

    return {
        rawText,
        hasMeraKeyword,
        dateMatchesToday,
        detectedReceiptNumber,
        detectedTotal,
        receiptDate: todayWib,
        dayType,
        calculatedStamps,
        ocrStatus,
        warnings,
    }
}
