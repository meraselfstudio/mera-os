'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
    MPC_HAUSE_STAMP_TARGET,
    MPC_STUDIO_STAMP_TARGET,
    type MpcDayType,
    type MpcMember,
} from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'

interface PhysicalStampCardProps {
    member: MpcMember
    todayDayType?: MpcDayType
    compact?: boolean
}

const MAROON = '#622128'
const WOOD = '#2C1810'
const GOLD = '#B45309'
const PAPER = '#FCF9F3'
const PAPER_SLOT = '#F4EEE4'
const TEXT_MUTED = '#6E6E73'

const STAMP_ROTATIONS = [-7, 5, -4, 8, -6, 4, -8, 6, -5, 7]

export default function PhysicalStampCard({
    member,
    compact = false,
}: PhysicalStampCardProps) {
    const { tr } = useLanguage()
    const prevHauseRef = useRef<number>(member.hause_stamps)
    const prevStudioRef = useRef<number>(member.studio_stamps)
    const [freshHauseFrom, setFreshHauseFrom] = useState<number | null>(null)
    const [freshStudioFrom, setFreshStudioFrom] = useState<number | null>(null)

    useEffect(() => {
        if (member.hause_stamps > prevHauseRef.current) {
            setFreshHauseFrom(prevHauseRef.current + 1)
            const t = window.setTimeout(() => setFreshHauseFrom(null), 900)
            prevHauseRef.current = member.hause_stamps
            return () => window.clearTimeout(t)
        }
        prevHauseRef.current = member.hause_stamps
    }, [member.hause_stamps])

    useEffect(() => {
        if (member.studio_stamps > prevStudioRef.current) {
            setFreshStudioFrom(prevStudioRef.current + 1)
            const t = window.setTimeout(() => setFreshStudioFrom(null), 900)
            prevStudioRef.current = member.studio_stamps
            return () => window.clearTimeout(t)
        }
        prevStudioRef.current = member.studio_stamps
    }, [member.studio_stamps])

    return (
        <section
            style={{
                background: PAPER,
                backgroundImage:
                    'radial-gradient(rgba(44, 24, 16, 0.045) 1px, transparent 1px)',
                backgroundSize: '14px 14px',
                borderRadius: 24,
                padding: compact ? 16 : 22,
                border: '1px solid rgba(44, 24, 16, 0.14)',
                boxShadow:
                    '0 12px 30px rgba(44, 24, 16, 0.07), inset 0 1px 0 rgba(255,255,255,0.85)',
                position: 'relative',
            }}
        >
            <style>{`
                @keyframes meraStampThud {
                    0% { transform: scale(1.75) rotate(-18deg); opacity: 0; }
                    55% { transform: scale(0.88) rotate(3deg); opacity: 1; }
                    78% { transform: scale(1.06) rotate(-2deg); opacity: 1; }
                    100% { transform: scale(1) rotate(var(--stamp-rot, -5deg)); opacity: 1; }
                }
                .mera-stamp-fresh {
                    animation: meraStampThud 560ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
                }
            `}</style>

            {/* Inner dashed stationery frame */}
            <div
                style={{
                    border: '1.5px dashed rgba(98, 33, 40, 0.2)',
                    borderRadius: 18,
                    padding: compact ? 14 : 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: compact ? 18 : 22,
                    background: 'rgba(255, 253, 249, 0.72)',
                }}
            >
                {/* ── A. STAMP MÉRA HAUSE (10 Lingkaran) ── */}
                <div>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginBottom: 12,
                        }}
                    >
                        <div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 800,
                                    color: MAROON,
                                    letterSpacing: '0.1em',
                                }}
                            >
                                STAMP CARD · MÉRA HAUSE
                            </div>
                            <div style={{ fontSize: 13, color: WOOD, fontWeight: 700, marginTop: 2 }}>
                                {member.hause_stamps} / {MPC_HAUSE_STAMP_TARGET} {tr('Stamp Terkumpul', 'Stamps Collected')}
                            </div>
                        </div>
                        <span
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '4px 10px',
                                borderRadius: 999,
                                background: 'rgba(98, 33, 40, 0.1)',
                                color: MAROON,
                            }}
                        >
                            {tr('Tiap hari: ≥50rb (+1) · ≥150rb (+2)', 'Daily: ≥50k (+1) · ≥150k (+2)')}
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(5, 1fr)',
                            gap: compact ? 8 : 10,
                        }}
                    >
                        {Array.from({ length: MPC_HAUSE_STAMP_TARGET }, (_, i) => {
                            const n = i + 1
                            const filled = n <= member.hause_stamps
                            const isM10 = n === 10
                            const isMilestone = isM10
                            const rot = STAMP_ROTATIONS[i % STAMP_ROTATIONS.length]
                            const isFresh = freshHauseFrom !== null && n >= freshHauseFrom && filled

                            return (
                                <div
                                    key={n}
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 4,
                                    }}
                                >
                                    <div
                                        className={isFresh ? 'mera-stamp-fresh' : undefined}
                                        style={
                                            {
                                                '--stamp-rot': `${rot}deg`,
                                                width: compact ? 48 : 56,
                                                height: compact ? 48 : 56,
                                                borderRadius: '50%',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                position: 'relative',
                                                background: filled
                                                    ? 'radial-gradient(circle at 35% 30%, rgba(127,29,29,0.16) 0%, rgba(98,33,40,0.08) 100%)'
                                                    : PAPER_SLOT,
                                                border: filled
                                                    ? `2.5px solid ${MAROON}`
                                                    : isMilestone
                                                    ? `1.5px dashed ${GOLD}`
                                                    : '1.5px dashed rgba(44, 24, 16, 0.22)',
                                                boxShadow: filled
                                                    ? 'inset 0 0 0 2.5px rgba(252,249,243,0.9), inset 0 0 0 3.5px rgba(98,33,40,0.45)'
                                                    : 'none',
                                                color: filled ? MAROON : isMilestone ? GOLD : TEXT_MUTED,
                                                transform: filled ? `rotate(${rot}deg)` : 'none',
                                                transition: 'transform 220ms ease, background 220ms ease',
                                            } as React.CSSProperties
                                        }
                                    >
                                        {filled ? (
                                            <>
                                                <span style={{ fontSize: compact ? 14 : 16, fontWeight: 900, lineHeight: 1 }}>
                                                    {isM10 ? '★' : 'M'}
                                                </span>
                                                <span style={{ fontSize: 7.5, fontWeight: 800, letterSpacing: '0.08em', marginTop: 1 }}>
                                                    HAUSE
                                                </span>
                                            </>
                                        ) : (
                                            <span style={{ fontSize: compact ? 13 : 14, fontWeight: 800 }}>
                                                {isM10 ? '🎁' : n}
                                            </span>
                                        )}
                                    </div>
                                    <div
                                        style={{
                                            fontSize: 9,
                                            fontWeight: isMilestone ? 800 : 600,
                                            color: isMilestone
                                                ? member.hause_10_claimed
                                                    ? '#059669'
                                                    : GOLD
                                                : TEXT_MUTED,
                                            textAlign: 'center',
                                            lineHeight: 1.15,
                                        }}
                                    >
                                        {isM10
                                            ? member.hause_10_claimed
                                                ? 'CLAIMED'
                                                : 'Free Sesi+Hause'
                                            : `#${n}`}
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    <div style={{ fontSize: 11.5, color: TEXT_MUTED, marginTop: 10, lineHeight: 1.5 }}>
                        <strong style={{ color: WOOD }}>#10:</strong> {tr('Gratis Sesi Foto + Gratis Produk Méra Hause', 'Free Photo Session + Free Méra Hause Product')}
                    </div>
                </div>

                {/* ── B. STAMP MÉRA SELF STUDIO (5 Lingkaran) ── */}
                <div style={{ borderTop: '1px dashed rgba(44, 24, 16, 0.18)', paddingTop: compact ? 14 : 18 }}>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginBottom: 12,
                        }}
                    >
                        <div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 800,
                                    color: WOOD,
                                    letterSpacing: '0.1em',
                                }}
                            >
                                STAMP CARD · MÉRA SELF STUDIO
                            </div>
                            <div style={{ fontSize: 13, color: WOOD, fontWeight: 700, marginTop: 2 }}>
                                {member.studio_stamps} / {MPC_STUDIO_STAMP_TARGET} {tr('Stamp Terkumpul', 'Stamps Collected')}
                            </div>
                        </div>
                        <span
                            style={{
                                fontSize: 11,
                                fontWeight: 600,
                                color: TEXT_MUTED,
                            }}
                        >
                            {tr('+1 Stamp per sesi foto (Tiap hari)', '+1 Stamp per photo session (Daily)')}
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(5, 1fr)',
                            gap: compact ? 8 : 10,
                        }}
                    >
                        {Array.from({ length: MPC_STUDIO_STAMP_TARGET }, (_, i) => {
                            const n = i + 1
                            const filled = n <= member.studio_stamps
                            const isM5 = n === 5
                            const isMilestone = isM5
                            const rot = STAMP_ROTATIONS[(i + 3) % STAMP_ROTATIONS.length]
                            const isFresh = freshStudioFrom !== null && n >= freshStudioFrom && filled

                            return (
                                <div
                                    key={n}
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 4,
                                    }}
                                >
                                    <div
                                        className={isFresh ? 'mera-stamp-fresh' : undefined}
                                        style={
                                            {
                                                '--stamp-rot': `${rot}deg`,
                                                width: compact ? 48 : 56,
                                                height: compact ? 48 : 56,
                                                borderRadius: '50%',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                background: filled
                                                    ? 'radial-gradient(circle at 35% 30%, rgba(44,24,16,0.16) 0%, rgba(44,24,16,0.07) 100%)'
                                                    : PAPER_SLOT,
                                                border: filled
                                                    ? `2.5px solid ${WOOD}`
                                                    : isMilestone
                                                    ? `1.5px dashed ${GOLD}`
                                                    : '1.5px dashed rgba(44, 24, 16, 0.22)',
                                                boxShadow: filled
                                                    ? 'inset 0 0 0 2.5px rgba(252,249,243,0.9), inset 0 0 0 3.5px rgba(44,24,16,0.42)'
                                                    : 'none',
                                                color: filled ? WOOD : isMilestone ? GOLD : TEXT_MUTED,
                                                transform: filled ? `rotate(${rot}deg)` : 'none',
                                                transition: 'transform 220ms ease, background 220ms ease',
                                            } as React.CSSProperties
                                        }
                                    >
                                        {filled ? (
                                            <>
                                                <span style={{ fontSize: compact ? 14 : 16, fontWeight: 900, lineHeight: 1 }}>
                                                    {isM5 ? '★' : 'M'}
                                                </span>
                                                <span style={{ fontSize: 7.5, fontWeight: 800, letterSpacing: '0.08em', marginTop: 1 }}>
                                                    STUDIO
                                                </span>
                                            </>
                                        ) : (
                                            <span style={{ fontSize: compact ? 13 : 14, fontWeight: 800 }}>
                                                {isM5 ? '🎁' : n}
                                            </span>
                                        )}
                                    </div>
                                    <div
                                        style={{
                                            fontSize: 9,
                                            fontWeight: isMilestone ? 800 : 600,
                                            color: isMilestone
                                                ? member.studio_5_claimed
                                                    ? '#059669'
                                                    : GOLD
                                                : TEXT_MUTED,
                                            textAlign: 'center',
                                            lineHeight: 1.15,
                                        }}
                                    >
                                        {isM5
                                            ? member.studio_5_claimed
                                                ? 'CLAIMED'
                                                : 'Free Sesi+Hause'
                                            : `#${n}`}
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    <div style={{ fontSize: 11.5, color: TEXT_MUTED, marginTop: 10, lineHeight: 1.5 }}>
                        <strong style={{ color: WOOD }}>#5:</strong> {tr('Gratis Sesi Foto + Gratis Produk Méra Hause', 'Free Photo Session + Free Méra Hause Product')}
                    </div>

                    {/* Full Collection VIP Bonus */}
                    <div
                        style={{
                            marginTop: 12,
                            padding: '10px 12px',
                            borderRadius: 12,
                            background: 'linear-gradient(135deg, rgba(98,33,40,0.08) 0%, rgba(180,83,9,0.1) 100%)',
                            border: '1px solid rgba(180,83,9,0.28)',
                            fontSize: 11.5,
                            color: WOOD,
                            lineHeight: 1.45,
                        }}
                    >
                        <strong style={{ color: MAROON }}>★ {tr('Full Collection (5 Studio + 10 Kafe Penuh):', 'Full Collection (5 Studio + 10 Café Complete):')}</strong>{' '}
                        {tr('Tambahan Merch Eksklusif Méra + Badge VIP selain Free Sesi & Free Produk Hause!', 'Bonus Exclusive Méra Merch + VIP Badge on top of Free Photo Session & Free Méra Hause Product!')}
                        {member.full_collection_claimed && (
                            <span style={{ marginLeft: 6, fontWeight: 800, color: '#059669' }}>✓ CLAIMED</span>
                        )}
                    </div>

                    {/* Carry-over stamps from previous renewal period */}
                    {((member.carry_hause_stamps ?? 0) > 0 || (member.carry_studio_stamps ?? 0) > 0) && (
                        <div
                            style={{
                                marginTop: 10,
                                padding: '10px 12px',
                                borderRadius: 12,
                                background: '#FFFBEB',
                                border: '1px solid #FDE68A',
                                fontSize: 11.5,
                                color: '#92400E',
                                lineHeight: 1.45,
                            }}
                        >
                            <strong>🔄 {tr('Sisa Stamp Periode Sebelumnya (Tetap Berlaku & Diteruskan):', 'Previous Period Stamps (Still Valid & Carried Over):')}</strong>
                            <div style={{ marginTop: 3 }}>
                                {(member.carry_hause_stamps ?? 0) > 0 && (
                                    <span>• Méra Hause: <strong>{member.carry_hause_stamps}/10</strong> {member.carry_hause_claimed ? '(✓ Claimed)' : ''}  </span>
                                )}
                                {(member.carry_studio_stamps ?? 0) > 0 && (
                                    <span>• Self Studio: <strong>{member.carry_studio_stamps}/5</strong> {member.carry_studio_claimed ? '(✓ Claimed)' : ''}</span>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
