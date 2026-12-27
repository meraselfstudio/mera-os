// Vercel Serverless Proxy for Méra Hause Live Google Sheet Rekap
// GET  /api/hause-sheet?sheet=Finance  OR  GET /api/hause-sheet?sheet=5
// POST /api/hause-sheet  -> forwards expense rows to Google Apps Script Web App

const DEFAULT_SHEET_ID = '1TdeTBh3cc6kwyBSjlwVFvfTBaWBA5QKpWLoRxQYbRaE'
const ALLOWED_SHEETS = new Set([
  'Finance',
  ...Array.from({ length: 31 }, (_, i) => String(i + 1)),
])
const APPS_SCRIPT_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method === 'OPTIONS') return res.status(200).end()

  // ── POST: Append Expenses to Google Sheet via Apps Script Webhook ──
  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
      const clientWebhook = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : ''
      const webhookUrl =
        process.env.HAUSE_SHEET_WEBHOOK_URL ||
        (APPS_SCRIPT_RE.test(clientWebhook) ? clientWebhook : '')

      if (!webhookUrl) {
        return res.status(200).json({ ok: false, skipped: true, reason: 'NO_WEBHOOK_URL' })
      }

      const day = Number(body.day)
      const items = Array.isArray(body.items) ? body.items : []
      if (!day || day < 1 || day > 31 || items.length === 0) {
        return res.status(400).json({ ok: false, error: 'Invalid day or empty items' })
      }

      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        body: JSON.stringify({ day, items }),
        redirect: 'follow',
      })
      const text = await upstream.text()
      try {
        const parsed = JSON.parse(text)
        return res.status(upstream.ok ? 200 : 502).json(parsed)
      } catch {
        return res.status(upstream.ok ? 200 : 502).json({
          ok: upstream.ok,
          raw: text.slice(0, 200),
        })
      }
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || 'Sheet sync failed' })
    }
  }

  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

  const sheet = String(req.query?.sheet || 'Finance').trim()
  if (!ALLOWED_SHEETS.has(sheet)) {
    return res.status(400).json({ error: 'Invalid sheet name' })
  }

  const sheetId = process.env.HAUSE_REKAP_SHEET_ID || DEFAULT_SHEET_ID
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`

  try {
    const upstream = await fetch(url, { redirect: 'follow' })
    if (!upstream.ok) {
      return res.status(502).json({ error: `Google Sheets HTTP ${upstream.status}` })
    }
    const csv = await upstream.text()
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    return res.status(200).send(csv)
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch Google Sheet' })
  }
}
