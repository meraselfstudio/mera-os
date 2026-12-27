import Tesseract from 'tesseract.js'

export const HAUSE_EXPENSE_CATEGORIES = [
  'Bahan Baku',
  'Operasional',
  'Equipment',
  'Listrik',
  'Jasa',
  'Marketing',
  'Staffmeal',
] as const

export type HauseExpenseCategory = (typeof HAUSE_EXPENSE_CATEGORIES)[number]

export interface OcrParsedItem {
  id: string
  name: string
  amount: number
  category: HauseExpenseCategory
  selected: boolean
}

export interface OcrReceiptResult {
  rawText: string
  merchant: string
  date: string | null
  total: number
  items: OcrParsedItem[]
  engine?: 'gemini' | 'tesseract'
  paymentMethod?: 'CASH' | 'QRIS'
}

export function guessExpenseCategory(text: string): HauseExpenseCategory {
  const s = text.toLowerCase()
  if (/(listrik|pln|token|pdam|wifi|internet|indihome)/.test(s)) return 'Listrik'
  if (/(mixer|regulator|kompor|blender|timbangan|lap |microfiber|vas|gelas|sendok|piring|wajan|alat|mesin|tamper|pitcher|shaker|botol|gunting|pisau)/.test(s)) {
    return 'Equipment'
  }
  if (/(trashbag|plastik|tisu|tissue|sabun|sunlight|pel|sapu|kertas|struk|thermal|sedotan|cup|lid|kantong|kresek|gas|lpg|galon|parkir|bensin)/.test(s)) {
    return 'Operasional'
  }
  if (/(iklan|ads|promo|banner|spanduk|desain|cetak|flyer|stiker|packaging|endorse)/.test(s)) return 'Marketing'
  if (/(makan|nasi|ayam geprek|bakso|mie|staff|kru|minum kru|meal|warteg)/.test(s)) return 'Staffmeal'
  if (/(servis|service|tukang|kurir|ongkir|gosend|grab|ojek|jasa|laundry|cuci)/.test(s)) return 'Jasa'
  return 'Bahan Baku'
}

/** Preprocess image on an offscreen canvas (resize + grayscale + contrast) for cleaner receipt OCR */
async function preprocessReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const maxDim = 1500
        let w = img.naturalWidth || img.width
        let h = img.naturalHeight || img.height
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h)
          w = Math.round(w * scale)
          h = Math.round(h * scale)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          URL.revokeObjectURL(url)
          reject(new Error('Canvas context unavailable'))
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        const imgData = ctx.getImageData(0, 0, w, h)
        const data = imgData.data
        // Grayscale + gentle contrast boost
        const contrast = 1.35
        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
          const boosted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128))
          data[i] = boosted
          data[i + 1] = boosted
          data[i + 2] = boosted
        }
        ctx.putImageData(imgData, 0, 0)
        URL.revokeObjectURL(url)
        resolve(canvas.toDataURL('image/jpeg', 0.9))
      } catch (e) {
        URL.revokeObjectURL(url)
        reject(e)
      }
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

function parseIndonesianAmount(raw: string): number {
  const cleaned = raw.replace(/[Rr][Pp]\.?/g, '').replace(/\s+/g, '').trim()
  // Strip trailing ,00 or .00 decimals
  const noDec = cleaned.replace(/[.,]00$/, '')
  const digits = noDec.replace(/[.,]/g, '')
  const n = parseInt(digits, 10)
  return Number.isFinite(n) ? n : 0
}

function extractDate(text: string): string | null {
  // YYYY-MM-DD
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  }
  // DD/MM/YYYY or DD-MM-YY
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/)
  if (m) {
    const day = parseInt(m[1], 10)
    const mon = parseInt(m[2], 10)
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3]
    if (day >= 1 && day <= 31 && mon >= 1 && mon <= 12) {
      return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }
  return null
}

const NOISE_LINE_RE =
  /\b(total|subtotal|sub total|grand total|tunai|cash|qris|kembali|kembalian|change|bayar|dibayar|ppn|pajak|tax|diskon|disc|hemat|potongan|voucher|poin|member|kasir|cashier|terima kasih|thank you|npwp|telp|wa |jl\.|jalan|no\.|nota|struk|invoice|tanggal|tgl|waktu|jam|item|qty|harga)\b/i

const TOTAL_LINE_RE = /\b(grand\s*total|total\s*belanja|total\s*bayar|total\s*harga|jumlah\s*bayar|harga\s*jual|total)\b/i

export function parseIndonesianReceiptText(rawText: string): OcrReceiptResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2)

  // Merchant: first readable line with mostly letters
  const merchant =
    lines.find((l) => /[a-zA-Z]{3,}/.test(l) && !/^\d/.test(l) && !NOISE_LINE_RE.test(l)) ||
    'Struk Belanja'

  const date = extractDate(rawText)

  let detectedTotal = 0
  const items: OcrParsedItem[] = []

  // Amount pattern at end of line: e.g., 19.500 | 97,950 | Rp 41.500 | 140000
  const endAmtRe = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})(?:[.,]00)?\s*$/i

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]
    const match = line.match(endAmtRe)
    if (!match) continue

    const amount = parseIndonesianAmount(match[1])
    // Ignore tiny numbers (< 500) or absurdly huge numbers (> 50,000,000, e.g. barcode/phone)
    if (amount < 500 || amount > 50_000_000) continue

    if (TOTAL_LINE_RE.test(line) && !/subtotal/i.test(line)) {
      if (amount >= detectedTotal) detectedTotal = amount
      continue
    }

    if (NOISE_LINE_RE.test(line)) continue

    // Extract item name before the amount (strip trailing qty/unit price patterns like "2 x 10.000")
    let name = line
      .slice(0, match.index)
      .replace(/\b\d+\s*[xX*]\s*[\d.,]+\s*$/, '')
      .replace(/^[\d.)\-•]+\s*/, '')
      .replace(/[|:=\-_]+$/g, '')
      .trim()

    // If the name is empty/numeric (common in Indomaret/Alfamart where item name is on the previous line)
    if (name.length < 2 || !/[a-zA-Z]{2,}/.test(name)) {
      const prev = idx > 0 ? lines[idx - 1] : ''
      if (prev && /[a-zA-Z]{2,}/.test(prev) && !endAmtRe.test(prev) && !NOISE_LINE_RE.test(prev)) {
        name = prev.replace(/^[\d.)\-•]+\s*/, '').trim()
      }
    }

    if (name.length < 2 || !/[a-zA-Z]{2,}/.test(name)) continue

    items.push({
      id: `ocr-${idx}-${Date.now()}`,
      name: name.slice(0, 80),
      amount,
      category: guessExpenseCategory(name),
      selected: true,
    })
  }

  const itemsSum = items.reduce((s, it) => s + it.amount, 0)
  const finalTotal = detectedTotal || itemsSum

  return {
    rawText,
    merchant: merchant.slice(0, 60),
    date,
    total: finalTotal,
    items,
  }
}

/** Resize full-color receipt image to clean JPEG base64 for Gemini Vision AI */
async function prepareColorBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const maxDim = 1400
        let w = img.naturalWidth || img.width
        let h = img.naturalHeight || img.height
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h)
          w = Math.round(w * scale)
          h = Math.round(h * scale)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas unavailable')
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
        URL.revokeObjectURL(url)
        resolve({ base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' })
      } catch (e) {
        URL.revokeObjectURL(url)
        reject(e)
      }
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

export async function scanReceiptImage(
  file: File,
  onProgress?: (pct: number) => void
): Promise<OcrReceiptResult> {
  onProgress?.(12)

  // 1) Primary Engine: Gemini 2.5 Flash Vision AI (handles handwritten, crumpled, minimarket & e-wallet receipts)
  try {
    const { base64, mimeType } = await prepareColorBase64(file)
    onProgress?.(35)
    const resp = await fetch('/api/hause-receipt-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
    })
    if (resp.ok) {
      const data = await resp.json()
      if (data?.ok && (Array.isArray(data.items) && data.items.length > 0 || data.total > 0)) {
        onProgress?.(100)
        const now = Date.now()
        return {
          rawText: '',
          merchant: data.merchant || 'Struk Belanja',
          date: data.date || null,
          total: Number(data.total) || 0,
          paymentMethod: data.payment_method === 'QRIS' ? 'QRIS' : 'CASH',
          engine: 'gemini',
          items: (data.items || []).map((it: any, idx: number) => ({
            id: `ai-${idx}-${now}`,
            name: String(it.name || '').trim(),
            amount: Math.round(Number(it.amount) || 0),
            category: HAUSE_EXPENSE_CATEGORIES.includes(it.category)
              ? it.category
              : guessExpenseCategory(String(it.name || '')),
            selected: true,
          })),
        }
      }
    }
  } catch {
    // Seamless fallback to local OCR below
  }

  // 2) Fallback Engine: On-device Tesseract OCR (works offline / without API key)
  onProgress?.(20)
  const processedDataUrl = await preprocessReceiptImage(file)
  onProgress?.(35)

  const result = await Tesseract.recognize(processedDataUrl, 'ind+eng', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(35 + Math.round(m.progress * 60))
      }
    },
  })

  onProgress?.(98)
  const parsed = parseIndonesianReceiptText(result.data.text || '')
  onProgress?.(100)
  return { ...parsed, engine: 'tesseract' }
}
