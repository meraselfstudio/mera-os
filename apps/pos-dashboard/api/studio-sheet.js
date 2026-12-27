// Vercel Serverless Proxy for Méra SelfStudio Live Google Sheet Rekap (Backup)
// GET /api/studio-sheet  OR  GET /api/studio-sheet?gid=11112026

const DEFAULT_STUDIO_SHEET_ID = '1rKYSFjn6K7vpiVC9WCPal2T8YjUCX5auscJXwKPFxAI'
const DEFAULT_GID = '11112026'

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

  const sheetId = process.env.STUDIO_REKAP_SHEET_ID || DEFAULT_STUDIO_SHEET_ID
  const rawGid = String(req.query?.gid || DEFAULT_GID).trim()
  if (!/^\d+$/.test(rawGid)) {
    return res.status(400).json({ error: 'Invalid gid' })
  }

  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${rawGid}`

  try {
    const upstream = await fetch(url, { redirect: 'follow' })
    if (!upstream.ok) {
      return res.status(502).json({ error: `Google Sheets HTTP ${upstream.status}` })
    }
    const csv = await upstream.text()
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    return res.status(200).send(csv)
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch Studio Google Sheet' })
  }
}
