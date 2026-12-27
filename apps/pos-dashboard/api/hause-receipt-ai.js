// Vercel Serverless AI Vision Endpoint for Expenses Receipt OCR
// Uses Gemini 2.5 Flash Vision when GEMINI_API_KEY is configured;
// otherwise returns { ok: false, fallback: true } so client seamlessly uses on-device OCR.

const VALID_CATEGORIES = [
  'Bahan Baku',
  'Operasional',
  'Equipment',
  'Listrik',
  'Jasa',
  'Marketing',
  'Staffmeal',
]

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY
  if (!apiKey) {
    return res.status(200).json({ ok: false, fallback: true, reason: 'NO_GEMINI_KEY' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const { imageBase64, mimeType = 'image/jpeg', categories, context } = body
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' })

    const activeCategories =
      Array.isArray(categories) && categories.length > 0
        ? categories.map((c) => String(c).trim()).filter(Boolean)
        : VALID_CATEGORIES
    const businessContext = typeof context === 'string' && context.trim() ? context.trim() : 'cafe Méra Hause'
    const fallbackCategory = activeCategories[0] || 'Operasional'

    const prompt = `Kamu adalah AI pencatat pengeluaran (accounting OCR) super akurat untuk ${businessContext} di Indonesia.
Analisis foto struk/nota/invoice/bukti transfer ini (bisa struk minimarket, toko bahan/perlengkapan, nota tulis tangan, atau screenshot GoFood/Shopee/Tokopedia/transfer).

Aturan ekstraksi:
1. Baca SEMUA baris item belanja beserta harga total barisnya (dalam Rupiah bulat, tanpa titik/koma, mis. 19500).
   - Jika ada diskon/potongan khusus pada suatu item, gunakan harga bersih setelah diskon.
   - Jangan masukkan baris SUBTOTAL, TOTAL, TUNAI, KEMBALIAN, PPN, atau BIAYA ADM sebagai item terpisah kecuali memang tidak ada rincian item.
2. Pilih kategori yang paling tepat untuk setiap item HANYA dari daftar ini:
   ${activeCategories.join(', ')}
3. Deteksi nama toko/merchant, tanggal (format YYYY-MM-DD, atau null jika tidak terbaca), metode bayar ("CASH" jika tunai/cash, "QRIS" jika QRIS/transfer/debit/e-wallet), dan grand total belanja.

Kembalikan HANYA JSON valid:
{
  "merchant": "Nama Toko",
  "date": "2026-12-26",
  "payment_method": "CASH",
  "total": 45000,
  "items": [
    { "name": "Nama Barang", "amount": 45000, "category": "${fallbackCategory}" }
  ]
}`

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`
    const upstream = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    })

    if (!upstream.ok) {
      return res.status(200).json({ ok: false, fallback: true, reason: `GEMINI_HTTP_${upstream.status}` })
    }

    const json = await upstream.json()
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const parsed = JSON.parse(rawText)

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map((it) => ({
            name: String(it?.name || '').trim().slice(0, 80),
            amount: Math.round(Number(it?.amount) || 0),
            category: activeCategories.includes(it?.category) ? it.category : fallbackCategory,
          }))
          .filter((it) => it.name && it.amount > 0)
      : []

    return res.status(200).json({
      ok: true,
      engine: 'gemini',
      merchant: String(parsed.merchant || 'Struk Belanja').slice(0, 60),
      date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
      payment_method: String(parsed.payment_method || '').toUpperCase() === 'QRIS' ? 'QRIS' : 'CASH',
      total: Math.round(Number(parsed.total) || items.reduce((s, i) => s + i.amount, 0)),
      items,
    })
  } catch (err) {
    return res.status(200).json({ ok: false, fallback: true, reason: err?.message || 'AI_ERROR' })
  }
}
