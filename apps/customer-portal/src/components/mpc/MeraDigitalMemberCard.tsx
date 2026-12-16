'use client'

import React, { useEffect, useState } from 'react'
import QRCode from 'react-qr-code'
import { useLanguage } from '@/lib/i18n'
import {
    formatMpcDateSlash,
    getDaysRemaining,
    getEffectiveMemberStatus,
    getMemberInitials,
    getMemberInitialsGradient,
    type MpcCardDesign,
    type MpcMember,
} from '@mera/supabase'

interface MeraDigitalMemberCardProps {
    member: MpcMember
    compact?: boolean
    designOverride?: MpcCardDesign
    pendingBadgeLabel?: string
    hideStatusBanner?: boolean
}

function formatLiveWibClock(now: Date): { time: string; date: string } {
    const time = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
    }).format(now)

    const date = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
    }).format(now)

    return { time, date }
}

function formatDobSlash(birthDate: string | null | undefined): string {
    if (!birthDate) return '--/--/----'
    if (/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
        const [y, m, d] = birthDate.split('-')
        return `${d}/${m}/${y}`
    }
    return formatMpcDateSlash(birthDate)
}

export default function MeraDigitalMemberCard({
    member,
    designOverride,
    pendingBadgeLabel,
    hideStatusBanner = false,
}: MeraDigitalMemberCardProps) {
    const { tr } = useLanguage()
    const resolvedPendingLabel = pendingBadgeLabel ?? tr('BELUM AKTIF — TUNJUKKAN QR DI KASIR HAUSE / STUDIO UNTUK AKTIVASI', 'NOT ACTIVE YET — SHOW QR AT HAUSE / STUDIO CASHIER TO ACTIVATE')
    const [now, setNow] = useState<Date | null>(null)

    useEffect(() => {
        setNow(new Date())
        const id = window.setInterval(() => setNow(new Date()), 1000)
        return () => window.clearInterval(id)
    }, [])

    const design: MpcCardDesign = designOverride ?? member.card_design ?? 'identification'
    const isRetro = design === 'retro'
    const effectiveStatus = getEffectiveMemberStatus(member)
    const isPending = effectiveStatus === 'pending_payment'
    const isExpired = effectiveStatus === 'expired'
    const daysLeft = getDaysRemaining(member.valid_until)
    const cardUrl = `https://meraselfstudio.com/member/card/${member.member_code}`
    const clock = now ? formatLiveWibClock(now) : { time: '--:--:--', date: 'Loading...' }

    const initials = getMemberInitials(member.full_name)
    const initialsGradient = getMemberInitialsGradient(member.full_name)
    const dobFormatted = formatDobSlash(member.birth_date)
    const validUntilFormatted =
        member.valid_until && !isPending ? formatMpcDateSlash(member.valid_until) : 'PENDING'

    const statusBar = !hideStatusBanner && (
        <div
            style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                padding: '8px 13px',
                borderRadius: 12,
                background: isPending ? '#FFFBEB' : isExpired ? '#FEF2F2' : '#FFFFFF',
                border: isPending
                    ? '1px solid #F59E0B'
                    : isExpired
                    ? '1px solid #FECACA'
                    : '1px solid rgba(98, 33, 40, 0.14)',
                fontSize: 11,
                boxShadow: '0 2px 8px rgba(44, 24, 16, 0.05)',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span
                    style={{
                        fontWeight: 800,
                        letterSpacing: '0.05em',
                        color: isPending ? '#B45309' : isExpired ? '#B91C1C' : '#047857',
                    }}
                >
                    {isPending
                        ? `⚠ ${resolvedPendingLabel}`
                        : isExpired
                        ? tr('KEDALUWARSA', 'EXPIRED')
                        : `${tr('● MEMBER AKTIF', '● MEMBER ACTIVE')}${daysLeft !== null ? ` (${daysLeft}${tr(' hari lagi', 'd left')})` : ''}`}
                </span>
                {effectiveStatus === 'active' && member.has_vip_badge && (
                    <span
                        style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'linear-gradient(135deg, #F5D08A 0%, #D49B45 100%)',
                            color: '#2C1810',
                        }}
                    >
                        ★ Méra Member VIP
                    </span>
                )}
            </div>

            {!isPending && (
                <span
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        color: '#221E1B',
                        fontSize: 11,
                    }}
                >
                    <span
                        style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: isExpired ? '#EF4444' : '#10B981',
                            boxShadow: isExpired ? '0 0 6px #EF4444' : '0 0 6px #10B981',
                        }}
                    />
                    {clock.time} WIB · {clock.date}
                </span>
            )}
        </div>
    )

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
            {isRetro && (
                <style>{`
                    @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap');
                `}</style>
            )}

            <div
                style={{
                    position: 'relative',
                    width: '100%',
                    aspectRatio: '1011 / 639',
                    containerType: 'inline-size',
                    borderRadius: 14,
                    overflow: 'hidden',
                    boxShadow: '0 18px 42px rgba(0, 0, 0, 0.18)',
                    border: '1px solid rgba(0, 0, 0, 0.12)',
                    filter: isPending ? 'saturate(0.75) opacity(0.95)' : 'none',
                    userSelect: 'none',
                    background: isRetro ? '#F4EFE5' : '#F0EFEA',
                }}
            >
                {/* Exact Original Card Template Artwork (1011 × 639) */}
                <img
                    src={isRetro ? '/card-template-2.png' : '/card-template-1.png'}
                    alt={isRetro ? 'Méra Member Card Retro Template' : 'Méra Member Card Identification Template'}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                        pointerEvents: 'none',
                    }}
                />

                {isRetro ? (
                    /* ── OVERLAY FOR TEMPLATE 2 (card-template-2.png) ── */
                    <>
                        {/* Avatar Overlay over left portrait box */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '6.6%',
                                top: '11.9%',
                                width: '33.0%',
                                height: '67.4%',
                                borderRadius: '0.4cqw',
                                overflow: 'hidden',
                            }}
                        >
                            {member.avatar_url ? (
                                <img
                                    src={member.avatar_url}
                                    alt={member.full_name}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                />
                            ) : (
                                <div
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        background: initialsGradient,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '11cqw',
                                        fontWeight: 800,
                                        letterSpacing: '0.06em',
                                        color: '#FAF7F4',
                                    }}
                                >
                                    {initials}
                                </div>
                            )}
                        </div>

                        {/* NAME value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '44.5%',
                                top: '35.2%',
                                width: '49%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '3.1cqw',
                                fontWeight: 700,
                                color: '#272320',
                                textTransform: 'uppercase',
                                lineHeight: 1.15,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {member.full_name || 'KIM'}
                        </div>

                        {/* USERNAME value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '44.5%',
                                top: '45.1%',
                                width: '49%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '3.0cqw',
                                fontWeight: 700,
                                color: '#272320',
                                textTransform: 'uppercase',
                                lineHeight: 1.15,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            @{member.instagram_handle || 'JUHOON'}
                        </div>

                        {/* DATE OF BIRTH value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '44.5%',
                                top: '54.9%',
                                width: '34%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '3.0cqw',
                                fontWeight: 700,
                                color: '#272320',
                                lineHeight: 1.15,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {dobFormatted}
                        </div>

                        {/* VALID UNTIL value (bottom-left below VALID UNTIL label) */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '6.6%',
                                top: '88.5%',
                                width: '34%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '2.8cqw',
                                fontWeight: 700,
                                color: isPending ? '#B45309' : '#272320',
                                lineHeight: 1.15,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {validUntilFormatted}
                        </div>

                        {/* Bottom-Right QR Code */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '82.0%',
                                top: '70.1%',
                                width: '11.1%',
                                aspectRatio: '1 / 1',
                            }}
                            title={isPending ? 'Show QR at cashier to activate' : 'Scan to verify member card'}
                        >
                            <QRCode
                                value={cardUrl}
                                size={256}
                                style={{ width: '100%', height: '100%', display: 'block' }}
                                bgColor="transparent"
                                fgColor="#1B1917"
                            />
                        </div>
                    </>
                ) : (
                    /* ── OVERLAY FOR TEMPLATE 1 (card-template-1.png) ── */
                    <>
                        {/* Top-Left Avatar inside black frame */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '6.9%',
                                top: '10.4%',
                                width: '27.7%',
                                height: '48.8%',
                                borderRadius: '2.0cqw',
                                overflow: 'hidden',
                            }}
                        >
                            {member.avatar_url ? (
                                <img
                                    src={member.avatar_url}
                                    alt={member.full_name}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                />
                            ) : (
                                <div
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        background: initialsGradient,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '10cqw',
                                        fontWeight: 800,
                                        letterSpacing: '0.06em',
                                        color: '#FAF7F4',
                                    }}
                                >
                                    {initials}
                                </div>
                            )}
                        </div>

                        {/* Bottom-Left QR Code inside black square frame */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '15.2%',
                                top: '71.5%',
                                width: '11.1%',
                                aspectRatio: '1 / 1',
                            }}
                            title={isPending ? 'Show QR at cashier to activate' : 'Scan to verify member card'}
                        >
                            <QRCode
                                value={cardUrl}
                                size={256}
                                style={{ width: '100%', height: '100%', display: 'block' }}
                                bgColor="transparent"
                                fgColor="#111111"
                            />
                        </div>

                        {/* Name value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '38.4%',
                                top: '27.0%',
                                width: '47.6%',
                                fontSize: '2.85cqw',
                                fontWeight: 700,
                                color: '#111111',
                                textAlign: 'left',
                                lineHeight: 1.15,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {member.full_name || 'Kim'}
                        </div>

                        {/* Username value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '38.4%',
                                top: '41.0%',
                                width: '47.6%',
                                fontSize: '2.85cqw',
                                fontWeight: 700,
                                color: '#111111',
                                textAlign: 'left',
                                lineHeight: 1.15,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            @{member.instagram_handle || 'juhoon'}
                        </div>

                        {/* Date of Birth value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '38.4%',
                                top: '54.8%',
                                width: '47.6%',
                                fontSize: '2.85cqw',
                                fontWeight: 700,
                                color: '#111111',
                                textAlign: 'left',
                                lineHeight: 1.15,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {dobFormatted}
                        </div>

                        {/* Valid Until value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '38.4%',
                                top: '68.6%',
                                width: '47.6%',
                                fontSize: '2.85cqw',
                                fontWeight: 700,
                                color: isPending ? '#B45309' : '#111111',
                                textAlign: 'left',
                                lineHeight: 1.15,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {validUntilFormatted}
                        </div>
                    </>
                )}
            </div>

            {statusBar}
        </div>
    )
}
