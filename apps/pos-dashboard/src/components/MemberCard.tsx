import React, { useState } from 'react'
import QRCode from 'react-qr-code'
import {
    formatMpcDateSlash,
    getCardDesignMeta,
    getDaysRemaining,
    getEffectiveMemberStatus,
    isBirthdayTreatEligible,
    isExpiringSoon,
    MPC_HAUSE_STAMP_TARGET,
    MPC_STUDIO_STAMP_TARGET,
    type MpcMember,
} from '@mera/supabase'
import { RotateCw, SlidersHorizontal } from 'lucide-react'

interface MemberCardProps {
    member: MpcMember
    flipped: boolean
    selected?: boolean
    onToggleFlip: () => void
    onOpenManage: () => void
}

const STAMP_ROTATIONS = [-7, 5, -4, 8, -6, 4, -8, 6, -5, 7]

export default function MemberCard({
    member,
    flipped,
    selected = false,
    onToggleFlip,
    onOpenManage,
}: MemberCardProps) {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false })

    const st = getEffectiveMemberStatus(member)
    const daysLeft = getDaysRemaining(member.valid_until)
    const expiringSoon = isExpiringSoon(member, 7)
    const bday = isBirthdayTreatEligible(member.birth_date)
    const designMeta = getCardDesignMeta(member.card_design)
    const isVintage = designMeta.isVintage
    const isDark = designMeta.isDark
    const inkColor = isDark ? '#FAF8F5' : isVintage ? '#272320' : '#111111'
    const qrFgColor = isDark ? '#FAF8F5' : isVintage ? '#1B1917' : '#111111'

    const dobFormatted = /^\d{4}-\d{2}-\d{2}$/.test(member.birth_date)
        ? `${member.birth_date.slice(8, 10)}/${member.birth_date.slice(5, 7)}/${member.birth_date.slice(0, 4)}`
        : formatMpcDateSlash(member.birth_date)
    const validFormatted =
        member.valid_until && st !== 'pending_payment' ? formatMpcDateSlash(member.valid_until) : 'PENDING'
    const cardUrl = `https://meraselfstudio.com/member/card/${member.member_code}`

    const statusBadge =
        st === 'active'
            ? expiringSoon
                ? { label: `H-${daysLeft} EXP`, color: '#FCA5A5', bg: 'rgba(248,113,113,0.18)' }
                : { label: 'AKTIF', color: '#6EE7B7', bg: 'rgba(16,185,129,0.18)' }
            : st === 'pending_payment'
            ? { label: 'PENDING', color: '#FDE68A', bg: 'rgba(245,158,11,0.2)' }
            : { label: 'EXPIRED', color: '#FCA5A5', bg: 'rgba(239,68,68,0.2)' }

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const px = (e.clientX - rect.left) / rect.width
        const py = (e.clientY - rect.top) / rect.height
        const ry = (px - 0.5) * 10
        const rx = (0.5 - py) * 8
        setTilt({ rx, ry, gx: px * 100, gy: py * 100, hovering: true })
    }

    const handleMouseLeave = () => {
        setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false })
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {isVintage && (
                <style>{`
                    @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap');
                `}</style>
            )}

            {/* 3D Flippable Card (exact 1011 × 639 aspect ratio matching public card page) */}
            <div
                className="mpc-card-scene"
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                onClick={onToggleFlip}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onToggleFlip()
                    }
                }}
                aria-label={`Kartu member ${member.full_name}, klik untuk balik ke stamp`}
            >
                <div
                    className="mpc-card-tilt"
                    style={{
                        transform: tilt.hovering
                            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-3px)`
                            : 'rotateX(0deg) rotateY(0deg) translateY(0px)',
                    }}
                >
                    <div className={`mpc-card-inner${flipped ? ' is-flipped' : ''}`}>
                        {/* ═══════════════ FRONT FACE (IDENTICAL TO PUBLIC CARD) ═══════════════ */}
                        <div
                            className={`mpc-card-face${member.has_vip_badge ? ' mpc-card-vip' : ''}`}
                            style={{
                                transform: 'rotateY(0deg)',
                                background: isDark ? '#1A1818' : isVintage ? '#F4EFE5' : '#F0EFEA',
                                border: selected
                                    ? '2px solid #F5D08A'
                                    : st === 'pending_payment'
                                    ? '1.5px dashed rgba(217, 119, 6, 0.7)'
                                    : '1px solid rgba(0, 0, 0, 0.14)',
                                filter: st === 'pending_payment' ? 'saturate(0.75) opacity(0.95)' : 'none',
                            }}
                        >
                            {/* Exact Card Template Artwork */}
                            <img
                                src={designMeta.templatePath}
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

                            {/* Subtle pointer sheen */}
                            <div
                                className="mpc-card-sheen"
                                style={{
                                    opacity: tilt.hovering ? 0.3 : 0.04,
                                    background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65) 0%, transparent 65%)`,
                                }}
                            />

                            {/* Unified Left Portrait Avatar Box — only overlaid when photo exists; otherwise shows PDF template's built-in person icon */}
                            {member.avatar_url && (
                                <div style={{ position: 'absolute', left: '4.5%', top: '21.0%', width: '32.8%', height: '67.4%', borderRadius: '2.2cqw', overflow: 'hidden' }}>
                                    <img src={member.avatar_url} alt={member.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                </div>
                            )}

                            {isVintage ? (
                                /* ── VINTAGE LIGHT & VINTAGE DARK ── */
                                <>
                                    <div style={{ position: 'absolute', left: '44.8%', top: '28.0%', width: '49%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.9cqw', fontWeight: 700, color: inkColor, textTransform: 'uppercase', lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {member.full_name}
                                    </div>
                                    <div style={{ position: 'absolute', left: '44.8%', top: '37.8%', width: '49%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.8cqw', fontWeight: 700, color: inkColor, textTransform: 'uppercase', lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        @{member.instagram_handle}
                                    </div>
                                    <div style={{ position: 'absolute', left: '44.8%', top: '47.6%', width: '36%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.8cqw', fontWeight: 700, color: inkColor, lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                                        {dobFormatted}
                                    </div>
                                    <div style={{ position: 'absolute', left: '19.5%', top: '92.4%', width: '28%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.4cqw', fontWeight: 700, color: st === 'pending_payment' ? '#F59E0B' : inkColor, lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                                        {validFormatted}
                                    </div>
                                    <div style={{ position: 'absolute', left: '82.6%', top: '72.2%', width: '10.6%', aspectRatio: '1 / 1' }}>
                                        <QRCode value={cardUrl} size={128} style={{ width: '100%', height: '100%', display: 'block' }} bgColor="transparent" fgColor={qrFgColor} />
                                    </div>
                                </>
                            ) : (
                                /* ── MINIMALIST LIGHT & MINIMALIST DARK ── */
                                <>
                                    <div style={{ position: 'absolute', left: '48.8%', top: '22.4%', width: '46%', fontSize: '2.75cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {member.full_name}
                                    </div>
                                    <div style={{ position: 'absolute', left: '53.0%', top: '28.8%', width: '42%', fontSize: '2.75cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        @{member.instagram_handle}
                                    </div>
                                    <div style={{ position: 'absolute', left: '55.0%', top: '35.2%', width: '40%', fontSize: '2.75cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                                        {dobFormatted}
                                    </div>
                                    <div style={{ position: 'absolute', left: '51.5%', top: '55.1%', width: '24%', fontSize: '2.25cqw', fontWeight: 700, color: st === 'pending_payment' ? '#F59E0B' : inkColor, textAlign: 'left', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                                        {validFormatted}
                                    </div>
                                    <div style={{ position: 'absolute', left: '84.5%', top: '68.6%', width: '11.2%', aspectRatio: '1 / 1' }}>
                                        <QRCode value={cardUrl} size={128} style={{ width: '100%', height: '100%', display: 'block' }} bgColor="transparent" fgColor={qrFgColor} />
                                    </div>
                                </>
                            )}
                        </div>

                        {/* ═══════════════ BACK FACE (PHYSICAL STAMP CARD — IDENTICAL TO PUBLIC CARD) ═══════════════ */}
                        <div
                            className="mpc-card-face mpc-card-face-back"
                            style={{
                                background: '#FCF9F3',
                                backgroundImage: 'radial-gradient(rgba(44, 24, 16, 0.045) 1px, transparent 1px)',
                                backgroundSize: '12px 12px',
                                border: selected ? '2px solid #F5D08A' : '1px solid rgba(44, 24, 16, 0.16)',
                                padding: '3cqw',
                                display: 'flex',
                                flexDirection: 'column',
                                color: '#2C1810',
                            }}
                        >
                            {/* Dashed stationery inner frame */}
                            <div
                                style={{
                                    flex: 1,
                                    border: '1.5px dashed rgba(98, 33, 40, 0.24)',
                                    borderRadius: '3cqw',
                                    padding: '2.6cqw 3.2cqw',
                                    background: 'rgba(255, 253, 249, 0.78)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                {/* Hause 10 Circular Ink Stamps */}
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5cqw' }}>
                                        <span style={{ fontSize: '2.2cqw', fontWeight: 800, color: '#622128', letterSpacing: '0.08em' }}>
                                            STAMP CARD · MÉRA HAUSE ({member.hause_stamps}/{MPC_HAUSE_STAMP_TARGET})
                                        </span>
                                        <span style={{ fontSize: '2cqw', fontWeight: 700, color: '#B45309' }}>
                                            #10 Free Sesi + Produk Hause
                                        </span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: '1.1cqw' }}>
                                        {Array.from({ length: MPC_HAUSE_STAMP_TARGET }, (_, i) => {
                                            const n = i + 1
                                            const filled = n <= member.hause_stamps
                                            const isM10 = n === 10
                                            const isMilestone = isM10
                                            const claimed = isM10 && member.hause_10_claimed
                                            const rot = STAMP_ROTATIONS[i % STAMP_ROTATIONS.length]
                                            return (
                                                <div
                                                    key={n}
                                                    className="mpc-stamp-pop"
                                                    style={{
                                                        aspectRatio: '1 / 1',
                                                        borderRadius: '50%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        fontSize: '2.4cqw',
                                                        fontWeight: 900,
                                                        background: claimed
                                                            ? '#DCFCE7'
                                                            : filled
                                                            ? 'radial-gradient(circle at 35% 30%, rgba(127,29,29,0.16) 0%, rgba(98,33,40,0.08) 100%)'
                                                            : '#F4EEE4',
                                                        border: claimed
                                                            ? '1.5px solid #059669'
                                                            : filled
                                                            ? '1.8px solid #622128'
                                                            : isMilestone
                                                            ? '1.2px dashed #B45309'
                                                            : '1px dashed rgba(44, 24, 16, 0.22)',
                                                        color: claimed ? '#047857' : filled ? '#622128' : isMilestone ? '#B45309' : '#6E6E73',
                                                        transform: filled ? `rotate(${rot}deg)` : 'none',
                                                    }}
                                                >
                                                    {claimed ? '✓' : filled ? (isM10 ? '★' : 'M') : isM10 ? '🎁' : n}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>

                                {/* Studio 5 Circular Ink Stamps */}
                                <div style={{ borderTop: '1px dashed rgba(44, 24, 16, 0.18)', paddingTop: '2cqw' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.6cqw' }}>
                                        <span style={{ fontSize: '2.2cqw', fontWeight: 800, color: '#2C1810', letterSpacing: '0.08em' }}>
                                            STAMP CARD · MÉRA SELF STUDIO ({member.studio_stamps}/{MPC_STUDIO_STAMP_TARGET})
                                        </span>
                                        <span style={{ fontSize: '2cqw', fontWeight: 700, color: '#B45309' }}>
                                            #5 Free Sesi + Produk Hause
                                        </span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '2.5cqw', padding: '0 4cqw' }}>
                                        {Array.from({ length: MPC_STUDIO_STAMP_TARGET }, (_, i) => {
                                            const n = i + 1
                                            const filled = n <= member.studio_stamps
                                            const isM5 = n === 5
                                            const isMilestone = isM5
                                            const claimed = isM5 && member.studio_5_claimed
                                            const rot = STAMP_ROTATIONS[(i + 3) % STAMP_ROTATIONS.length]
                                            return (
                                                <div
                                                    key={n}
                                                    className="mpc-stamp-pop"
                                                    style={{
                                                        aspectRatio: '1 / 1',
                                                        borderRadius: '50%',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        background: claimed
                                                            ? '#DCFCE7'
                                                            : filled
                                                            ? 'radial-gradient(circle at 35% 30%, rgba(44,24,16,0.16) 0%, rgba(44,24,16,0.07) 100%)'
                                                            : '#F4EEE4',
                                                        border: claimed
                                                            ? '1.5px solid #059669'
                                                            : filled
                                                            ? '2px solid #2C1810'
                                                            : isMilestone
                                                            ? '1.2px dashed #B45309'
                                                            : '1px dashed rgba(44, 24, 16, 0.22)',
                                                        color: claimed ? '#047857' : filled ? '#2C1810' : isMilestone ? '#B45309' : '#6E6E73',
                                                        transform: filled ? `rotate(${rot}deg)` : 'none',
                                                    }}
                                                >
                                                    <span style={{ fontSize: '3.2cqw', fontWeight: 900, lineHeight: 1 }}>
                                                        {claimed ? '✓' : filled ? (isM5 ? '★' : 'M') : isM5 ? '🎁' : n}
                                                    </span>
                                                    {filled && !claimed && (
                                                        <span style={{ fontSize: '1.6cqw', fontWeight: 800, letterSpacing: '0.06em', marginTop: 1 }}>
                                                            STUDIO
                                                        </span>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Clean External Action Bar below the card (keeps card artwork 100% unobstructed!) */}
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 10px',
                    borderRadius: 12,
                    background: 'var(--mera-surface-raised)',
                    border: '1px solid var(--mera-border)',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
                    <span
                        style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: statusBadge.bg,
                            color: statusBadge.color,
                        }}
                    >
                        {statusBadge.label}
                        {st === 'active' && daysLeft !== null ? ` · ${daysLeft}h` : ''}
                    </span>
                    <span style={{ fontSize: 10.5, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 700, color: 'var(--mera-gold)' }}>
                        {member.member_code}
                    </span>
                    {member.has_vip_badge && (
                        <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: 'linear-gradient(135deg, #F5D08A 0%, #D49B45 100%)', color: '#2C1810' }}>
                            ★ VIP
                        </span>
                    )}
                    {bday && <span title="Eligible Birthday Treat">🎂</span>}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                        type="button"
                        onClick={onToggleFlip}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '5px 9px',
                            borderRadius: 999,
                            border: '1px solid var(--mera-border)',
                            background: 'var(--mera-surface)',
                            color: 'var(--mera-text-secondary)',
                            cursor: 'pointer',
                        }}
                    >
                        <RotateCw size={10} />
                        {flipped ? 'Depan' : `Stamp ${member.hause_stamps}/${member.studio_stamps}`}
                    </button>
                    <button
                        type="button"
                        onClick={onOpenManage}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '5px 11px',
                            borderRadius: 999,
                            border: 'none',
                            background: 'var(--mera-accent)',
                            color: '#FFF',
                            cursor: 'pointer',
                        }}
                    >
                        <SlidersHorizontal size={10} />
                        Kelola
                    </button>
                </div>
            </div>
        </div>
    )
}
