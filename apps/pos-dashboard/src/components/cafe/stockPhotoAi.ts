import Tesseract from 'tesseract.js'
import { HAUSE_MASTER_INGREDIENTS } from './hauseRecipesData'

export interface StockIngredientLite {
  id: string
  name: string
  unit: string
  current_stock: number
  minimum_stock?: number
}

export interface AiDetectedStockItem {
  key: string
  ingredientId: string
  detectedName: string
  quantity: number
  unit: string
  selected: boolean
  confidence: 'high' | 'medium' | 'low'
  interpretation?: string
}

export interface StockPhotoAiResult {
  engine: 'gemini' | 'ocr'
  summary?: string
  analysis?: string
  items: AiDetectedStockItem[]
}

const masterPackById = new Map(HAUSE_MASTER_INGREDIENTS.map((m) => [m.id, m.pack_size || 1]))

const STOP_WORDS = new Set([
  'pcs', 'pack', 'pak', 'btl', 'botol', 'box', 'dus', 'karton', 'kg', 'gr', 'gram', 'g',
  'ml', 'ltr', 'liter', 'l', 'slice', 'butir', 'bks', 'bungkus', 'sachet', 'sct', 'kaleng',
  'slop', 'roll', 'bag', 'kantong', 'rp', 'idr', 'dan', 'atau', 'yang', 'sisa', 'tinggal',
  'stok', 'stock', 'beli', 'total', 'qty', 'bar', 'kitchen', 'cake', 'cafe', 'hause', 'mera',
  'habis', 'kosong', 'dikit', 'sedikit', 'setengah', 'stgh', 'seperempat', 'penuh', 'full',
])

const ALIAS_MAP: Record<string, string[]> = {
  'es batu': ['icetube', 'ice tube', 'es kristal', 'es batu', 'kristal', 'es'],
  'susu uht': ['uht', 'dmd', 'diamond', 'susu uht', 'fresh milk', 'greenfields', 'ultra milk', 'susu'],
  'susu evaporasi': ['evap', 'evaporasi', 'evaporated', 'f&n', 'fn', 'carnation', 'sunbay'],
  'susu kental manis': ['skm', 'kental manis', 'frisian flag', 'ff', 'omela', 'indomilk'],
  'whipping cream': ['whipping', 'whip cream', 'whip', 'anchor whip', 'richs'],
  'cream cheese': ['cream cheese', 'anchor cream', 'philadelphia', 'cc'],
  'saus sambal': ['saus sambal', 'delmonte', 'saos sambal', 'abc sambal', 'sambal'],
  'saus tomat': ['saus tomat', 'saos tomat'],
  'mayo': ['mayo', 'mayonaise', 'mayonnaise', 'maestro'],
  'keju mozarella': ['mozarella', 'mozzarella', 'mozza', 'moza'],
  'keju cheddar': ['cheddar', 'kraft', 'prochiz', 'meg cheddar'],
  'butter unsalted': ['butter', 'bbd', 'arla', 'blueband', 'mentega', 'unsalted', 'anchor butter'],
  'gula': ['gula pasir', 'gula', 'rose brand', 'gulaku', 'sugar'],
  'palm sugar': ['palm sugar', 'gula aren', 'aren', 'pigo'],
  'air cleo': ['cleo', 'galon', 'air mineral'],
  'dried parsley': ['parsley', 'koepoe parsley'],
  'french fries': ['french fries', 'kentang goreng', 'kentang', 'shoestring'],
  'kopi espresso': ['espresso', 'beans', 'biji kopi', 'kopi', 'arabica', 'robusta'],
  'matcha powder': ['matcha', 'greentea', 'green tea', 'gt'],
  'chocolate powder': ['coklat', 'cokelat', 'choco', 'chocolate', 'mili'],
  'cocoa powder': ['cocoa', 'van houten'],
  'butterscotch': ['bs', 'butterscotch'],
  'caramel': ['caramel', 'karamel'],
  'hazelnut': ['hazelnut', 'hazel'],
  'vanilla': ['vanilla', 'vanila'],
  'cup 14oz': ['cup 14', 'gelas 14', '14oz', '14 oz'],
  'cup 16oz': ['cup 16', 'gelas 16', '16oz', '16 oz'],
  'sedotan': ['sedotan', 'straw'],
}

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(s: string): string[] {
  return norm(s)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t))
}

function fuzzyMatchIngredient(
  detected: string,
  catalog: StockIngredientLite[]
): { item: StockIngredientLite | null; score: number } {
  const q = norm(detected)
  if (!q || q.length < 2) return { item: null, score: 0 }

  const qTokens = tokenize(q)
  if (qTokens.length === 0) return { item: null, score: 0 }

  // Expand colloquial & receipt abbreviations
  const expanded = new Set<string>(qTokens)
  for (const [canon, aliases] of Object.entries(ALIAS_MAP)) {
    const matchedAlias = aliases.some((a) => {
      if (a.length <= 2) return qTokens.includes(a)
      return q.includes(a)
    })
    if (matchedAlias) {
      tokenize(canon).forEach((t) => expanded.add(t))
    }
  }

  let best: StockIngredientLite | null = null
  let bestScore = 0

  for (const c of catalog) {
    const rawName = norm(c.name)
    const coreName = norm(c.name.replace(/\([^)]*\)/g, ' '))
    if (coreName === q || rawName === q) return { item: c, score: 1 }

    if (q.length >= 3 && (coreName.includes(q) && q.length / Math.max(coreName.length, 1) >= 0.45)) {
      const s = 0.88
      if (s > bestScore) {
        bestScore = s
        best = c
      }
      continue
    }

    const coreTokens = tokenize(coreName)
    const allTokens = tokenize(rawName)
    if (allTokens.length === 0) continue

    let matchedWeight = 0
    for (const t of expanded) {
      if (coreTokens.includes(t)) {
        matchedWeight += 1.0
      } else if (allTokens.includes(t)) {
        matchedWeight += 0.85
      } else if (t.length >= 4 && allTokens.some((ct) => ct.length >= 4 && (ct.startsWith(t) || t.startsWith(ct)))) {
        matchedWeight += 0.65
      }
    }

    const denom = Math.max(qTokens.length, 1) + Math.max(coreTokens.length, 1)
    const score = (2 * matchedWeight) / denom
    if (score > bestScore) {
      bestScore = score
      best = c
    }
  }

  return bestScore >= 0.45 ? { item: best, score: bestScore } : { item: null, score: 0 }
}

async function fileToCompressedBase64(file: File): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const maxDim = 1600
        let w = img.naturalWidth || img.width
        let h = img.naturalHeight || img.height
        if (w > maxDim || h > maxDim) {
          const sc = maxDim / Math.max(w, h)
          w = Math.round(w * sc)
          h = Math.round(h * sc)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas unavailable')
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88)
        const base64 = dataUrl.split(',')[1] || ''
        URL.revokeObjectURL(url)
        resolve({ base64, dataUrl })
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

export async function analyzeStockPhoto(
  file: File,
  catalog: StockIngredientLite[],
  onProgress?: (pct: number) => void,
  mode: 'RESTOCK' | 'OPNAME' = 'RESTOCK'
): Promise<StockPhotoAiResult> {
  onProgress?.(10)
  const { base64, dataUrl } = await fileToCompressedBase64(file)
  onProgress?.(25)

  // 1. Primary: Gemini 2.5 Flash Vision multi-format interpreter
  try {
    const res = await fetch('/api/hause-stock-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: base64,
        mimeType: 'image/jpeg',
        mode,
        catalog: catalog.map((c) => ({
          id: c.id,
          name: c.name,
          unit: c.unit,
          pack_size: masterPackById.get(c.id) || 1,
          current_stock: c.current_stock ?? 0,
          minimum_stock: c.minimum_stock ?? 10,
        })),
      }),
    })
    if (res.ok) {
      const json = await res.json()
      if (json.ok && Array.isArray(json.items)) {
        onProgress?.(100)
        const byId = new Map(catalog.map((c) => [c.id, c]))
        const mapped: AiDetectedStockItem[] = json.items.map((it: any, idx: number) => {
          const direct = it.ingredient_id ? byId.get(it.ingredient_id) : null
          const fuzzy = direct ? null : fuzzyMatchIngredient(it.detected_name || '', catalog).item
          const matched = direct || fuzzy
          const pack = matched ? masterPackById.get(matched.id) || 1 : 1
          const hasExplicitZero = mode === 'OPNAME' && Number(it.quantity) === 0
          const rawQty = hasExplicitZero ? 0 : Number(it.quantity) || (Number(it.packs) || 1) * pack
          const qty = Math.round(rawQty * 100) / 100
          return {
            key: `ai-${idx}-${Date.now()}`,
            ingredientId: matched?.id || '',
            detectedName: it.detected_name || matched?.name || 'Item',
            quantity: qty,
            unit: matched?.unit || it.unit || 'pcs',
            selected: Boolean(matched),
            confidence: direct
              ? (it.confidence === 'low' ? 'medium' : 'high')
              : matched
              ? 'medium'
              : 'low',
            interpretation: it.interpretation || undefined,
          }
        })
        if (mapped.length > 0 || json.analysis) {
          return {
            engine: 'gemini',
            summary: json.summary || undefined,
            analysis: json.analysis || undefined,
            items: mapped,
          }
        }
      }
    }
  } catch {
    // Fall through to on-device OCR interpreter
  }

  // 2. Fallback: On-device OCR + Smart Indonesian Cafe Interpreter
  onProgress?.(35)
  const ocr = await Tesseract.recognize(dataUrl, 'ind+eng', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(35 + Math.round(m.progress * 60))
      }
    },
  })

  // Split by newlines AND commas (so WhatsApp-style "uht 2, es batu habis, gula 1kg" is parsed cleanly!)
  const rawSegments = (ocr.data.text || '')
    .split(/[\r\n,;]+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2)

  const seenIds = new Set<string>()
  const detected: AiDetectedStockItem[] = []

  for (let i = 0; i < rawSegments.length; i++) {
    const line = rawSegments[i]
    if (
      /\b(total|subtotal|sub total|tunai|cash|qris|kembali|kembalian|ppn|tax|diskon|discount|terima kasih|kasir|struk|nota|jl\.|jalan|telp|npwp|tanggal)\b/i.test(
        line
      )
    ) {
      continue
    }

    // Strip prices (Rp 19.500, 19.500), barcodes (6+ digits), and date/time patterns
    const withoutMoney = line
      .replace(/\b(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?\b/gi, ' ')
      .replace(/\b\d{6,}\b/g, ' ')
      .replace(/\b\d{1,2}[:/-]\d{1,2}(?:[:/-]\d{2,4})?\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    const isEmptyWord = /\b(habis|kosong|abis)\b/i.test(withoutMoney)
    const isHalfWord = /\b(1\s*\/\s*2|setengah|stgh)\b/i.test(withoutMoney)
    const isQuarterWord = /\b(1\s*\/\s*4|seperempat)\b/i.test(withoutMoney)
    const isLittleWord = /\b(dikit|sedikit|hampir habis)\b/i.test(withoutMoney)

    const explicitUnitMatch = withoutMoney.match(
      /\b(\d+(?:[.,]\d+)?)\s*(kg|gr|gram|g|ml|l|liter|ltr|pcs|pack|pak|btl|botol|box|dus|slop|roll|bag|slice|butir|bks)\b/i
    )
    const multiplierMatch = withoutMoney.match(/(?:\b(\d+(?:[.,]\d+)?)\s*[xX*]\b|\b[xX*]\s*(\d+(?:[.,]\d+)?)\b)/)
    const standaloneNumMatch = withoutMoney.match(/\b(\d+(?:[.,]\d+)?)\b/)

    const cleanName = withoutMoney
      .replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|gr|gram|g|ml|l|liter|ltr|pcs|pack|pak|btl|botol|box|dus|slop|roll|bag|slice|butir|bks)\b/gi, ' ')
      .replace(/\b\d+(?:[.,]\d+)?\s*[xX*]\b|\b[xX*]\s*\d+(?:[.,]\d+)?\b/g, ' ')
      .replace(/\b(?:1\s*\/\s*2|1\s*\/\s*4)\b/g, ' ')
      .replace(/\b\d+(?:[.,]\d+)?\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    const { item, score } = fuzzyMatchIngredient(cleanName, catalog)
    if (!item || seenIds.has(item.id)) continue
    seenIds.add(item.id)

    const packSize = masterPackById.get(item.id) || 1
    let qty = packSize
    let note = `Default 1 pack (${packSize} ${item.unit})`

    if (mode === 'OPNAME' && isEmptyWord) {
      qty = 0
      note = 'Terbaca habis/kosong → 0'
    } else if (isHalfWord) {
      qty = Math.round(0.5 * packSize * 100) / 100
      note = `Setengah kemasan (0.5 × ${packSize} ${item.unit})`
    } else if (isQuarterWord) {
      qty = Math.round(0.25 * packSize * 100) / 100
      note = `Seperempat kemasan (0.25 × ${packSize} ${item.unit})`
    } else if (isLittleWord) {
      qty = Math.round(0.2 * packSize * 100) / 100
      note = `Estimasi tinggal sedikit (~20%)`
    } else if (explicitUnitMatch) {
      const n = parseFloat(explicitUnitMatch[1].replace(',', '.'))
      const u = explicitUnitMatch[2].toLowerCase()
      if (n > 0 && n < 10000) {
        if (u === 'kg' && item.unit.toLowerCase().startsWith('g')) {
          qty = n * 1000
          note = `${n} kg → ${qty} ${item.unit}`
        } else if ((u === 'l' || u === 'liter' || u === 'ltr') && item.unit.toLowerCase() === 'ml') {
          qty = n * 1000
          note = `${n} L → ${qty} ${item.unit}`
        } else if (u === 'gr' || u === 'gram' || u === 'g' || u === 'ml') {
          qty = n
          note = `Langsung ${n} ${u}`
        } else if (n <= 50 && packSize > 1) {
          qty = n * packSize
          note = `${n} ${u} × ${packSize} ${item.unit}`
        } else {
          qty = n
          note = `${n} ${u}`
        }
      }
    } else if (multiplierMatch) {
      const n = parseFloat((multiplierMatch[1] || multiplierMatch[2] || '1').replace(',', '.'))
      if (n > 0 && n <= 50) {
        qty = n * packSize
        note = `${n}× kemasan (${packSize} ${item.unit})`
      }
    } else if (standaloneNumMatch) {
      const n = parseFloat(standaloneNumMatch[1].replace(',', '.'))
      if (n === 0 && mode === 'OPNAME') {
        qty = 0
        note = 'Tertulis 0'
      } else if (n > 0 && n <= 30 && packSize > 1) {
        qty = n * packSize
        note = `Tafsirkan ${n} kemasan × ${packSize} ${item.unit}`
      } else if (n > 0 && n < 10000) {
        qty = n
        note = `Tertulis ${n} ${item.unit}`
      }
    }

    detected.push({
      key: `ocr-stk-${i}-${Date.now()}`,
      ingredientId: item.id,
      detectedName: cleanName || item.name,
      quantity: Math.round(qty * 100) / 100,
      unit: item.unit,
      selected: score >= 0.6,
      confidence: score >= 0.8 ? 'high' : score >= 0.6 ? 'medium' : 'low',
      interpretation: note,
    })
  }

  onProgress?.(100)
  return { engine: 'ocr', summary: `OCR lokal (${detected.length} bahan)`, items: detected }
}
