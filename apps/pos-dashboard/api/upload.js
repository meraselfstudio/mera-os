const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024 // 10MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png'])

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ ok: false, error: 'Method not allowed' })
    }

    // Require POS secret when configured on server
    const expectedPosSecret = process.env.POS_SECRET || process.env.VITE_POS_SECRET
    if (expectedPosSecret) {
        const providedKey = req.headers['x-mera-pos-key']
        if (!providedKey || providedKey !== expectedPosSecret) {
            return res.status(401).json({ ok: false, error: 'Unauthorized' })
        }
    }

    const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || process.env.VITE_APPS_SCRIPT_URL
    if (!APPS_SCRIPT_URL) {
        return res.status(500).json({ ok: false, error: 'APPS_SCRIPT_URL not configured' })
    }

    const ATTENDANCE_FOLDER_ID = process.env.ATTENDANCE_DRIVE_FOLDER_ID || '1KfG7aIPXbZIoOG857fFl73jfYJozAYBI'

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
        if (!body || typeof body !== 'object') {
            return res.status(400).json({ ok: false, error: 'Invalid JSON payload' })
        }

        const { fileName, mimeType, data } = body
        if (typeof data !== 'string' || !data) {
            return res.status(400).json({ ok: false, error: 'Missing image data' })
        }
        if (data.length > MAX_PAYLOAD_SIZE) {
            return res.status(413).json({ ok: false, error: 'Payload too large (max 10MB)' })
        }
        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
            return res.status(400).json({ ok: false, error: 'Invalid MIME type (only image/jpeg or image/png allowed)' })
        }

        const safeFileName = typeof fileName === 'string'
            ? fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
            : `attendance-${Date.now()}.jpg`

        const payload = JSON.stringify({
            fileName: safeFileName,
            mimeType,
            data,
            folderId: ATTENDANCE_FOLDER_ID,
        })

        const response = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            body: payload,
            redirect: 'follow',
        })

        const text = await response.text()
        if (!response.ok) {
            return res.status(502).json({ ok: false, error: `Upstream HTTP ${response.status}` })
        }

        try {
            const parsed = JSON.parse(text)
            return res.status(200).json(parsed)
        } catch {
            return res.status(502).json({ ok: false, error: 'Upstream returned non-JSON response' })
        }
    } catch (e) {
        console.error('[Upload API Error]', e)
        return res.status(500).json({ ok: false, error: e?.message || 'Upload proxy failed' })
    }
}
