'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    supabase,
    getEffectiveMemberStatus,
    isBirthdayTreatEligible,
    type MpcMember,
} from '@mera/supabase'
import MeraDigitalMemberCard from './MeraDigitalMemberCard'
import PhysicalStampCard from './PhysicalStampCard'
import { useLanguage } from '@/lib/i18n'

const BG = '#FAF8F5'
const CARD = '#FFFFFF'
const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(98, 33, 40, 0.12)'

export default function ClubPublicCardPage({ memberCode }: { memberCode: string }) {
    const { tr } = useLanguage()
    const [member, setMember] = useState<MpcMember | null>(null)
    const [loading, setLoading] = useState(true)
    const [notFound, setNotFound] = useState(false)

    useEffect(() => {
        let cancelled = false
        const fetchCard = async () => {
            setLoading(true)
            setNotFound(false)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data } = await (supabase.from('mera_members') as any)
                .select('*')
                .eq('member_code', memberCode.toUpperCase())
                .maybeSingle()

            if (!cancelled) {
                if (!data) {
                    setNotFound(true)
                } else {
                    setMember(data as MpcMember)
                }
                setLoading(false)
            }
        }
        void fetchCard()
        return () => {
            cancelled = true
        }
    }, [memberCode])

    if (loading) {
        return (
            <div style={{ minHeight: '100vh', background: BG, color: WOOD, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>
                {tr('Memverifikasi kartu member...', 'Verifying member card...')}
            </div>
        )
    }

    if (notFound || !member) {
        return (
            <div style={{ minHeight: '100vh', background: BG, color: WOOD, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
                <h1 style={{ fontSize: 24, fontWeight: 800, color: MAROON, margin: '0 0 8px' }}>{tr('Kartu Member Tidak Ditemukan', 'Member Card Not Found')}</h1>
                <p style={{ fontSize: 14, color: TEXT_MUTED, margin: '0 0 20px' }}>
                    {tr('Kode', 'Code')} <strong>{memberCode}</strong> {tr('tidak terdaftar di Méra Member Card.', 'is not registered in Méra Member Card.')}
                </p>
                <Link
                    href="/member"
                    style={{ textDecoration: 'none', background: MAROON, color: '#FFF', padding: '12px 22px', borderRadius: 26, fontSize: 14, fontWeight: 700 }}
                >
                    {tr('Daftar Méra Member Card →', 'Join Méra Member Card →')}
                </Link>
            </div>
        )
    }

    const effectiveStatus = getEffectiveMemberStatus(member)
    const isPending = effectiveStatus === 'pending_payment'
    const isActive = effectiveStatus === 'active'
    const birthdayEligible = isBirthdayTreatEligible(member.birth_date)

    return (
        <div style={{ minHeight: '100vh', background: BG, color: WOOD, paddingBottom: 64 }}>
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
                        href="/member/login"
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
                        Dashboard
                    </Link>
                </div>
            </header>

            <main style={{ maxWidth: 500, margin: '0 auto', padding: '22px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Direct Member Card */}
                <MeraDigitalMemberCard member={member} />

                {isPending ? (
                    <div
                        style={{
                            background: '#FFFBEB',
                            border: '1px solid #FDE68A',
                            borderRadius: 18,
                            padding: 15,
                            fontSize: 12.5,
                            color: '#92400E',
                            lineHeight: 1.55,
                            textAlign: 'center',
                        }}
                    >
                        <strong>{tr('BELUM AKTIF — MENUNGGU PEMBAYARAN', 'NOT ACTIVE YET — PENDING PAYMENT')}</strong>
                        <div style={{ marginTop: 4 }}>
                            {tr(
                                'Tunjukkan QR Code di atas ke kasir Méra Hause / Méra Self Studio untuk bayar Rp 50.000 & aktivasi, atau kirim bukti QRIS ke IG DM @mera.selfstudio.',
                                'Show the QR Code above at Méra Hause / Méra Self Studio cashier to pay Rp 50.000 & activate, or send your QRIS proof to IG DM @mera.selfstudio.',
                            )}
                        </div>
                    </div>
                ) : (
                    /* Active / Expired Physical-Style Dual-Stamp Card */
                    <PhysicalStampCard member={member} compact />
                )}

                {isActive && birthdayEligible && (
                    <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 16, padding: 14, fontSize: 13, color: '#065F46', textAlign: 'center' }}>
                        🎂 <strong>{tr('Birthday Treat Tersedia (H-3 s/d H+3)', 'Birthday Treat Eligible (H-3 to H+3)')}</strong> — {tr('Tunjukkan KTP/kartu identitas di kasir.', 'Show your ID card at the cashier.')}
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                    <Link
                        href="/member/login"
                        style={{
                            textDecoration: 'none',
                            background: MAROON,
                            color: '#FFF',
                            padding: '11px 22px',
                            borderRadius: 26,
                            fontSize: 13.5,
                            fontWeight: 700,
                            boxShadow: '0 6px 18px rgba(98, 33, 40, 0.22)',
                        }}
                    >
                        {tr('Buka Dashboard →', 'Open Dashboard →')}
                    </Link>
                    <Link
                        href="/booking"
                        style={{
                            textDecoration: 'none',
                            background: CARD,
                            color: MAROON,
                            border: `1.5px solid ${BORDER}`,
                            padding: '11px 20px',
                            borderRadius: 26,
                            fontSize: 13.5,
                            fontWeight: 700,
                        }}
                    >
                        {tr('Booking Studio', 'Book Studio')}
                    </Link>
                </div>
            </main>
        </div>
    )
}
