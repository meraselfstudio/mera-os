import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')
    const appsScriptUrl = env.VITE_APPS_SCRIPT_URL || ''

    return {
        plugins: [
            react(),
            {
                name: 'api-upload-proxy',
                configureServer(server) {
                    server.middlewares.use('/api/upload', async (req, res) => {
                        if (req.method !== 'POST') {
                            res.statusCode = 405
                            return res.end('Method not allowed')
                        }

                        let bodyStr = ''
                        req.on('data', chunk => { bodyStr += chunk })
                        req.on('end', async () => {
                            if (!appsScriptUrl) {
                                res.statusCode = 500
                                res.setHeader('Content-Type', 'application/json')
                                return res.end(JSON.stringify({ ok: false, error: 'VITE_APPS_SCRIPT_URL not configured' }))
                            }

                            try {
                                const response = await fetch(appsScriptUrl, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                                    body: bodyStr,
                                    redirect: 'follow',
                                })

                                const text = await response.text()
                                res.setHeader('Content-Type', 'application/json')
                                res.statusCode = response.ok ? 200 : 502
                                res.end(response.ok ? text : JSON.stringify({ ok: false, error: `Upstream HTTP ${response.status}` }))
                            } catch (e: any) {
                                res.statusCode = 500
                                res.setHeader('Content-Type', 'application/json')
                                res.end(JSON.stringify({ ok: false, error: e.message }))
                            }
                        })
                    })

                    server.middlewares.use('/api/hause-sheet', async (req, res) => {
                        if (req.method === 'POST') {
                            let bodyStr = ''
                            req.on('data', chunk => { bodyStr += chunk })
                            req.on('end', async () => {
                                res.setHeader('Content-Type', 'application/json')
                                try {
                                    const body = JSON.parse(bodyStr || '{}')
                                    const clientWebhook = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : ''
                                    const re = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/
                                    const webhookUrl = env.HAUSE_SHEET_WEBHOOK_URL || (re.test(clientWebhook) ? clientWebhook : '')
                                    if (!webhookUrl) {
                                        res.statusCode = 200
                                        return res.end(JSON.stringify({ ok: false, skipped: true, reason: 'NO_WEBHOOK_URL' }))
                                    }
                                    const upstream = await fetch(webhookUrl, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                                        body: JSON.stringify({ day: body.day, items: body.items }),
                                        redirect: 'follow',
                                    })
                                    const text = await upstream.text()
                                    res.statusCode = upstream.ok ? 200 : 502
                                    res.end(text)
                                } catch (e: any) {
                                    res.statusCode = 500
                                    res.end(JSON.stringify({ ok: false, error: e?.message || 'Sheet sync error' }))
                                }
                            })
                            return
                        }
                        try {
                            const urlObj = new URL(req.url || '/', 'http://localhost')
                            const sheet = (urlObj.searchParams.get('sheet') || 'Finance').trim()
                            const allowed = new Set(['Finance', ...Array.from({ length: 31 }, (_, i) => String(i + 1))])
                            if (!allowed.has(sheet)) {
                                res.statusCode = 400
                                return res.end('Invalid sheet')
                            }
                            const sheetId = env.HAUSE_REKAP_SHEET_ID || '1TdeTBh3cc6kwyBSjlwVFvfTBaWBA5QKpWLoRxQYbRaE'
                            const upstream = await fetch(
                                `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`,
                                { redirect: 'follow' }
                            )
                            const csv = await upstream.text()
                            res.statusCode = upstream.ok ? 200 : 502
                            res.setHeader('Content-Type', 'text/csv; charset=utf-8')
                            res.setHeader('Cache-Control', 'no-store')
                            res.end(csv)
                        } catch (e: any) {
                            res.statusCode = 500
                            res.end(e?.message || 'Sheet fetch error')
                        }
                    })

                    server.middlewares.use('/api/studio-sheet', async (req, res) => {
                        if (req.method !== 'GET') {
                            res.statusCode = 405
                            return res.end('Method not allowed')
                        }
                        try {
                            const urlObj = new URL(req.url || '/', 'http://localhost')
                            const gid = (urlObj.searchParams.get('gid') || '11112026').trim()
                            if (!/^\d+$/.test(gid)) {
                                res.statusCode = 400
                                return res.end('Invalid gid')
                            }
                            const sheetId = env.STUDIO_REKAP_SHEET_ID || '1rKYSFjn6K7vpiVC9WCPal2T8YjUCX5auscJXwKPFxAI'
                            const upstream = await fetch(
                                `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
                                { redirect: 'follow' }
                            )
                            const csv = await upstream.text()
                            res.statusCode = upstream.ok ? 200 : 502
                            res.setHeader('Content-Type', 'text/csv; charset=utf-8')
                            res.setHeader('Cache-Control', 'no-store')
                            res.end(csv)
                        } catch (e: any) {
                            res.statusCode = 500
                            res.end(e?.message || 'Studio sheet fetch error')
                        }
                    })

                    server.middlewares.use('/api/hause-receipt-ai', async (req, res) => {
                        if (req.method !== 'POST') {
                            res.statusCode = 405
                            return res.end('Method not allowed')
                        }
                        const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || ''
                        let bodyStr = ''
                        req.on('data', chunk => { bodyStr += chunk })
                        req.on('end', async () => {
                            res.setHeader('Content-Type', 'application/json')
                            if (!apiKey) {
                                res.statusCode = 200
                                return res.end(JSON.stringify({ ok: false, fallback: true, reason: 'NO_GEMINI_KEY' }))
                            }
                            try {
                                const body = JSON.parse(bodyStr || '{}')
                                const defaultCats = ['Bahan Baku', 'Operasional', 'Equipment', 'Listrik', 'Jasa', 'Marketing', 'Staffmeal']
                                const validCats = Array.isArray(body.categories) && body.categories.length > 0 ? body.categories : defaultCats
                                const bizCtx = typeof body.context === 'string' && body.context.trim() ? body.context.trim() : 'cafe Méra Hause'
                                const prompt = `Kamu adalah AI pencatat pengeluaran ${bizCtx} di Indonesia. Analisis foto struk/nota/bukti transfer ini. Baca semua item belanja dan harga bersihnya (Rupiah bulat), pilih kategori HANYA dari: ${validCats.join(', ')}. Kembalikan HANYA JSON: {"merchant":"Nama Toko","date":"YYYY-MM-DD","payment_method":"CASH|QRIS","total":45000,"items":[{"name":"...","amount":15000,"category":"${validCats[0]}"}]}`
                                const upstream = await fetch(
                                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`,
                                    {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                                        body: JSON.stringify({
                                            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: body.mimeType || 'image/jpeg', data: body.imageBase64 } }] }],
                                            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
                                        }),
                                    }
                                )
                                if (!upstream.ok) {
                                    res.statusCode = 200
                                    return res.end(JSON.stringify({ ok: false, fallback: true, reason: `GEMINI_HTTP_${upstream.status}` }))
                                }
                                const json: any = await upstream.json()
                                const parsed = JSON.parse(json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}')
                                const items = Array.isArray(parsed.items)
                                    ? parsed.items
                                        .map((it: any) => ({
                                            name: String(it?.name || '').trim().slice(0, 80),
                                            amount: Math.round(Number(it?.amount) || 0),
                                            category: validCats.includes(it?.category) ? it.category : 'Bahan Baku',
                                        }))
                                        .filter((it: any) => it.name && it.amount > 0)
                                    : []
                                res.statusCode = 200
                                res.end(JSON.stringify({
                                    ok: true,
                                    engine: 'gemini',
                                    merchant: String(parsed.merchant || 'Struk Belanja').slice(0, 60),
                                    date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
                                    payment_method: String(parsed.payment_method || '').toUpperCase() === 'QRIS' ? 'QRIS' : 'CASH',
                                    total: Math.round(Number(parsed.total) || items.reduce((s: number, i: any) => s + i.amount, 0)),
                                    items,
                                }))
                            } catch (e: any) {
                                res.statusCode = 200
                                res.end(JSON.stringify({ ok: false, fallback: true, reason: e?.message || 'AI_ERROR' }))
                            }
                        })
                    })

                    server.middlewares.use('/api/hause-stock-ai', async (req, res) => {
                        if (req.method !== 'POST') {
                            res.statusCode = 405
                            return res.end('Method not allowed')
                        }
                        const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || ''
                        let bodyStr = ''
                        req.on('data', chunk => { bodyStr += chunk })
                        req.on('end', async () => {
                            res.setHeader('Content-Type', 'application/json')
                            if (!apiKey) {
                                res.statusCode = 200
                                return res.end(JSON.stringify({ ok: false, fallback: true, reason: 'NO_GEMINI_KEY' }))
                            }
                            try {
                                const body = JSON.parse(bodyStr || '{}')
                                const catalogText = (body.catalog || [])
                                    .slice(0, 160)
                                    .map((c: any) => `${c.id} | ${c.name} | unit:${c.unit} | pack:${c.pack_size || 1}`)
                                    .join('\n')
                                const prompt = `Kamu adalah asisten inventory cafe Méra Hause. Analisis foto ini (foto fisik bahan/rak, catatan stok, atau struk belanja) dan cocokkan ke master bahan:\n${catalogText}\nKembalikan HANYA JSON: {"items":[{"ingredient_id":"","detected_name":"","packs":1,"quantity":1000,"unit":"ml"}]}`
                                const upstream = await fetch(
                                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`,
                                    {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                                        body: JSON.stringify({
                                            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: body.mimeType || 'image/jpeg', data: body.imageBase64 } }] }],
                                            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
                                        }),
                                    }
                                )
                                if (!upstream.ok) {
                                    res.statusCode = 200
                                    return res.end(JSON.stringify({ ok: false, fallback: true }))
                                }
                                const json: any = await upstream.json()
                                const parsed = JSON.parse(json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}')
                                res.statusCode = 200
                                res.end(JSON.stringify({ ok: true, engine: 'gemini', items: parsed.items || [] }))
                            } catch {
                                res.statusCode = 200
                                res.end(JSON.stringify({ ok: false, fallback: true }))
                            }
                        })
                    })
                },
            },
        ],
        resolve: {
            alias: {
                '@': '/src',
            },
        },
        server: {
            port: 5173,
            host: true,
        },
        build: {
            outDir: 'dist',
            sourcemap: false,
        },
    }
})
