import React, { useCallback, useEffect, useState } from 'react'
import QRCode from 'react-qr-code'
import {
    buildActivationDmTemplate,
    calculateStudioStamps,
    createPOSClient,
    formatMpcDateId,
    generateMemberCode,
    getDailyBenefitDayType,
    getEffectiveMemberStatus,
    getWibTodayString,
    isBirthdayTreatEligible,
    MERA_CREW_LOCATIONS,
    MPC_BENEFIT_LABELS,
    MPC_DURATION_DAYS,
    MPC_HAUSE_STAMP_TARGET,
    MPC_PRICE_NEW,
    MPC_STUDIO_STAMP_TARGET,
    normalizeInstagramHandle,
    type BookingAddons,
    type MpcBenefitType,
    type MpcMember,
    type MpcRedemption,
    type Registration,
} from '@mera/supabase'
import { Award, Check, Copy, Search, UserPlus, X } from 'lucide-react'

const supabase = createPOSClient()

interface BookingMemberActionModalProps {
    registration: Registration
    staffName: string
    onClose: () => void
    onRegistrationLinked: (updatedReg: Registration) => void
    onOpenMembersTab: () => void
}

export default function BookingMemberActionModal({
    registration,
    staffName,
    onClose,
    onRegistrationLinked,
    onOpenMembersTab,
}: BookingMemberActionModalProps) {
    const addons = (registration.addons as BookingAddons | null) ?? {}
    const initialMemberCode = addons.mpc_member_code ?? null

    const [memberCode, setMemberCode] = useState<string | null>(initialMemberCode)
    const [member, setMember] = useState<MpcMember | null>(null)
    const [redemptions, setRedemptions] = useState<MpcRedemption[]>([])
    const [loading, setLoading] = useState(Boolean(initialMemberCode))
    const [busy, setBusy] = useState<string | null>(null)
    const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

    // Upgrade (Non-member -> Member) tabs & state
    const [upgradeTab, setUpgradeTab] = useState<'register' | 'link'>('register')
    const [fullName, setFullName] = useState(registration.customer_name || '')
    const [instagram, setInstagram] = useState((registration.instagram_handle || '').replace(/^@+/, '').replace(/^-$/, ''))
    const [birthDate, setBirthDate] = useState('')
    const [activatedBy, setActivatedBy] = useState<string>(MERA_CREW_LOCATIONS[0])
    const [justCreatedMember, setJustCreatedMember] = useState<MpcMember | null>(null)
    const [copiedDm, setCopiedDm] = useState(false)

    // Link existing member search state
    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<MpcMember[]>([])
    const [searching, setSearching] = useState(false)

    const portalOrigin = (import.meta.env.VITE_PORTAL_URL as string | undefined) || 'https://meraselfstudio.com'
    const todayWib = getWibTodayString()
    const todayDayType = getDailyBenefitDayType(todayWib)
    const recommendedStudioStamp = calculateStudioStamps(todayWib)

    const showMsg = (type: 'ok' | 'err', text: string) => {
        setFeedback({ type, text })
    }

    const loadMemberByCode = useCallback(async (code: string) => {
        setLoading(true)
        setFeedback(null)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data, error } = await (supabase.from('mera_members') as any)
                .select('*')
                .eq('member_code', code.toUpperCase())
                .maybeSingle()

            if (error) throw new Error(error.message)
            if (!data) {
                setMember(null)
                setFeedback({ type: 'err', text: `Kode ${code} tidak ditemukan di database member.` })
                return
            }
            const m = data as MpcMember
            setMember(m)

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: rData } = await (supabase.from('mera_member_redemptions') as any)
                .select('*')
                .eq('member_id', m.id)
                .order('redeemed_at', { ascending: false })
                .limit(15)
            setRedemptions((rData ?? []) as MpcRedemption[])
        } catch (err) {
            setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat data member.' })
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        if (memberCode) {
            void loadMemberByCode(memberCode)
        }
    }, [memberCode, loadMemberByCode])

    // Search existing members when in "Link" tab
    useEffect(() => {
        if (memberCode || upgradeTab !== 'link') return
        const q = searchQuery.trim()
        const timer = window.setTimeout(async () => {
            setSearching(true)
            try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let query = (supabase.from('mera_members') as any)
                    .select('*')
                    .order('created_at', { ascending: false })
                    .limit(10)
                if (q) {
                    const clean = q.replace(/^@+/, '')
                    query = query.or(`full_name.ilike.%${clean}%,instagram_handle.ilike.%${clean}%,member_code.ilike.%${clean}%`)
                }
                const { data } = await query
                setSearchResults((data ?? []) as MpcMember[])
            } finally {
                setSearching(false)
            }
        }, 220)
        return () => window.clearTimeout(timer)
    }, [memberCode, upgradeTab, searchQuery])

    const linkMemberToBooking = async (targetMember: MpcMember) => {
        const nextAddons: BookingAddons = {
            ...addons,
            mpc_member_code: targetMember.member_code,
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: updatedReg, error: regErr } = await (supabase.from('registrations') as any)
            .update({ addons: nextAddons })
            .eq('id', registration.id)
            .select('*')
            .single()

        if (regErr) throw new Error(regErr.message)
        if (updatedReg) {
            onRegistrationLinked(updatedReg as Registration)
        }
    }

    const handleQuickRegisterAndLink = async (e: React.FormEvent) => {
        e.preventDefault()
        setFeedback(null)
        const cleanName = fullName.trim()
        const cleanIg = normalizeInstagramHandle(instagram)

        if (cleanName.length < 2) {
            showMsg('err', 'Nama lengkap minimal 2 karakter.')
            return
        }
        if (cleanIg.length < 2) {
            showMsg('err', 'Username Instagram tidak valid.')
            return
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
            showMsg('err', 'Pilih tanggal lahir customer.')
            return
        }

        setBusy('register')
        try {
            // Check existing IG first
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: existing } = await (supabase.from('mera_members') as any)
                .select('*')
                .eq('instagram_handle', cleanIg)
                .maybeSingle()

            if (existing) {
                showMsg('err', `Username @${cleanIg} sudah terdaftar (${existing.member_code}). Pindah ke tab "Hubungkan Member Lama" untuk mengaitkannya.`)
                setBusy(null)
                return
            }

            const now = new Date()
            const validUntil = new Date(now.getTime() + MPC_DURATION_DAYS * 24 * 60 * 60 * 1000)

            let created: MpcMember | null = null
            let lastErr: string | null = null
            for (let attempt = 0; attempt < 5; attempt++) {
                const code = generateMemberCode()
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { data, error: insertErr } = await (supabase.from('mera_members') as any)
                    .insert({
                        member_code: code,
                        full_name: cleanName,
                        instagram_handle: cleanIg,
                        birth_date: birthDate,
                        status: 'active',
                        membership_tier_type: 'new',
                        valid_from: now.toISOString(),
                        valid_until: validUntil.toISOString(),
                        activated_by: activatedBy,
                        has_official_photo: false,
                    })
                    .select('*')
                    .single()

                if (!insertErr && data) {
                    created = data as MpcMember
                    break
                }
                if (insertErr?.code === '23505' && insertErr.message.includes('member_code')) continue
                lastErr = insertErr?.message ?? 'Gagal mendaftarkan member.'
                break
            }

            if (!created) {
                throw new Error(lastErr ?? 'Gagal mendaftarkan member baru.')
            }

            await linkMemberToBooking(created)
            setJustCreatedMember(created)
            setMember(created)
            setMemberCode(created.member_code)
            showMsg('ok', `Member ${created.full_name} (${created.member_code}) aktif & terhubung ke booking ini!`)
        } catch (err) {
            showMsg('err', err instanceof Error ? err.message : 'Gagal mendaftarkan member.')
        } finally {
            setBusy(null)
        }
    }

    const handleLinkExisting = async (target: MpcMember) => {
        setBusy(`link-${target.id}`)
        setFeedback(null)
        try {
            await linkMemberToBooking(target)
            setMember(target)
            setMemberCode(target.member_code)
            showMsg('ok', `Booking dihubungkan ke ${target.full_name} (${target.member_code}).`)
        } catch (err) {
            showMsg('err', err instanceof Error ? err.message : 'Gagal menghubungkan member.')
        } finally {
            setBusy(null)
        }
    }

    const handleLogAction = async (
        benefitType: MpcBenefitType,
        notes: string,
        memberPatch?: Partial<MpcMember>,
    ) => {
        if (!member) return
        setBusy(benefitType)
        setFeedback(null)
        try {
            if (memberPatch) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { error: patchErr } = await (supabase.from('mera_members') as any)
                    .update(memberPatch)
                    .eq('id', member.id)
                if (patchErr) throw new Error(patchErr.message)
            }

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: logErr } = await (supabase.from('mera_member_redemptions') as any).insert({
                member_id: member.id,
                benefit_type: benefitType,
                notes,
                staff_name: staffName,
            })
            if (logErr) throw new Error(logErr.message)

            showMsg('ok', `✓ Tercatat: ${MPC_BENEFIT_LABELS[benefitType]}`)
            await loadMemberByCode(member.member_code)
        } catch (err) {
            showMsg('err', err instanceof Error ? err.message : 'Gagal menyimpan aksi.')
        } finally {
            setBusy(null)
        }
    }

    const handleStudioStamp = async (delta: 1 | 2) => {
        if (!member) return
        const next = Math.min(MPC_STUDIO_STAMP_TARGET, member.studio_stamps + delta)
        const gained = next - member.studio_stamps
        if (gained <= 0) {
            showMsg('err', 'Stamp Studio sudah penuh (5/5).')
            return
        }
        await handleLogAction(
            'studio_stamp_add',
            `POS Booking (${registration.session_id ?? registration.customer_name}) +${gained} Stamp Studio (${member.studio_stamps} → ${next})`,
            {
                studio_stamps: next,
                has_vip_badge: member.has_vip_badge || next >= MPC_STUDIO_STAMP_TARGET,
            },
        )
    }

    const handleRemoveStudioStamp = async () => {
        if (!member || member.studio_stamps <= 0) return
        const reason = window.prompt('Alasan koreksi -1 Stamp Studio:', 'Salah pencet / koreksi POS')
        if (reason === null) return
        const next = member.studio_stamps - 1
        await handleLogAction(
            'studio_stamp_remove',
            `Koreksi POS -1 Stamp Studio (${member.studio_stamps} → ${next}) — ${reason.trim() || 'Koreksi kru'}`,
            {
                studio_stamps: next,
                has_vip_badge: next >= MPC_STUDIO_STAMP_TARGET || member.hause_stamps >= MPC_HAUSE_STAMP_TARGET,
            },
        )
    }

    const handleCopyActivationDm = async (target: MpcMember) => {
        const text = buildActivationDmTemplate(target, portalOrigin)
        try {
            await navigator.clipboard.writeText(text)
        } catch {
            const ta = document.createElement('textarea')
            ta.value = text
            document.body.appendChild(ta)
            ta.select()
            document.execCommand('copy')
            document.body.removeChild(ta)
        }
        setCopiedDm(true)
        window.setTimeout(() => setCopiedDm(false), 2200)
    }

    const hasClaimedDailyToday = redemptions.some(r => {
        if (
            r.benefit_type !== 'weekday_free_5min' &&
            r.benefit_type !== 'weekday_free_print' &&
            r.benefit_type !== 'weekend_free_print'
        )
            return false
        const rWib = new Date(new Date(r.redeemed_at).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10)
        return rWib === todayWib
    })

    return (
        <div
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                zIndex: 1850,
                background: 'rgba(0,0,0,0.75)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 18,
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: 480,
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    background: 'var(--mera-surface)',
                    border: '1px solid rgba(212, 168, 83, 0.42)',
                    borderRadius: 22,
                    padding: 22,
                    color: 'var(--mera-text-primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
                }}
            >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: 'var(--mera-gold)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Award size={13} /> MÉRA MEMBER CARD · POS
                        </div>
                        <h3 style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 800 }}>
                            {justCreatedMember
                                ? 'Member Berhasil Diaktifkan!'
                                : memberCode
                                ? 'Input Stamp & Benefit Member'
                                : 'Ubah Booking Jadi Member'}
                        </h3>
                        <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                            Booking: <strong>{registration.customer_name}</strong>
                            {registration.preferred_time ? ` · ${registration.preferred_time}` : ' · OTS'}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            background: 'var(--mera-surface-raised)',
                            border: '1px solid var(--mera-border)',
                            color: 'var(--mera-text-secondary)',
                            borderRadius: 10,
                            padding: 6,
                            cursor: 'pointer',
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {feedback && (
                    <div
                        style={{
                            padding: '10px 12px',
                            borderRadius: 12,
                            fontSize: 12.5,
                            fontWeight: 600,
                            background: feedback.type === 'ok' ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)',
                            border: `1px solid ${feedback.type === 'ok' ? 'rgba(52,211,153,0.4)' : 'rgba(248,113,113,0.4)'}`,
                            color: feedback.type === 'ok' ? '#6EE7B7' : '#FCA5A5',
                        }}
                    >
                        {feedback.text}
                    </div>
                )}

                {/* ── VIEW 1: SUCCESS QR AFTER QUICK REGISTER ── */}
                {justCreatedMember ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
                        <div style={{ background: '#FFFFFF', padding: 14, borderRadius: 16 }}>
                            <QRCode
                                value={`${portalOrigin}/member/card/${justCreatedMember.member_code}`}
                                size={168}
                                bgColor="#FFFFFF"
                                fgColor="#2C1810"
                            />
                        </div>
                        <div style={{ fontSize: 13 }}>
                            <strong style={{ color: 'var(--mera-gold)', fontFamily: 'monospace', fontSize: 15 }}>
                                {justCreatedMember.member_code}
                            </strong>
                            <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                                Aktif s/d {formatMpcDateId(justCreatedMember.valid_until)} · Awal: 2 Stamp Hause + 1 Stamp Studio
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                            <button
                                type="button"
                                onClick={() => void handleCopyActivationDm(justCreatedMember)}
                                style={{
                                    width: '100%',
                                    padding: '10px 14px',
                                    borderRadius: 12,
                                    border: '1px solid var(--mera-border)',
                                    background: copiedDm ? '#065F46' : 'var(--mera-surface-raised)',
                                    color: copiedDm ? '#FFF' : 'var(--mera-text-primary)',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                }}
                            >
                                {copiedDm ? <Check size={14} /> : <Copy size={14} />}
                                {copiedDm ? 'Link Aktivasi IG DM Tersalin!' : 'Salin Link Aktivasi ke IG DM'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setJustCreatedMember(null)}
                                style={{
                                    width: '100%',
                                    padding: '11px 14px',
                                    borderRadius: 12,
                                    border: 'none',
                                    background: 'var(--mera-accent)',
                                    color: '#FFF',
                                    fontSize: 13,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                }}
                            >
                                Lanjut Input Stamp / Benefit Sesi Ini →
                            </button>
                        </div>
                    </div>
                ) : memberCode ? (
                    /* ── VIEW 2: INPUT STAMP & BENEFIT (FOR MEMBER BOOKING CARD) ── */
                    loading ? (
                        <div style={{ padding: 28, textAlign: 'center', fontSize: 13, color: 'var(--mera-text-secondary)' }}>
                            Memuat data Méra Member Card...
                        </div>
                    ) : member ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {/* Member Summary Card */}
                            <div
                                style={{
                                    background: 'linear-gradient(135deg, rgba(122,40,50,0.22) 0%, rgba(44,24,16,0.28) 100%)',
                                    border: '1px solid rgba(212,168,83,0.4)',
                                    borderRadius: 16,
                                    padding: '12px 14px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 10,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: 15, fontWeight: 800 }}>{member.full_name}</div>
                                    <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                                        @{member.instagram_handle} ·{' '}
                                        <span style={{ fontFamily: 'monospace', color: 'var(--mera-gold)', fontWeight: 700 }}>
                                            {member.member_code}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 3 }}>
                                        Status:{' '}
                                        <strong style={{ color: getEffectiveMemberStatus(member) === 'active' ? '#34D399' : '#FBBF24' }}>
                                            {getEffectiveMemberStatus(member).toUpperCase()}
                                        </strong>
                                        {member.valid_until && ` · s/d ${formatMpcDateId(member.valid_until)}`}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <div style={{ textAlign: 'center', background: 'rgba(0,0,0,0.24)', padding: '6px 10px', borderRadius: 10 }}>
                                        <div style={{ fontSize: 9.5, color: 'var(--mera-text-secondary)', fontWeight: 700 }}>STUDIO</div>
                                        <div style={{ fontSize: 16, fontWeight: 900, color: '#F5D08A' }}>
                                            {member.studio_stamps}/{MPC_STUDIO_STAMP_TARGET}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'center', background: 'rgba(0,0,0,0.24)', padding: '6px 10px', borderRadius: 10 }}>
                                        <div style={{ fontSize: 9.5, color: 'var(--mera-text-secondary)', fontWeight: 700 }}>HAUSE</div>
                                        <div style={{ fontSize: 16, fontWeight: 900, color: '#FCA5A5' }}>
                                            {member.hause_stamps}/{MPC_HAUSE_STAMP_TARGET}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* 1. INPUT STAMP STUDIO */}
                            <div style={{ background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 14, padding: 14 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <div>
                                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--mera-gold)', letterSpacing: '0.06em' }}>
                                            1. INPUT STAMP STUDIO
                                        </div>
                                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                                            Rekomendasi hari ini ({todayDayType === 'weekday' ? 'Weekday Sen–Kam' : 'Weekend Jum–Min'}):{' '}
                                            <strong>+{recommendedStudioStamp} Stamp</strong>
                                        </div>
                                    </div>
                                    {member.studio_stamps > 0 && (
                                        <button
                                            type="button"
                                            disabled={busy !== null}
                                            onClick={() => void handleRemoveStudioStamp()}
                                            style={{
                                                padding: '5px 9px',
                                                borderRadius: 8,
                                                border: '1px solid rgba(248,113,113,0.45)',
                                                background: 'rgba(239,68,68,0.12)',
                                                color: '#FCA5A5',
                                                fontSize: 11,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            −1 Koreksi
                                        </button>
                                    )}
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                    <button
                                        type="button"
                                        disabled={busy !== null || member.studio_stamps >= MPC_STUDIO_STAMP_TARGET}
                                        onClick={() => void handleStudioStamp(2)}
                                        style={{
                                            padding: '11px 12px',
                                            borderRadius: 12,
                                            border: recommendedStudioStamp === 2 ? 'none' : '1px solid var(--mera-border)',
                                            background: recommendedStudioStamp === 2 ? 'var(--mera-accent)' : 'var(--mera-surface)',
                                            color: recommendedStudioStamp === 2 ? '#FFF' : 'var(--mera-text-primary)',
                                            fontSize: 13,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            opacity: member.studio_stamps >= MPC_STUDIO_STAMP_TARGET ? 0.5 : 1,
                                        }}
                                    >
                                        +2 Stamp (Weekday)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy !== null || member.studio_stamps >= MPC_STUDIO_STAMP_TARGET}
                                        onClick={() => void handleStudioStamp(1)}
                                        style={{
                                            padding: '11px 12px',
                                            borderRadius: 12,
                                            border: recommendedStudioStamp === 1 ? 'none' : '1px solid var(--mera-border)',
                                            background: recommendedStudioStamp === 1 ? 'var(--mera-accent)' : 'var(--mera-surface)',
                                            color: recommendedStudioStamp === 1 ? '#FFF' : 'var(--mera-text-primary)',
                                            fontSize: 13,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            opacity: member.studio_stamps >= MPC_STUDIO_STAMP_TARGET ? 0.5 : 1,
                                        }}
                                    >
                                        +1 Stamp (Weekend)
                                    </button>
                                </div>
                            </div>

                            {/* 2. KLAIM BENEFIT HARIAN STUDIO */}
                            <div style={{ background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 14, padding: 14 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--mera-accent-bright)', letterSpacing: '0.06em' }}>
                                        2. KLAIM BENEFIT HARIAN STUDIO
                                    </div>
                                    {hasClaimedDailyToday && (
                                        <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'rgba(16,185,129,0.18)', color: '#6EE7B7' }}>
                                            ✓ Sudah Hari Ini
                                        </span>
                                    )}
                                </div>

                                {!hasClaimedDailyToday && (
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                        {todayDayType === 'weekday' ? (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={busy !== null}
                                                    onClick={() =>
                                                        void handleLogAction('weekday_free_5min', `Klaim POS Booking (${todayWib})`)
                                                    }
                                                    style={{
                                                        flex: 1,
                                                        padding: '10px 12px',
                                                        borderRadius: 10,
                                                        border: 'none',
                                                        background: 'var(--mera-accent)',
                                                        color: '#FFF',
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    ⏱ Weekday: Free 5 Menit
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy !== null}
                                                    onClick={() =>
                                                        void handleLogAction('weekday_free_print', `Klaim POS Booking (${todayWib})`)
                                                    }
                                                    style={{
                                                        flex: 1,
                                                        padding: '10px 12px',
                                                        borderRadius: 10,
                                                        border: '1px solid var(--mera-accent-bright)',
                                                        background: 'var(--mera-surface)',
                                                        color: 'var(--mera-text-primary)',
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    🖨 Weekday: Free 1 Print
                                                </button>
                                            </>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={busy !== null}
                                                onClick={() =>
                                                    void handleLogAction('weekend_free_print', `Klaim POS Booking (${todayWib})`)
                                                }
                                                style={{
                                                    width: '100%',
                                                    padding: '10px 12px',
                                                    borderRadius: 10,
                                                    border: 'none',
                                                    background: 'var(--mera-accent)',
                                                    color: '#FFF',
                                                    fontSize: 12.5,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                🖨 Weekend: Free 1 Print
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Extra / Birthday quick pills */}
                                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                                    {isBirthdayTreatEligible(member.birth_date) && (
                                        <button
                                            type="button"
                                            disabled={busy !== null}
                                            onClick={() =>
                                                void handleLogAction('birthday_treat', 'Birthday Treat (Verifikasi KTP/SIM/Kartu Pelajar)')
                                            }
                                            style={{
                                                flex: 1,
                                                padding: '8px 10px',
                                                borderRadius: 10,
                                                border: '1px solid rgba(244,114,182,0.5)',
                                                background: 'rgba(244,114,182,0.14)',
                                                color: '#FBCFE8',
                                                fontSize: 11.5,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            🎂 Birthday Treat
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={busy !== null}
                                        onClick={() =>
                                            void handleLogAction('review_follow_print', 'Extra Reward: Review Maps + Follow IG')
                                        }
                                        style={{
                                            flex: 1,
                                            padding: '8px 10px',
                                            borderRadius: 10,
                                            border: '1px solid var(--mera-border)',
                                            background: 'var(--mera-surface)',
                                            color: 'var(--mera-text-secondary)',
                                            fontSize: 11.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        ⭐ Extra Reward (1 Print)
                                    </button>
                                </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose()
                                        onOpenMembersTab()
                                    }}
                                    style={{
                                        padding: '9px 12px',
                                        borderRadius: 10,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-gold)',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Buka Tab Méra Member Card →
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    style={{
                                        padding: '9px 16px',
                                        borderRadius: 10,
                                        border: 'none',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-primary)',
                                        fontSize: 12.5,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Selesai
                                </button>
                            </div>
                        </div>
                    ) : null
                ) : (
                    /* ── VIEW 3: UPGRADE REGULAR BOOKING -> MEMBER (REGISTER NEW OR LINK EXISTING) ── */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: 'var(--mera-surface-raised)', padding: 4, borderRadius: 12 }}>
                            <button
                                type="button"
                                onClick={() => setUpgradeTab('register')}
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 9,
                                    border: 'none',
                                    background: upgradeTab === 'register' ? 'var(--mera-accent)' : 'transparent',
                                    color: upgradeTab === 'register' ? '#FFF' : 'var(--mera-text-secondary)',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 5,
                                }}
                            >
                                <UserPlus size={13} /> Daftar Baru (50rb)
                            </button>
                            <button
                                type="button"
                                onClick={() => setUpgradeTab('link')}
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 9,
                                    border: 'none',
                                    background: upgradeTab === 'link' ? 'var(--mera-accent)' : 'transparent',
                                    color: upgradeTab === 'link' ? '#FFF' : 'var(--mera-text-secondary)',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 5,
                                }}
                            >
                                <Search size={13} /> Hubungkan Member Lama
                            </button>
                        </div>

                        {upgradeTab === 'register' ? (
                            <form onSubmit={e => void handleQuickRegisterAndLink(e)} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                                        Nama Lengkap*
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={fullName}
                                        onChange={e => setFullName(e.target.value)}
                                        style={{
                                            width: '100%',
                                            boxSizing: 'border-box',
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: '1px solid var(--mera-border)',
                                            background: 'var(--mera-surface-raised)',
                                            color: 'var(--mera-text-primary)',
                                            fontSize: 13,
                                        }}
                                    />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                                            Instagram Aktif*
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="username"
                                            value={instagram}
                                            onChange={e => setInstagram(e.target.value.replace(/^@+/, ''))}
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                padding: '10px 12px',
                                                borderRadius: 10,
                                                border: '1px solid var(--mera-border)',
                                                background: 'var(--mera-surface-raised)',
                                                color: 'var(--mera-text-primary)',
                                                fontSize: 13,
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                                            Tanggal Lahir*
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={birthDate}
                                            onChange={e => setBirthDate(e.target.value)}
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                padding: '10px 12px',
                                                borderRadius: 10,
                                                border: '1px solid var(--mera-border)',
                                                background: 'var(--mera-surface-raised)',
                                                color: 'var(--mera-text-primary)',
                                                fontSize: 13,
                                            }}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                                        Lokasi / Kru Pengaktif*
                                    </label>
                                    <select
                                        value={activatedBy}
                                        onChange={e => setActivatedBy(e.target.value)}
                                        style={{
                                            width: '100%',
                                            boxSizing: 'border-box',
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: '1px solid var(--mera-border)',
                                            background: 'var(--mera-surface-raised)',
                                            color: 'var(--mera-text-primary)',
                                            fontSize: 13,
                                        }}
                                    >
                                        {MERA_CREW_LOCATIONS.map(loc => (
                                            <option key={loc} value={loc}>
                                                {loc}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', background: 'var(--mera-surface-raised)', padding: '9px 12px', borderRadius: 10, lineHeight: 1.45 }}>
                                    Otomatis aktif <strong>90 hari (Rp {MPC_PRICE_NEW.toLocaleString('id-ID')})</strong>, dapat <strong>2 Stamp Hause + 1 Stamp Studio</strong>, dan booking card ini langsung berubah jadi booking khusus member.
                                </div>

                                <button
                                    type="submit"
                                    disabled={busy !== null}
                                    style={{
                                        marginTop: 2,
                                        width: '100%',
                                        padding: '12px 16px',
                                        borderRadius: 12,
                                        border: 'none',
                                        background: '#10B981',
                                        color: '#06281E',
                                        fontSize: 13,
                                        fontWeight: 800,
                                        cursor: busy !== null ? 'not-allowed' : 'pointer',
                                        opacity: busy !== null ? 0.7 : 1,
                                    }}
                                >
                                    {busy === 'register' ? 'Mengaktifkan...' : 'Aktifkan Member & Ubah Booking Card'}
                                </button>
                            </form>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <input
                                    type="text"
                                    placeholder="Cari Nama, @instagram, atau MERA-26-XXXX..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    style={{
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        padding: '10px 12px',
                                        borderRadius: 10,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-primary)',
                                        fontSize: 13,
                                    }}
                                />

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 260, overflowY: 'auto' }}>
                                    {searching ? (
                                        <div style={{ padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                                            Mencari member...
                                        </div>
                                    ) : searchResults.length === 0 ? (
                                        <div style={{ padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                                            Member tidak ditemukan.
                                        </div>
                                    ) : (
                                        searchResults.map(m => (
                                            <div
                                                key={m.id}
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: 10,
                                                    padding: '10px 12px',
                                                    borderRadius: 12,
                                                    background: 'var(--mera-surface-raised)',
                                                    border: '1px solid var(--mera-border)',
                                                }}
                                            >
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontSize: 13, fontWeight: 700 }}>{m.full_name}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                                        @{m.instagram_handle} · <span style={{ fontFamily: 'monospace', color: 'var(--mera-gold)' }}>{m.member_code}</span>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={busy !== null}
                                                    onClick={() => void handleLinkExisting(m)}
                                                    style={{
                                                        padding: '7px 12px',
                                                        borderRadius: 9,
                                                        border: 'none',
                                                        background: 'var(--mera-accent)',
                                                        color: '#FFF',
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    Hubungkan
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
