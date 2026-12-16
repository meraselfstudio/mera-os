'use client'

import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@mera/supabase/client'
import type { Registration } from '@mera/supabase'
import { sanitizeSessionId } from '@/lib/sanitize'
import { useLanguage } from '@/lib/i18n'

const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif"

function CheckinContent() {
    const searchParams = useSearchParams()
    const { lang, tr } = useLanguage()
    const [sessionId, setSessionId] = useState(searchParams.get('sid') ?? '')
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'already' | 'notfound' | 'error'>('idle')
    const [reg, setReg] = useState<Registration | null>(null)
    const [errorMsg, setErrorMsg] = useState('')
    const autoTriggeredRef = useRef(false)

    const performCheckin = useCallback(async (rawSid: string) => {
        const sid = sanitizeSessionId(rawSid).toUpperCase()
        if (!sid) return
        setStatus('loading')
        setErrorMsg('')

        // Lookup registration
        const { data, error: fetchError } = await supabase
            .from('registrations')
            .select('*')
            .eq('session_id', sid)
            .single()

        if (fetchError || !data) {
            setStatus('notfound')
            return
        }

        const registration = data as Registration

        // Reject expired or already-completed bookings (including past-due ONLINE_KEEPSLOT)
        const isKeepSlotExpired =
            registration.booking_type === 'ONLINE_KEEPSLOT' &&
            registration.status === 'PENDING' &&
            !registration.checked_in_at &&
            !!registration.expires_at &&
            new Date(registration.expires_at).getTime() < Date.now()

        if (registration.status === 'EXPIRED' || registration.status === 'COMPLETED' || isKeepSlotExpired) {
            setErrorMsg(
                registration.status === 'COMPLETED'
                    ? tr('Sesi booking ini sudah selesai (COMPLETED).', 'This booking session is already completed.')
                    : tr('Booking ini sudah kedaluwarsa (EXPIRED) dan tidak dapat check-in.', 'This booking has expired and cannot be checked in.'),
            )
            setStatus('error')
            return
        }

        // Already checked in
        if (registration.checked_in_at) {
            setReg(registration)
            setStatus('already')
            return
        }

        // Mark check-in via hardened SECURITY DEFINER RPC
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: checkedInAt, error: updateError } = await (supabase as any).rpc('self_checkin', {
            p_session_id: sid,
        })

        if (updateError) {
            setErrorMsg(updateError.message)
            setStatus('error')
            return
        }

        setReg({ ...registration, checked_in_at: (checkedInAt as string) || new Date().toISOString() })
        setStatus('success')
    }, [tr])

    // If URL has ?sid= pre-filled, trigger check-in immediately on mount
    useEffect(() => {
        const sidParam = searchParams.get('sid')
        if (sidParam) {
            const cleaned = sanitizeSessionId(sidParam).toUpperCase()
            setSessionId(cleaned)
            if (!autoTriggeredRef.current && cleaned) {
                autoTriggeredRef.current = true
                performCheckin(cleaned)
            }
        }
    }, [searchParams, performCheckin])

    const handleCheckin = async (e?: React.FormEvent) => {
        if (e) e.preventDefault()
        await performCheckin(sessionId)
    }

    const roomEmoji: Record<string, string> = {
        'Basic Studio': '🖤',
        'Close Up Room': '✨',
        'Pas Photo': '🎩',
        "Granma's Closet": '👗',
        "Grandma's Closet": '👗',
    }

    const room = reg?.addons?.room ?? '—'
    const checkinTime = reg?.checked_in_at
        ? new Date(reg.checked_in_at).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Asia/Jakarta',
          })
        : null

    return (
        <div style={{
            minHeight: '100dvh',
            background: '#111111',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px 20px',
            fontFamily: FONT,
            color: '#FFFFFF',
        }}>
            {/* Logo / title */}
            <div style={{ textAlign: 'center', marginBottom: 36 }}>
                <p style={{ fontSize: 40, marginBottom: 4 }}>📸</p>
                <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', margin: 0 }}>Méra SelfStudio</h1>
                <p style={{ fontSize: 13, color: '#888', marginTop: 4, letterSpacing: '0.04em' }}>Self Check-in</p>
            </div>

            {/* ── Idle / Form ── */}
            {(status === 'idle' || status === 'notfound' || status === 'error') && (
                <form onSubmit={handleCheckin} style={{ width: '100%', maxWidth: 380 }}>
                    <div style={{ background: '#1C1C1E', borderRadius: 18, padding: '28px 24px', border: '1px solid #2C2C2E' }}>
                        <p style={{ fontSize: 15, fontWeight: 700, marginBottom: 6, letterSpacing: '-0.01em' }}>{tr('Masukkan Booking ID', 'Enter Booking ID')}</p>
                        <p style={{ fontSize: 12, color: '#888', marginBottom: 20, lineHeight: 1.5 }}>
                            {tr('Booking ID ada di tiket konfirmasimu, contoh:', 'Your Booking ID is on your confirmation ticket, e.g.:')}{' '}
                            <code style={{ color: '#F5A623', fontFamily: 'monospace' }}>02-AYU-MR</code>
                        </p>

                        <input
                            value={sessionId}
                            onChange={e => setSessionId(e.target.value.toUpperCase())}
                            placeholder={tr('Contoh: 02-AYU-MR', 'e.g. 02-AYU-MR')}
                            style={{
                                width: '100%', padding: '14px 16px', fontSize: 18,
                                fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.08em',
                                background: '#2C2C2E', color: '#FFF', border: '1px solid #3A3A3C',
                                borderRadius: 12, outline: 'none', boxSizing: 'border-box',
                                textTransform: 'uppercase',
                            }}
                            autoFocus
                            autoComplete="off"
                            spellCheck={false}
                        />

                        {status === 'notfound' && (
                            <p style={{ fontSize: 13, color: '#FF453A', marginTop: 10, fontWeight: 600 }}>
                                {tr('❌ Booking ID tidak ditemukan. Cek kembali tiketmu.', '❌ Booking ID not found. Please check your ticket.')}
                            </p>
                        )}
                        {status === 'error' && (
                            <p style={{ fontSize: 13, color: '#FF453A', marginTop: 10, fontWeight: 600 }}>
                                {tr('❌ Terjadi kesalahan:', '❌ Error:')} {errorMsg}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={!sessionId.trim()}
                            style={{
                                marginTop: 20, width: '100%', padding: '14px', fontSize: 15,
                                fontWeight: 700, letterSpacing: '-0.01em', border: 'none',
                                borderRadius: 12, cursor: sessionId.trim() ? 'pointer' : 'not-allowed',
                                background: sessionId.trim() ? '#FFFFFF' : '#2C2C2E',
                                color: sessionId.trim() ? '#000' : '#555',
                                transition: 'all 0.15s',
                            }}
                        >
                            {tr('✓ Check-in Sekarang', '✓ Check In Now')}
                        </button>
                    </div>
                </form>
            )}

            {/* ── Loading ── */}
            {status === 'loading' && (
                <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: 40, marginBottom: 12 }}>⏳</p>
                    <p style={{ color: '#888', fontSize: 14 }}>{tr('Memverifikasi booking...', 'Verifying booking...')}</p>
                </div>
            )}

            {/* ── Success ── */}
            {status === 'success' && reg && (
                <div style={{ width: '100%', maxWidth: 380, textAlign: 'center' }}>
                    <p style={{ fontSize: 56, marginBottom: 4 }}>✅</p>
                    <h2 style={{ fontSize: 22, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.03em' }}>{tr('Check-in Berhasil!', 'Check-in Successful!')}</h2>
                    <p style={{ fontSize: 14, color: '#888', marginBottom: 28 }}>{tr('Selamat datang di Méra SelfStudio!', 'Welcome to Méra SelfStudio!')}</p>

                    <div style={{ background: '#1C1C1E', borderRadius: 18, padding: '24px', border: '1px solid #2C2C2E', textAlign: 'left' }}>
                        <Row label={tr('Nama', 'Name')} value={reg.customer_name} />
                        <Row label="Booking ID" value={reg.session_id ?? '—'} mono />
                        <Row label="Studio" value={`${roomEmoji[room] ?? '📷'} ${room}`} />
                        {reg.preferred_date && (
                            <Row label={tr('Jadwal', 'Schedule')} value={`${new Date(/^\d{4}-\d{2}-\d{2}$/.test(reg.preferred_date) ? `${reg.preferred_date}T12:00:00Z` : reg.preferred_date).toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', { dateStyle: 'medium', timeZone: 'UTC' })}${reg.preferred_time ? ` · ${reg.preferred_time} WIB` : ''}`} />
                        )}
                        <Row label="Check-in" value={`${checkinTime} WIB`} highlight />
                    </div>

                    <p style={{ fontSize: 12, color: '#555', marginTop: 20, lineHeight: 1.6 }}>
                        {tr('Silakan tunggu, crew kami akan segera memandu sesimu. 📸', 'Please wait, our crew will guide your session shortly. 📸')}
                    </p>
                </div>
            )}

            {/* ── Already checked in ── */}
            {status === 'already' && reg && (
                <div style={{ width: '100%', maxWidth: 380, textAlign: 'center' }}>
                    <p style={{ fontSize: 56, marginBottom: 4 }}>🎟️</p>
                    <h2 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.03em' }}>{tr('Sudah Check-in', 'Already Checked In')}</h2>
                    <p style={{ fontSize: 14, color: '#888', marginBottom: 28 }}>
                        {tr('Booking ini sudah check-in pukul', 'This booking already checked in at')} <strong style={{ color: '#FFFFFF' }}>{checkinTime} WIB</strong>.
                    </p>

                    <div style={{ background: '#1C1C1E', borderRadius: 18, padding: '24px', border: '1px solid #2C2C2E', textAlign: 'left' }}>
                        <Row label={tr('Nama', 'Name')} value={reg.customer_name} />
                        <Row label="Booking ID" value={reg.session_id ?? '—'} mono />
                        <Row label="Studio" value={`${roomEmoji[room] ?? '📷'} ${room}`} />
                    </div>

                    <p style={{ fontSize: 12, color: '#555', marginTop: 20 }}>{tr('Ada masalah? Hubungi crew kami. 🙋', 'Need help? Contact our crew. 🙋')}</p>
                </div>
            )}
        </div>
    )
}

function Row({ label, value, mono, highlight }: { label: string; value: string; mono?: boolean; highlight?: boolean }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #2C2C2E' }}>
            <span style={{ fontSize: 12, color: '#888', letterSpacing: '0.03em' }}>{label}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: highlight ? '#30D158' : '#FFFFFF', fontFamily: mono ? 'monospace' : 'inherit', letterSpacing: mono ? '0.06em' : 'inherit' }}>
                {value}
            </span>
        </div>
    )
}

export default function CheckinPage() {
    return (
        <Suspense fallback={
            <div style={{ minHeight: '100dvh', background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT }}>
                <p style={{ color: '#555', fontSize: 14 }}>Loading...</p>
            </div>
        }>
            <CheckinContent />
        </Suspense>
    )
}
