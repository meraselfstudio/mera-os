'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { supabase, normalizeInstagramHandle, type MpcMember } from '@mera/supabase'
import { setMpcSession } from '@/lib/mpc'
import { useLanguage } from '@/lib/i18n'

const BG = '#FAF8F5'
const CARD = '#FFFFFF'
const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT = '#1D1D1F'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(98, 33, 40, 0.12)'

export default function ClubLoginPage() {
    const router = useRouter()
    const { tr } = useLanguage()
    const [identifier, setIdentifier] = useState('')
    const [birthDate, setBirthDate] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        const raw = identifier.trim()
        if (!raw) {
            setError(tr('Masukkan Username Instagram atau Kode Member.', 'Please enter your Instagram Username or Member Code.'))
            return
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
            setError(tr('Masukkan tanggal lahir yang terdaftar.', 'Please enter your registered birth date.'))
            return
        }

        setLoading(true)
        try {
            const isCode = /^(MERA|MPC)-\d{2}-[A-Z0-9]{4}$/i.test(raw)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const query = (supabase.from('mera_members') as any).select('*')
            const { data, error: fetchErr } = isCode
                ? await query.eq('member_code', raw.toUpperCase()).maybeSingle()
                : await query.eq('instagram_handle', normalizeInstagramHandle(raw)).maybeSingle()

            if (fetchErr) {
                setError(fetchErr.message)
                setLoading(false)
                return
            }

            const member = data as MpcMember | null
            if (!member) {
                setError(tr('Member tidak ditemukan. Cek kembali Username Instagram atau Kode Member.', 'Member not found. Please check your Instagram Username or Member Code.'))
                setLoading(false)
                return
            }

            if (member.birth_date !== birthDate) {
                setError(tr('Tanggal lahir tidak sesuai dengan data kami.', 'Birth date does not match our records.'))
                setLoading(false)
                return
            }

            setMpcSession({
                member_id: member.id,
                member_code: member.member_code,
                instagram_handle: member.instagram_handle,
                full_name: member.full_name,
                birth_date: member.birth_date,
            })
            router.push('/member/dashboard')
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div style={{ minHeight: '100vh', background: BG, color: TEXT, paddingBottom: 72 }}>
            {/* Minimal Sticky Nav matching Join Member & Landing Page */}
            <header
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 20,
                    background: 'hsla(33, 24%, 93%, 0.88)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    borderBottom: '1px solid rgba(98, 33, 40, 0.08)',
                }}
            >
                <div
                    style={{
                        maxWidth: 560,
                        margin: '0 auto',
                        padding: '11px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                    }}
                >
                    <Link
                        href="/"
                        style={{
                            textDecoration: 'none',
                            color: '#4a3438',
                            fontWeight: 600,
                            fontSize: 13,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <span>←</span>
                        <Image
                            src="/mera-logo-maroon.png"
                            alt="Méra Self Studio"
                            width={74}
                            height={28}
                            style={{ objectFit: 'contain', height: 24, width: 'auto' }}
                        />
                    </Link>

                    <Link
                        href="/member#daftar-member"
                        style={{
                            textDecoration: 'none',
                            background: MAROON,
                            color: '#FFF',
                            fontSize: 12,
                            fontWeight: 700,
                            padding: '7px 14px',
                            borderRadius: 999,
                        }}
                    >
                        {tr('Daftar Sekarang', 'Join Now')}
                    </Link>
                </div>
            </header>

            <main style={{ maxWidth: 460, margin: '0 auto', padding: '36px 16px 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ textAlign: 'center' }}>
                    <div
                        style={{
                            display: 'inline-block',
                            padding: '4px 12px',
                            borderRadius: 999,
                            background: 'rgba(98, 33, 40, 0.09)',
                            border: '1px solid rgba(98, 33, 40, 0.16)',
                            color: MAROON,
                            fontSize: 10.5,
                            fontWeight: 800,
                            letterSpacing: '0.1em',
                            marginBottom: 8,
                        }}
                    >
                        ★ MÉRA MEMBER CARD
                    </div>
                    <h1
                        style={{
                            margin: '0 0 6px',
                            fontSize: 'clamp(26px, 6vw, 34px)',
                            fontWeight: 800,
                            letterSpacing: '-0.03em',
                            lineHeight: 1.1,
                            color: MAROON,
                        }}
                    >
                        {tr('Kartu Member Saya', 'My Member Card')}
                    </h1>
                    <p style={{ fontSize: 13, color: '#4a3438', opacity: 0.82, margin: 0 }}>
                        {tr('Masuk tanpa password — cukup Instagram / Kode & Tanggal Lahir.', 'Passwordless sign in — just your Instagram / Code & Birth Date.')}
                    </p>
                </div>

                <form
                    onSubmit={handleLogin}
                    style={{
                        background: CARD,
                        borderRadius: 24,
                        padding: '24px 20px',
                        border: `1px solid ${BORDER}`,
                        boxShadow: '0 14px 36px rgba(44, 24, 16, 0.07)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 14,
                    }}
                >
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: WOOD, marginBottom: 5 }}>
                            {tr('Username Instagram atau Kode Member', 'Instagram Username or Member Code')}
                        </label>
                        <input
                            type="text"
                            required
                            placeholder={tr('@username atau MERA-26-XXXX', '@username or MERA-26-XXXX')}
                            value={identifier}
                            onChange={e => setIdentifier(e.target.value)}
                            style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                padding: '12px 14px',
                                borderRadius: 13,
                                border: `1px solid ${BORDER}`,
                                fontSize: 14,
                                background: '#FAF8F5',
                                color: TEXT,
                                outline: 'none',
                            }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: WOOD, marginBottom: 5 }}>
                            {tr('Tanggal Lahir (PIN)', 'Birth Date (PIN)')}
                        </label>
                        <input
                            type="date"
                            required
                            value={birthDate}
                            onChange={e => setBirthDate(e.target.value)}
                            style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                padding: '12px 14px',
                                borderRadius: 13,
                                border: `1px solid ${BORDER}`,
                                fontSize: 14,
                                background: '#FAF8F5',
                                color: TEXT,
                                outline: 'none',
                            }}
                        />
                    </div>

                    {error && (
                        <div
                            style={{
                                background: '#FEF2F2',
                                border: '1px solid #FECACA',
                                color: '#991B1B',
                                padding: '10px 13px',
                                borderRadius: 12,
                                fontSize: 13,
                            }}
                        >
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        style={{
                            marginTop: 2,
                            width: '100%',
                            padding: '14px 20px',
                            borderRadius: 26,
                            border: 'none',
                            background: MAROON,
                            color: '#FFF',
                            fontSize: 14.5,
                            fontWeight: 700,
                            cursor: loading ? 'not-allowed' : 'pointer',
                            opacity: loading ? 0.7 : 1,
                            boxShadow: '0 6px 18px rgba(98, 33, 40, 0.24)',
                        }}
                    >
                        {loading ? tr('Memeriksa...', 'Checking...') : tr('Buka Kartu Member Saya →', 'Open My Member Card →')}
                    </button>

                    <div style={{ textAlign: 'center', fontSize: 12.5, color: TEXT_MUTED }}>
                        {tr('Belum jadi member?', 'Not a member yet?')}{' '}
                        <Link href="/member#daftar-member" style={{ color: MAROON, fontWeight: 700, textDecoration: 'none' }}>
                            {tr('Daftar Méra Member Card', 'Join Méra Member Card')}
                        </Link>
                    </div>
                </form>
            </main>
        </div>
    )
}
