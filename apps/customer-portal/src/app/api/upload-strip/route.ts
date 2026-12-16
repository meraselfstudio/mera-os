import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || ''
const PHONEBOOTH_FOLDER_ID = process.env.PHONEBOOTH_DRIVE_FOLDER_ID || '1IAamhoERgEodQUJg1OOLGZIfwk-Z1TC6'
const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024 // 10MB

export async function POST(req: NextRequest) {
    if (!APPS_SCRIPT_URL) {
        return NextResponse.json({ ok: false, error: 'Upload endpoint not configured' }, { status: 500 })
    }

    // 1. Content-Type Validation
    const contentType = req.headers.get('content-type')
    if (!contentType?.includes('application/json')) {
        return NextResponse.json({ error: 'Invalid content type. Expected application/json' }, { status: 400 })
    }

    // 2. Payload Size Validation
    const rawBody = await req.text()
    if (rawBody.length > MAX_PAYLOAD_SIZE) {
        return NextResponse.json({ error: 'Payload too large. Maximum size is 10MB' }, { status: 413 })
    }

    let body
    try {
        body = JSON.parse(rawBody)
    } catch {
        return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
    }

    // 3. Schema/Type Validation
    const { fileName, mimeType, data, promoConsent } = body
    if (!data || typeof data !== 'string') {
        return NextResponse.json({ error: 'Missing or invalid image data' }, { status: 400 })
    }
    if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') {
        return NextResponse.json({ error: 'Invalid file type. Only PNG and JPEG are allowed' }, { status: 400 })
    }
    const safeFileName = typeof fileName === 'string'
        ? fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
        : `mera-phonebooth-${Date.now()}.png`

    const payload = JSON.stringify({
        fileName: safeFileName,
        mimeType,
        data,
        folderId: PHONEBOOTH_FOLDER_ID,
        promoConsent: Boolean(promoConsent),
    })

    try {
        const res = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            body: payload,
            redirect: 'follow',
        })

        const text = await res.text()
        if (!res.ok) {
            return NextResponse.json(
                { ok: false, error: `Upstream upload failed (HTTP ${res.status})` },
                { status: 502 },
            )
        }

        // Verify response is valid JSON before forwarding
        try {
            const parsed = JSON.parse(text)
            return NextResponse.json(parsed, { status: 200 })
        } catch {
            return NextResponse.json(
                { ok: false, error: 'Upstream returned non-JSON response' },
                { status: 502 },
            )
        }
    } catch (err) {
        console.error('[upload-strip] Upstream fetch failed:', err)
        return NextResponse.json({ ok: false, error: 'Upload proxy failed' }, { status: 502 })
    }
}
