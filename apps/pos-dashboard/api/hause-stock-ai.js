// Vercel Serverless AI Vision Endpoint for Stock Opname / Restok Photo Input
// Powered by Gemini 3.5 Flash Vision: visually understands photos (shelves, fridges, bottles,
// handwritten notes, WA chats, receipts) and explains findings against current DB stock.

const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite']

async function callGeminiVision(apiKey, prompt, mimeType, imageBase64) {
  let lastStatus = 0
  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
    const upstream = await fetch(url, {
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
          temperature: 0.2,
        },
      }),
    })
    if (upstream.ok) {
      const json = await upstream.json()
      return { ok: true, model, json }
    }
    lastStatus = upstream.status
  }
  return { ok: false, status: lastStatus }
}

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
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const { imageBase64, mimeType = 'image/jpeg', catalog = [], mode = 'RESTOCK' } = body
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' })

    const catalogText = catalog
      .slice(0, 200)
      .map(
        (c) =>
          `${c.id} | ${c.name} | unit:${c.unit} | pack:${c.pack_size || 1} | stok_db:${c.current_stock ?? 0} | min:${c.minimum_stock ?? 10}`
      )
      .join('\n')

    const modeHint =
      mode === 'OPNAME'
        ? 'MODE: STOCK OPNAME — hitung SISA stok fisik saat ini dari foto, lalu bandingkan dengan stok_db (termasuk item yang habis/kosong = 0 atau botol setengah penuh).'
        : 'MODE: RESTOK / BELANJA MASUK — hitung jumlah barang BARU yang masuk dari foto barang/struk, lalu jelaskan penambahannya terhadap stok_db.'

    const prompt = `Kamu adalah AI Vision inventory expert untuk cafe Méra Hause di Indonesia.
Tugasmu: LIHAT & PAHAMI isi foto secara visual (bukan sekadar OCR teks), lalu JELASKAN apa yang ada di foto dan cocokkan dengan data stok yang ada di database.

${modeHint}

Kamu harus mampu memahami SEMUA jenis foto:
1. **Foto fisik bahan di rak / kulkas / meja bar / gudang**:
   - Kenali barang dari bentuk, kemasan, warna, merek, label (meski miring/terpotong/agak buram).
   - Hitung jumlah botol/karton/bungkus/slop secara visual.
   - Pada mode OPNAME, estimasi level isi botol/wadah transparan (mis. penuh = 1× pack, setengah = 0.5× pack, seperempat = 0.25× pack, hampir habis = 0.2× pack).
2. **Catatan tulis tangan / papan tulis / screenshot chat WA**:
   - Pahami singkatan kru & bahasa santai ("uht 3", "bs stgh", "es abis", "gula 1/2", "cup 14 2 slop", "tinggal dikit").
3. **Struk belanja minimarket / supplier / screenshot Shopee / Tokopedia / GrabMart**:
   - Terjemahkan singkatan struk ("DMD UHT FC 1L", "FF SKM", "BBD MENTEGA") dan abaikan harga/total/barcode, ambil QTY lalu konversi ke satuan master (kg→gr ×1000, L→ml ×1000, kemasan×pack).

Daftar master bahan & stok saat ini di database Méra Hause (id | nama | unit | pack | stok_db | min):
${catalogText}

OUTPUT YANG DIHARAPKAN:
1. "summary": Judul singkat 1 baris tentang isi foto (mis. "Foto kulkas bar · 4 bahan terdeteksi" atau "Struk belanja Superindo · 5 bahan").
2. "analysis": Penjelasan natural 2–3 kalimat dalam Bahasa Indonesia yang menjelaskan:
   - Apa saja yang terlihat di foto,
   - Perbandingannya dengan stok di database (stok_db) dan apakah ada bahan yang menipis (<= min) atau selisih jauh.
3. "items": Daftar bahan yang terdeteksi dari foto, dicocokkan ke "ingredient_id" paling tepat dari daftar master (kosongkan "" jika tidak ada di master, tapi tetap tampilkan agar user bisa pilih manual).
   - Setiap item WAJIB punya "interpretation" singkat yang menjelaskan hasil pengamatan + perbandingan dengan stok_db (mis. "Terlihat 3 karton (3.000 ml) · DB: 1.000 ml (+2.000 ml)" atau "Sisa ~1/2 botol (375 ml) · DB: 750 ml").

Kembalikan HANYA JSON valid:
{
  "summary": "Ringkasan 1 baris",
  "analysis": "Penjelasan 2-3 kalimat tentang isi foto dibanding stok database.",
  "items": [
    {
      "ingredient_id": "id-dari-master-atau-kosong",
      "detected_name": "nama/obyek yang terlihat di foto",
      "packs": 1,
      "quantity": 1000,
      "unit": "ml",
      "confidence": "high",
      "interpretation": "Penjelasan singkat pengamatan vs stok DB"
    }
  ]
}`

    const result = await callGeminiVision(apiKey, prompt, mimeType, imageBase64)
    if (!result.ok) {
      return res.status(200).json({ ok: false, fallback: true, reason: `GEMINI_HTTP_${result.status}` })
    }

    const rawText = result.json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const parsed = JSON.parse(rawText)
    const allowZero = mode === 'OPNAME'

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map((it) => {
            const q = Number(it?.quantity)
            const validQty = Number.isFinite(q) ? Math.max(0, Math.round(q * 100) / 100) : 0
            return {
              ingredient_id: typeof it?.ingredient_id === 'string' ? it.ingredient_id.trim() : '',
              detected_name: String(it?.detected_name || '').trim().slice(0, 80),
              packs: Number(it?.packs) || 0,
              quantity: validQty,
              unit: String(it?.unit || '').trim(),
              confidence: ['high', 'medium', 'low'].includes(it?.confidence) ? it.confidence : 'medium',
              interpretation: String(it?.interpretation || '').trim().slice(0, 120),
            }
          })
          .filter((it) => it.detected_name && (allowZero ? it.quantity >= 0 : it.quantity > 0))
      : []

    return res.status(200).json({
      ok: true,
      engine: 'gemini',
      model: result.model,
      summary: String(parsed.summary || '').trim().slice(0, 100),
      analysis: String(parsed.analysis || '').trim().slice(0, 500),
      items,
    })
  } catch (err) {
    return res.status(200).json({ ok: false, fallback: true, reason: err?.message || 'AI_ERROR' })
  }
}
