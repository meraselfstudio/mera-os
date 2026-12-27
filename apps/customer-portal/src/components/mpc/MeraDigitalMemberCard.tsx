'use client'

import React, { useEffect, useState } from 'react'
import QRCode from 'react-qr-code'
import { useLanguage } from '@/lib/i18n'
import {
    formatMpcDateSlash,
    getCardDesignMeta,
    getDaysRemaining,
    getEffectiveMemberStatus,
    type MpcCardDesign,
    type MpcMember,
} from '@mera/supabase'

interface MeraDigitalMemberCardProps {
    member: MpcMember
    compact?: boolean
    designOverride?: MpcCardDesign
    pendingBadgeLabel?: string
    hideStatusBanner?: boolean
    disableFlip?: boolean
}

// Exact slot center coordinates (% of card width/height) extracted from Member Card Design Selection.pdf
const MINIMALIST_STUDIO_SLOTS: Array<[number, number]> = [
    [10.45, 30.51],
    [23.72, 30.51],
    [36.93, 30.51],
    [50.2, 30.51],
    [63.41, 30.51],
]
const MINIMALIST_CAFE_SLOTS: Array<[number, number]> = [
    [34.52, 63.9],
    [47.79, 63.9],
    [61.0, 63.9],
    [74.27, 63.9],
    [87.48, 63.9],
    [34.52, 84.73],
    [47.79, 84.73],
    [61.0, 84.73],
    [74.27, 84.73],
    [87.48, 84.73],
]
const VINTAGE_STUDIO_SLOTS: Array<[number, number]> = [
    [11.08, 33.32],
    [24.06, 33.32],
    [37.02, 33.32],
    [49.98, 33.32],
    [62.94, 33.32],
]
const VINTAGE_CAFE_SLOTS: Array<[number, number]> = [
    [37.02, 63.3],
    [50.01, 63.3],
    [62.97, 63.3],
    [75.92, 63.3],
    [88.88, 63.3],
    [37.02, 83.87],
    [50.01, 83.87],
    [62.97, 83.87],
    [75.92, 83.87],
    [88.88, 83.87],
]
const STAMP_ROTATIONS = [-8, 5, -4, 7, -6, 4, -7, 6, -5, 8]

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
    disableFlip = false,
}: MeraDigitalMemberCardProps) {
    const { tr } = useLanguage()
    const resolvedPendingLabel = pendingBadgeLabel ?? tr('BELUM AKTIF — TUNJUKKAN QR DI KASIR HAUSE / STUDIO UNTUK AKTIVASI', 'NOT ACTIVE YET — SHOW QR AT HAUSE / STUDIO CASHIER TO ACTIVATE')
    const [now, setNow] = useState<Date | null>(null)
    const [showBack, setShowBack] = useState(false)

    useEffect(() => {
        setNow(new Date())
        const id = window.setInterval(() => setNow(new Date()), 1000)
        return () => window.clearInterval(id)
    }, [])

    const designMeta = getCardDesignMeta(designOverride ?? member.card_design)
    const isVintage = designMeta.isVintage
    const isDark = designMeta.isDark
    const inkColor = isDark ? '#FAF8F5' : isVintage ? '#272320' : '#111111'
    const qrFgColor = isDark ? '#FAF8F5' : isVintage ? '#1B1917' : '#111111'
    const effectiveStatus = getEffectiveMemberStatus(member)
    const isPending = effectiveStatus === 'pending_payment'
    const isExpired = effectiveStatus === 'expired'
    const isCrewActivated = effectiveStatus === 'active' && member.id !== 'preview'
    const templateSrc = isCrewActivated
        ? designMeta.templatePath
        : designMeta.templatePath.replace(/\.png$/, '-pending.png')
    const backTemplateSrc = designMeta.templatePath.replace(/\.png$/, '-back.png')
    const stampImgSrc = isDark ? '/mera-stamp-white.png' : '/mera-stamp-maroon.png'
    const studioSlots = isVintage ? VINTAGE_STUDIO_SLOTS : MINIMALIST_STUDIO_SLOTS
    const cafeSlots = isVintage ? VINTAGE_CAFE_SLOTS : MINIMALIST_CAFE_SLOTS
    const studioStampCount = Math.min(studioSlots.length, Math.max(0, Number(member.studio_stamps || 0)))
    const cafeStampCount = Math.min(cafeSlots.length, Math.max(0, Number(member.hause_stamps || 0)))
    const stampWidthPct = isVintage ? '11.0%' : '13.2%'
    const daysLeft = getDaysRemaining(member.valid_until)
    const cardUrl = `https://meraselfstudio.com/member/card/${member.member_code}`
    const clock = now ? formatLiveWibClock(now) : { time: '--:--:--', date: 'Loading...' }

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
            {isVintage && (
                <style>{`
                    @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap');
                `}</style>
            )}

            <div
                onClick={!disableFlip ? () => setShowBack((v) => !v) : undefined}
                title={!disableFlip ? (showBack ? tr('Klik untuk lihat sisi depan', 'Tap to view front') : tr('Klik untuk balik & lihat stamp', 'Tap to flip & view stamps')) : undefined}
                style={{
                    position: 'relative',
                    width: '100%',
                    aspectRatio: '1011 / 639',
                    containerType: 'inline-size',
                    borderRadius: 14,
                    overflow: 'hidden',
                    boxShadow: '0 18px 42px rgba(0, 0, 0, 0.18)',
                    border: '1px solid rgba(0, 0, 0, 0.12)',
                    filter: isPending && !showBack ? 'saturate(0.75) opacity(0.95)' : 'none',
                    userSelect: 'none',
                    cursor: disableFlip ? 'default' : 'pointer',
                    background: isDark ? '#1A1818' : isVintage ? '#F4EFE5' : '#F0EFEA',
                }}
            >
                {showBack ? (
                    <>
                        {/* Back-Side Stamp Collection Artwork */}
                        <img
                            src={backTemplateSrc}
                            alt={`Méra Member Card Back — ${designMeta.shortLabel}`}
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

                        {/* Dynamic Digital Studio Stamps */}
                        {studioSlots.slice(0, studioStampCount).map(([cx, cy], idx) => (
                            <img
                                key={`st-${idx}`}
                                src={stampImgSrc}
                                alt={`Studio Stamp ${idx + 1}`}
                                style={{
                                    position: 'absolute',
                                    left: `${cx}%`,
                                    top: `${cy}%`,
                                    width: stampWidthPct,
                                    height: 'auto',
                                    transform: `translate(-50%, -50%) rotate(${STAMP_ROTATIONS[idx % STAMP_ROTATIONS.length]}deg)`,
                                    pointerEvents: 'none',
                                    opacity: 0.94,
                                }}
                            />
                        ))}

                        {/* Dynamic Digital Café / Méra Hause Stamps */}
                        {cafeSlots.slice(0, cafeStampCount).map(([cx, cy], idx) => (
                            <img
                                key={`cf-${idx}`}
                                src={stampImgSrc}
                                alt={`Café Stamp ${idx + 1}`}
                                style={{
                                    position: 'absolute',
                                    left: `${cx}%`,
                                    top: `${cy}%`,
                                    width: stampWidthPct,
                                    height: 'auto',
                                    transform: `translate(-50%, -50%) rotate(${STAMP_ROTATIONS[(idx + 3) % STAMP_ROTATIONS.length]}deg)`,
                                    pointerEvents: 'none',
                                    opacity: 0.94,
                                }}
                            />
                        ))}
                    </>
                ) : (
                <>
                {/* Exact Card Template Artwork (1011 × 639) — shows APPROVED stamp only after crew activation */}
                <img
                    src={templateSrc}
                    alt={`Méra Member Card — ${designMeta.shortLabel}`}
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

                {/* Unified Left Portrait Avatar Box — only overlaid when member has uploaded a photo; otherwise shows the PDF template's built-in person icon */}
                {member.avatar_url && (
                    <div
                        style={{
                            position: 'absolute',
                            left: '4.5%',
                            top: '21.0%',
                            width: '32.8%',
                            height: '67.4%',
                            borderRadius: '2.2cqw',
                            overflow: 'hidden',
                        }}
                    >
                        <img
                            src={member.avatar_url}
                            alt={member.full_name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                    </div>
                )}

                {isVintage ? (
                    /* ── OVERLAY FOR VINTAGE LIGHT & VINTAGE DARK ── */
                    <>
                        {/* NAME value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '45.15%',
                                top: '27.3%',
                                width: '49%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '2.9cqw',
                                fontWeight: 700,
                                color: inkColor,
                                textTransform: 'uppercase',
                                lineHeight: 1.05,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {member.full_name || 'AJENG FEBRIA'}
                        </div>

                        {/* USERNAME value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '45.15%',
                                top: '37.15%',
                                width: '49%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '2.8cqw',
                                fontWeight: 700,
                                color: inkColor,
                                textTransform: 'uppercase',
                                lineHeight: 1.05,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            @{member.instagram_handle || 'AJENG_FEBRIAA'}
                        </div>

                        {/* DATE OF BIRTH value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '45.15%',
                                top: '47.0%',
                                width: '36%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '2.8cqw',
                                fontWeight: 700,
                                color: inkColor,
                                lineHeight: 1.05,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {dobFormatted}
                        </div>

                        {/* VALID UNTIL value (bottom-left next to VALID UNTIL label) */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '19.8%',
                                top: '93.5%',
                                transform: 'translateY(-50%)',
                                width: '28%',
                                fontFamily: "'Space Mono', ui-monospace, monospace",
                                fontSize: '2.15cqw',
                                fontWeight: 700,
                                color: isPending ? '#F59E0B' : inkColor,
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {validUntilFormatted}
                        </div>

                        {/* Bottom-Right QR Code inside rounded box */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '82.6%',
                                top: '72.2%',
                                width: '10.6%',
                                aspectRatio: '1 / 1',
                            }}
                            title={isPending ? 'Show QR at cashier to activate' : 'Scan to verify member card'}
                        >
                            <QRCode
                                value={cardUrl}
                                size={256}
                                style={{ width: '100%', height: '100%', display: 'block' }}
                                bgColor="transparent"
                                fgColor={qrFgColor}
                            />
                        </div>
                    </>
                ) : (
                    /* ── OVERLAY FOR MINIMALIST LIGHT & MINIMALIST DARK ── */
                    <>
                        {/* Name value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '48.5%',
                                top: '23.85%',
                                transform: 'translateY(-50%)',
                                width: '46%',
                                fontSize: '2.4cqw',
                                fontWeight: 700,
                                color: inkColor,
                                textAlign: 'left',
                                lineHeight: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {member.full_name || 'Ajeng Febria'}
                        </div>

                        {/* Username value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '52.8%',
                                top: '30.45%',
                                transform: 'translateY(-50%)',
                                width: '42%',
                                fontSize: '2.4cqw',
                                fontWeight: 700,
                                color: inkColor,
                                textAlign: 'left',
                                lineHeight: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            @{member.instagram_handle || 'ajeng_febriaa'}
                        </div>

                        {/* Date of Birth value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '54.8%',
                                top: '36.65%',
                                transform: 'translateY(-50%)',
                                width: '40%',
                                fontSize: '2.4cqw',
                                fontWeight: 700,
                                color: inkColor,
                                textAlign: 'left',
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {dobFormatted}
                        </div>

                        {/* Valid Until value */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '52.5%',
                                top: '56.2%',
                                transform: 'translateY(-50%)',
                                width: '24%',
                                fontSize: '2.25cqw',
                                fontWeight: 700,
                                color: isPending ? '#F59E0B' : inkColor,
                                textAlign: 'left',
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {validUntilFormatted}
                        </div>

                        {/* Bottom-Right QR Code inside square box */}
                        <div
                            style={{
                                position: 'absolute',
                                left: '84.5%',
                                top: '68.6%',
                                width: '11.2%',
                                aspectRatio: '1 / 1',
                            }}
                            title={isPending ? 'Show QR at cashier to activate' : 'Scan to verify member card'}
                        >
                            <QRCode
                                value={cardUrl}
                                size={256}
                                style={{ width: '100%', height: '100%', display: 'block' }}
                                bgColor="transparent"
                                fgColor={qrFgColor}
                            />
                        </div>
                    </>
                )}
                </>
                )}
            </div>

            {!disableFlip && (
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <button
                        type="button"
                        onClick={() => setShowBack((v) => !v)}
                        style={{
                            border: '1px solid rgba(98, 33, 40, 0.18)',
                            background: 'rgba(255, 255, 255, 0.88)',
                            color: '#622128',
                            borderRadius: 999,
                            padding: '5px 14px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            boxShadow: '0 2px 8px rgba(44, 24, 16, 0.06)',
                        }}
                    >
                        <span>↻</span>
                        <span>
                            {showBack
                                ? tr('Lihat Sisi Depan Kartu', 'View Card Front')
                                : tr(
                                      `Balik Kartu · Stamp (${studioStampCount}/5 Studio · ${cafeStampCount}/10 Café)`,
                                      `Flip Card · Stamps (${studioStampCount}/5 Studio · ${cafeStampCount}/10 Café)`
                                  )}
                        </span>
                    </button>
                </div>
            )}

            {statusBar}
        </div>
    )
}
