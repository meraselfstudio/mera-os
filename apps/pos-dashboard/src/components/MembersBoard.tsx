import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'react-qr-code'
import {
    createPOSClient,
    buildActivationDmTemplate,
    buildRenewalReminderDmTemplate,
    calculateStudioStamps,
    formatMpcDateId,
    formatMpcDateSlash,
    generateMemberCode,
    getCardDesignMeta,
    getDailyBenefitDayType,
    getEffectiveMemberStatus,
    getRenewalPrice,
    getWibTodayString,
    isBirthdayTreatEligible,
    isExpiringSoon,
    MERA_CREW_LOCATIONS,
    MERA_MEMBER_STORAGE_BUCKET,
    MPC_BENEFIT_LABELS,
    MPC_CARD_DESIGNS,
    MPC_DURATION_DAYS,
    MPC_HAUSE_STAMP_TARGET,
    MPC_PRICE_EARLY_RENEWAL,
    MPC_PRICE_NEW,
    MPC_PRICE_RENEWAL,
    MPC_STUDIO_STAMP_TARGET,
    normalizeInstagramHandle,
    type MpcBenefitType,
    type MpcCardDesign,
    type MpcMember,
    type MpcRedemption,
    type MpcStampClaimWithMember,
} from '@mera/supabase'
import {
    Award,
    Check,
    CheckCircle2,
    Copy,
    ExternalLink,
    Printer,
    Receipt,
    RefreshCw,
    RotateCw,
    Search,
    Trash2,
    Upload,
    UserPlus,
    X,
    XCircle,
    ZoomIn,
} from 'lucide-react'
import MemberCard from './MemberCard'
import CardPrint4RModal from './CardPrint4RModal'

const supabase = createPOSClient()

interface MembersBoardProps {
    staffName: string
    defaultCrewLocation?: string
}

type StatusFilter = 'all' | 'pending_payment' | 'active' | 'expiring_7' | 'expired'
type SubTab = 'members' | 'receipts'

const BG_DARK = 'var(--mera-surface)'
const SURFACE = 'var(--mera-surface)'
const SURFACE_ALT = 'var(--mera-surface-raised)'
const BORDER = 'var(--mera-border)'
const MAROON = 'var(--mera-accent)'
const MAROON_LIGHT = 'var(--mera-accent-bright)'
const TEXT = 'var(--mera-text-primary)'
const TEXT_MUTED = 'var(--mera-text-secondary)'

export default function MembersBoard({ staffName, defaultCrewLocation }: MembersBoardProps) {
    const [subTab, setSubTab] = useState<SubTab>('members')
    const [members, setMembers] = useState<MpcMember[]>([])
    const [pendingClaims, setPendingClaims] = useState<MpcStampClaimWithMember[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState<StatusFilter>('all')

    // Drawer state
    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
    const [drawerTab, setDrawerTab] = useState<'claim' | 'card' | 'history'>('claim')
    const [previewCardSide, setPreviewCardSide] = useState<'front' | 'back'>('front')
    const [drawerPayMethod, setDrawerPayMethod] = useState<'QRIS' | 'CASH'>('QRIS')
    const [recordStudioTx, setRecordStudioTx] = useState<boolean>(true)
    const [memberRedemptions, setMemberRedemptions] = useState<MpcRedemption[]>([])
    const [busyAction, setBusyAction] = useState<string | null>(null)
    const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
    const [copiedKey, setCopiedKey] = useState<string | null>(null)
    const avatarInputRef = useRef<HTMLInputElement | null>(null)

    // Receipt zoom lightbox & manual stamp override
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null)
    const [stampOverrides, setStampOverrides] = useState<Record<string, 1 | 2>>({})

    // Interactive 3D card flip state
    const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({})
    const [allFlipped, setAllFlipped] = useState(false)

    const toggleCardFlip = (id: string) => {
        setFlippedCards(prev => ({ ...prev, [id]: !prev[id] }))
    }

    const handleToggleFlipAll = () => {
        const next = !allFlipped
        setAllFlipped(next)
        const map: Record<string, boolean> = {}
        for (const m of members) map[m.id] = next
        setFlippedCards(map)
    }

    // Create Member Modal ("Terima Jadi") state
    const [showCreateModal, setShowCreateModal] = useState(false)
    const [newFullName, setNewFullName] = useState('')
    const [newInstagram, setNewInstagram] = useState('')
    const [newBirthDate, setNewBirthDate] = useState('')
    const [newCardDesign, setNewCardDesign] = useState<MpcCardDesign>('minimalist_light')
    const [newActivatedBy, setNewActivatedBy] = useState<string>(defaultCrewLocation ?? MERA_CREW_LOCATIONS[0])
    const [newActivateNow, setNewActivateNow] = useState(true)
    const [newAvatarFile, setNewAvatarFile] = useState<File | null>(null)
    const [creatingMember, setCreatingMember] = useState(false)
    const [createError, setCreateError] = useState<string | null>(null)
    const [createdSuccessMember, setCreatedSuccessMember] = useState<MpcMember | null>(null)

    // Activation crew location selector in Drawer
    const [drawerActivatedBy, setDrawerActivatedBy] = useState<string>(defaultCrewLocation ?? MERA_CREW_LOCATIONS[0])

    // 4R DNP Card Print Modal (2x cards on 4R sheet + photo adjust)
    const [printLabelMember, setPrintLabelMember] = useState<MpcMember | null>(null)

    const showToast = useCallback((type: 'ok' | 'err', text: string) => {
        setToast({ type, text })
        window.setTimeout(() => setToast(prev => (prev?.text === text ? null : prev)), 3200)
    }, [])

    const loadAll = useCallback(async (silent = false) => {
        if (!silent) setLoading(true)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const [{ data: mData }, { data: cData }] = await Promise.all([
                (supabase.from('mera_members') as any)
                    .select('*')
                    .order('created_at', { ascending: false }),
                (supabase.from('mera_member_stamp_claims') as any)
                    .select('*, mera_members(id, member_code, full_name, instagram_handle, hause_stamps, has_vip_badge, status)')
                    .eq('approval_status', 'pending')
                    .order('created_at', { ascending: true }),
            ])

            setMembers((mData ?? []) as MpcMember[])
            setPendingClaims((cData ?? []) as MpcStampClaimWithMember[])
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal memuat data Méra Member Card.')
        } finally {
            setLoading(false)
        }
    }, [showToast])

    const loadAllRef = useRef(loadAll)
    loadAllRef.current = loadAll

    useEffect(() => {
        let mounted = true
        let lastLoadAt = Date.now()

        void loadAllRef.current(false)

        // Silent visibility-aware polling instead of postgres_changes Realtime (no loading flicker)
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible' && mounted && Date.now() - lastLoadAt > 20_000) {
                lastLoadAt = Date.now()
                void loadAllRef.current(true)
            }
        }
        document.addEventListener('visibilitychange', onVisibilityChange)

        const pollId = window.setInterval(() => {
            if (document.visibilityState === 'visible' && mounted) {
                lastLoadAt = Date.now()
                void loadAllRef.current(true)
            }
        }, 60_000)

        return () => {
            mounted = false
            window.clearInterval(pollId)
            document.removeEventListener('visibilitychange', onVisibilityChange)
        }
    }, [])

    const selectedMember = useMemo(
        () => members.find(m => m.id === selectedMemberId) ?? null,
        [members, selectedMemberId],
    )

    const loadMemberRedemptions = useCallback(async (memberId: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data } = await (supabase.from('mera_member_redemptions') as any)
            .select('*')
            .eq('member_id', memberId)
            .order('redeemed_at', { ascending: false })
            .limit(20)
        setMemberRedemptions((data ?? []) as MpcRedemption[])
    }, [])

    useEffect(() => {
        if (selectedMemberId) {
            void loadMemberRedemptions(selectedMemberId)
            const target = members.find(m => m.id === selectedMemberId)
            if (target) {
                setDrawerTab(getEffectiveMemberStatus(target) === 'active' ? 'claim' : 'card')
            }
        } else {
            setMemberRedemptions([])
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedMemberId, loadMemberRedemptions])

    // KPIs
    const kpis = useMemo(() => {
        let active = 0
        let pending = 0
        let expiringSoon = 0
        let expired = 0
        for (const m of members) {
            const st = getEffectiveMemberStatus(m)
            if (st === 'active') {
                active++
                if (isExpiringSoon(m, 7)) expiringSoon++
            } else if (st === 'pending_payment') {
                pending++
            } else {
                expired++
            }
        }
        return { active, pending, expiringSoon, expired }
    }, [members])

    const filteredMembers = useMemo(() => {
        const q = search.trim().toLowerCase().replace(/^@/, '')
        return members.filter(m => {
            const st = getEffectiveMemberStatus(m)
            if (filter === 'pending_payment' && st !== 'pending_payment') return false
            if (filter === 'active' && st !== 'active') return false
            if (filter === 'expiring_7' && !isExpiringSoon(m, 7)) return false
            if (filter === 'expired' && st !== 'expired') return false

            if (!q) return true
            return (
                m.full_name.toLowerCase().includes(q) ||
                m.member_code.toLowerCase().includes(q) ||
                m.instagram_handle.toLowerCase().includes(q)
            )
        })
    }, [members, search, filter])

    // ── Actions ──────────────────────────────────────────────────────────────
    const handleCreateMember = async (e: React.FormEvent) => {
        e.preventDefault()
        setCreateError(null)

        const cleanName = newFullName.trim()
        const cleanIg = normalizeInstagramHandle(newInstagram)
        if (cleanName.length < 2) {
            setCreateError('Nama lengkap minimal 2 karakter.')
            return
        }
        if (cleanIg.length < 2) {
            setCreateError('Username Instagram tidak valid.')
            return
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(newBirthDate)) {
            setCreateError('Pilih tanggal lahir member.')
            return
        }

        setCreatingMember(true)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: existing } = await (supabase.from('mera_members') as any)
                .select('id, member_code')
                .eq('instagram_handle', cleanIg)
                .maybeSingle()

            if (existing) {
                setCreateError(`Username @${cleanIg} sudah terdaftar (${existing.member_code}).`)
                setCreatingMember(false)
                return
            }

            const now = new Date()
            const validUntil = new Date(now.getTime() + MPC_DURATION_DAYS * 24 * 60 * 60 * 1000)

            let created: MpcMember | null = null
            let lastErr: string | null = null

            for (let attempt = 0; attempt < 5; attempt++) {
                const code = generateMemberCode()
                let avatarUrl: string | null = null

                if (newAvatarFile) {
                    const ext = newAvatarFile.name.split('.').pop()?.toLowerCase() || 'jpg'
                    const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg'
                    const path = `avatars/${code}-${Date.now()}.${safeExt}`
                    const { error: upErr } = await supabase.storage
                        .from(MERA_MEMBER_STORAGE_BUCKET)
                        .upload(path, newAvatarFile, { contentType: newAvatarFile.type || 'image/jpeg', upsert: true })
                    if (!upErr) {
                        const { data: pub } = supabase.storage.from(MERA_MEMBER_STORAGE_BUCKET).getPublicUrl(path)
                        avatarUrl = pub.publicUrl
                    }
                }

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { data, error: insertErr } = await (supabase.from('mera_members') as any)
                    .insert({
                        member_code: code,
                        full_name: cleanName,
                        instagram_handle: cleanIg,
                        birth_date: newBirthDate,
                        avatar_url: avatarUrl,
                        card_design: newCardDesign,
                        status: newActivateNow ? 'active' : 'pending_payment',
                        membership_tier_type: 'new',
                        valid_from: newActivateNow ? now.toISOString() : null,
                        valid_until: newActivateNow ? validUntil.toISOString() : null,
                        activated_by: newActivateNow ? newActivatedBy : null,
                        has_official_photo: Boolean(avatarUrl),
                    })
                    .select('*')
                    .single()

                if (!insertErr && data) {
                    created = data as MpcMember
                    break
                }
                if (insertErr?.code === '23505' && insertErr.message.includes('member_code')) {
                    continue
                }
                lastErr = insertErr?.message ?? 'Gagal membuat member.'
                break
            }

            if (!created) {
                setCreateError(lastErr ?? 'Gagal membuat member baru.')
                setCreatingMember(false)
                return
            }

            setShowCreateModal(false)
            setNewFullName('')
            setNewInstagram('')
            setNewBirthDate('')
            setNewActivateNow(true)
            setNewAvatarFile(null)
            showToast('ok', `Member ${created.full_name} (${created.member_code}) berhasil dibuat!`)
            await loadAll()
            setSubTab('members')
            setCreatedSuccessMember(created)
        } catch (err) {
            setCreateError(err instanceof Error ? err.message : 'Gagal membuat member baru.')
        } finally {
            setCreatingMember(false)
        }
    }

    const handleActivateOrRenew = async (member: MpcMember) => {
        setBusyAction('activate')
        try {
            const now = new Date()
            const effectiveStatus = getEffectiveMemberStatus(member)
            const isPending = member.status === 'pending_payment'
            const isEarlyRenewal = !isPending && effectiveStatus === 'active'
            const currentEnd = member.valid_until ? new Date(member.valid_until) : null
            const baseStart =
                isEarlyRenewal && currentEnd && currentEnd.getTime() > now.getTime()
                    ? currentEnd
                    : now
            const nextUntil = new Date(baseStart.getTime() + MPC_DURATION_DAYS * 24 * 60 * 60 * 1000)

            const tierType = isPending ? 'new' : isEarlyRenewal ? 'early_renewal' : 'renewal'

            const updatePayload: Record<string, unknown> = {
                status: 'active',
                membership_tier_type: tierType,
                valid_from: isPending ? now.toISOString() : member.valid_from ?? now.toISOString(),
                valid_until: nextUntil.toISOString(),
                activated_by: isPending ? drawerActivatedBy : member.activated_by ?? drawerActivatedBy,
            }

            // On renewal: give fresh blank stamp slots while carrying over any unfinished stamps from previous period
            if (!isPending) {
                const carryHause =
                    member.hause_stamps > 0 && !member.hause_10_claimed
                        ? Math.min(MPC_HAUSE_STAMP_TARGET, (member.carry_hause_stamps ?? 0) + member.hause_stamps)
                        : member.carry_hause_stamps ?? 0
                const carryStudio =
                    member.studio_stamps > 0 && !member.studio_5_claimed
                        ? Math.min(MPC_STUDIO_STAMP_TARGET, (member.carry_studio_stamps ?? 0) + member.studio_stamps)
                        : member.carry_studio_stamps ?? 0

                Object.assign(updatePayload, {
                    hause_stamps: 0,
                    studio_stamps: 0,
                    hause_10_claimed: false,
                    studio_5_claimed: false,
                    full_collection_claimed: false,
                    carry_hause_stamps: carryHause,
                    carry_studio_stamps: carryStudio,
                    carry_hause_claimed: carryHause > 0 ? false : Boolean(member.carry_hause_claimed),
                    carry_studio_claimed: carryStudio > 0 ? false : Boolean(member.carry_studio_claimed),
                    renewal_count: (member.renewal_count ?? 0) + 1,
                })
            }

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error } = await (supabase.from('mera_members') as any)
                .update(updatePayload)
                .eq('id', member.id)

            if (error) throw new Error(error.message)

            // Log activation / renewal payment into Studio transactions (CASH / QRIS) for Studio Finance & Daily Recap
            const memberPrice = isPending
                ? MPC_PRICE_NEW
                : isEarlyRenewal
                ? MPC_PRICE_EARLY_RENEWAL
                : MPC_PRICE_RENEWAL
            const tierCode = isPending ? 'NEW' : isEarlyRenewal ? 'EARLY' : 'RENEW'
            let txRecorded = false
            if (recordStudioTx) {
                const randTag = Math.random().toString(36).slice(2, 6).toUpperCase()
                const { error: txErr } = await (supabase.from('transactions') as any).insert({
                    session_id: `MPC-${member.member_code}-${tierCode}-${randTag}`,
                    registration_id: null,
                    processed_by: null,
                    selection_start_time: null,
                    total_amount: memberPrice,
                    discount_amount: 0,
                    discount_reason: null,
                    payment_method: drawerPayMethod,
                    status: 'PAID',
                })
                if (txErr) {
                    console.error('[MembersBoard] Failed to record Studio transaction:', txErr)
                } else {
                    txRecorded = true
                }
            }

            // Log renewal transactions in redemptions audit trail
            if (!isPending) {
                const renewalBenefit: MpcBenefitType = isEarlyRenewal
                    ? 'membership_early_renewal_30k'
                    : 'membership_renewal_40k'
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await (supabase.from('mera_member_redemptions') as any).insert({
                    member_id: member.id,
                    benefit_type: renewalBenefit,
                    notes: `${isEarlyRenewal ? 'Early Renewal Rp 30.000' : 'Standard Renewal Rp 40.000'} (${drawerPayMethod}) → aktif s/d ${formatMpcDateId(nextUntil.toISOString())} (${drawerActivatedBy}) · Slot stamp baru aktif (sisa stamp lama tetap diteruskan)`,
                    staff_name: staffName,
                })
            }

            showToast(
                'ok',
                `${member.full_name} aktif hingga ${formatMpcDateId(nextUntil.toISOString())}${
                    txRecorded ? ` · Tercatat di Rekap Studio (${drawerPayMethod} Rp ${memberPrice.toLocaleString('id-ID')})` : ''
                }`
            )
            await Promise.all([loadAll(), loadMemberRedemptions(member.id)])
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal mengaktifkan member.')
        } finally {
            setBusyAction(null)
        }
    }

    const handleUploadAvatar = async (member: MpcMember, file: File) => {
        setBusyAction('avatar')
        try {
            const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
            const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg'
            const path = `avatars/${member.member_code}-${Date.now()}.${safeExt}`

            const { error: upErr } = await supabase.storage
                .from(MERA_MEMBER_STORAGE_BUCKET)
                .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: true })

            if (upErr) throw new Error(upErr.message)

            const { data: pub } = supabase.storage.from(MERA_MEMBER_STORAGE_BUCKET).getPublicUrl(path)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: dbErr } = await (supabase.from('mera_members') as any)
                .update({ avatar_url: pub.publicUrl, has_official_photo: true })
                .eq('id', member.id)

            if (dbErr) throw new Error(dbErr.message)
            showToast('ok', 'Foto profil resmi member berhasil diperbarui.')
            await loadAll()
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal mengunggah foto profil.')
        } finally {
            setBusyAction(null)
            if (avatarInputRef.current) avatarInputRef.current.value = ''
        }
    }

    const handleUpdateCardDesign = async (member: MpcMember, nextDesign: MpcCardDesign) => {
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: dbErr } = await (supabase.from('mera_members') as any)
                .update({ card_design: nextDesign })
                .eq('id', member.id)
            if (dbErr) throw new Error(dbErr.message)
            showToast('ok', `Desain kartu diubah ke ${getCardDesignMeta(nextDesign).label}.`)
            await loadAll()
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal mengubah desain kartu.')
        }
    }

    const handleDeleteMember = async (member: MpcMember) => {
        const confirmed = window.confirm(
            `Hapus member secara permanen dari database?\n\nNama: ${member.full_name}\nInstagram: @${member.instagram_handle}\nKode: ${member.member_code}\n\nSemua riwayat stamp & klaim member ini juga akan ikut terhapus dan tidak bisa dikembalikan.`,
        )
        if (!confirmed) return

        setBusyAction('delete-member')
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: delErr } = await (supabase.from('mera_members') as any)
                .delete()
                .eq('id', member.id)
            if (delErr) throw new Error(delErr.message)

            setSelectedMemberId(null)
            showToast('ok', `Member ${member.full_name} (${member.member_code}) telah dihapus dari database.`)
            await loadAll()
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal menghapus member.')
        } finally {
            setBusyAction(null)
        }
    }

    const handleCopyText = async (key: string, text: string) => {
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
        setCopiedKey(key)
        window.setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2200)
    }

    const handleLogRedemption = async (
        member: MpcMember,
        benefitType: MpcBenefitType,
        notes?: string,
        memberPatch?: Partial<MpcMember>,
    ) => {
        setBusyAction(benefitType)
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
                notes: notes ?? null,
                staff_name: staffName,
            })
            if (logErr) throw new Error(logErr.message)

            showToast('ok', `Tercatat: ${MPC_BENEFIT_LABELS[benefitType]}`)
            await Promise.all([loadAll(), loadMemberRedemptions(member.id)])
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal mencatat klaim.')
        } finally {
            setBusyAction(null)
        }
    }

    const handleAddStudioStamp = async (member: MpcMember, delta: 1 | 2) => {
        const nextStamps = Math.min(MPC_STUDIO_STAMP_TARGET, member.studio_stamps + delta)
        const gained = nextStamps - member.studio_stamps
        if (gained <= 0) {
            showToast('err', 'Stamp Studio sudah penuh (5/5).')
            return
        }
        await handleLogRedemption(
            member,
            'studio_stamp_add',
            `+${gained} Stamp Studio (${member.studio_stamps} → ${nextStamps})`,
            {
                studio_stamps: nextStamps,
                has_vip_badge:
                    member.has_vip_badge ||
                    (nextStamps >= MPC_STUDIO_STAMP_TARGET && member.hause_stamps >= MPC_HAUSE_STAMP_TARGET),
            },
        )
    }

    const handleAddHauseStamp = async (member: MpcMember, delta: 1 | 2) => {
        const nextStamps = Math.min(MPC_HAUSE_STAMP_TARGET, member.hause_stamps + delta)
        const gained = nextStamps - member.hause_stamps
        if (gained <= 0) {
            showToast('err', 'Stamp Hause sudah penuh (10/10).')
            return
        }
        await handleLogRedemption(
            member,
            'hause_stamp_add',
            `Manual +${gained} Stamp Hause (${member.hause_stamps} → ${nextStamps})`,
            {
                hause_stamps: nextStamps,
                has_vip_badge:
                    member.has_vip_badge ||
                    (nextStamps >= MPC_HAUSE_STAMP_TARGET && member.studio_stamps >= MPC_STUDIO_STAMP_TARGET),
            },
        )
    }

    const handleCancelStudioStamp = async (member: MpcMember) => {
        if (member.studio_stamps <= 0) {
            showToast('err', 'Stamp Studio sudah 0.')
            return
        }
        const reason = window.prompt('Alasan hapus / kurangi -1 Stamp Studio:', 'Salah pencet / koreksi kru')
        if (reason === null) return
        const nextStamps = member.studio_stamps - 1
        await handleLogRedemption(
            member,
            'studio_stamp_remove',
            `Koreksi -1 Stamp Studio (${member.studio_stamps} → ${nextStamps}) — Alasan: ${reason.trim() || 'Koreksi kru'}`,
            {
                studio_stamps: nextStamps,
                has_vip_badge: nextStamps >= MPC_STUDIO_STAMP_TARGET || member.hause_stamps >= MPC_HAUSE_STAMP_TARGET,
            },
        )
    }

    const handleCancelHauseStamp = async (member: MpcMember) => {
        if (member.hause_stamps <= 0) {
            showToast('err', 'Stamp Hause sudah 0.')
            return
        }
        const reason = window.prompt('Alasan hapus / kurangi -1 Stamp Hause:', 'Salah pencet / klaim struk dibatalkan')
        if (reason === null) return
        const nextStamps = member.hause_stamps - 1
        await handleLogRedemption(
            member,
            'hause_stamp_remove',
            `Koreksi -1 Stamp Hause (${member.hause_stamps} → ${nextStamps}) — Alasan: ${reason.trim() || 'Koreksi kru'}`,
            {
                hause_stamps: nextStamps,
                has_vip_badge: nextStamps >= MPC_HAUSE_STAMP_TARGET || member.studio_stamps >= MPC_STUDIO_STAMP_TARGET,
            },
        )
    }

    const handleApproveReceipt = async (claim: MpcStampClaimWithMember) => {
        const m = claim.mera_members
        if (!m) {
            showToast('err', 'Data member tidak ditemukan.')
            return
        }
        setBusyAction(`approve-${claim.id}`)
        try {
            const stampsToAdd = stampOverrides[claim.id] ?? (claim.calculated_stamps === 2 ? 2 : 1)
            const nextHause = Math.min(MPC_HAUSE_STAMP_TARGET, m.hause_stamps + stampsToAdd)
            const unlockVip = m.has_vip_badge || nextHause >= MPC_HAUSE_STAMP_TARGET

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: claimErr } = await (supabase.from('mera_member_stamp_claims') as any)
                .update({
                    approval_status: 'approved',
                    calculated_stamps: stampsToAdd,
                })
                .eq('id', claim.id)
            if (claimErr) throw new Error(claimErr.message)

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: memberErr } = await (supabase.from('mera_members') as any)
                .update({
                    hause_stamps: nextHause,
                    has_vip_badge: unlockVip,
                })
                .eq('id', m.id)
            if (memberErr) throw new Error(memberErr.message)

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from('mera_member_redemptions') as any).insert({
                member_id: m.id,
                benefit_type: 'hause_stamp_add',
                notes: `Struk ${claim.receipt_number ?? '-'} (${claim.receipt_date}, Rp ${Number(claim.detected_total).toLocaleString('id-ID')}) → +${stampsToAdd} Stamp (${m.hause_stamps} → ${nextHause})`,
                staff_name: staffName,
            })

            showToast('ok', `Struk ${m.full_name} disetujui (+${stampsToAdd} Stamp Hause).`)
            await loadAll()
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal menyetujui struk.')
        } finally {
            setBusyAction(null)
        }
    }

    const handleRejectReceipt = async (claim: MpcStampClaimWithMember) => {
        setBusyAction(`reject-${claim.id}`)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error } = await (supabase.from('mera_member_stamp_claims') as any)
                .update({ approval_status: 'rejected' })
                .eq('id', claim.id)
            if (error) throw new Error(error.message)
            showToast('ok', 'Klaim struk ditolak.')
            await loadAll()
        } catch (err) {
            showToast('err', err instanceof Error ? err.message : 'Gagal menolak struk.')
        } finally {
            setBusyAction(null)
        }
    }

    const todayWib = getWibTodayString()
    const todayDailyType = getDailyBenefitDayType(todayWib)
    const recommendedStudioStamp = calculateStudioStamps(todayWib)
    const portalOrigin = (import.meta.env.VITE_PORTAL_URL as string | undefined) || 'https://meraselfstudio.com'

    const hasClaimedDailyStudioToday = useMemo(() => {
        return memberRedemptions.some(r => {
            if (
                r.benefit_type !== 'weekday_free_5min' &&
                r.benefit_type !== 'weekday_free_print' &&
                r.benefit_type !== 'weekend_free_print'
            )
                return false
            const rWibDate = new Date(new Date(r.redeemed_at).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10)
            return rWibDate === todayWib
        })
    }, [memberRedemptions, todayWib])

    const hasClaimedSignupFree = useMemo(
        () => memberRedemptions.some(r => r.benefit_type === 'signup_free_5min'),
        [memberRedemptions],
    )

    return (
        <div
            style={{
                background: BG_DARK,
                color: TEXT,
                borderRadius: 20,
                padding: 20,
                minHeight: '75vh',
                border: `1px solid ${BORDER}`,
            }}
        >
            {/* Toast */}
            {toast && (
                <div
                    style={{
                        position: 'fixed',
                        bottom: 24,
                        right: 24,
                        zIndex: 9999,
                        padding: '12px 18px',
                        borderRadius: 14,
                        fontSize: 13,
                        fontWeight: 600,
                        background: toast.type === 'ok' ? '#065F46' : '#991B1B',
                        color: '#FFF',
                        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
                    }}
                >
                    {toast.text}
                </div>
            )}

            {/* Header + Subtabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Award size={20} color={MAROON_LIGHT} />
                        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>
                            Méra Member Card
                        </h2>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 12, color: TEXT_MUTED }}>
                        Member Management
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => {
                            setCreateError(null)
                            setShowCreateModal(true)
                        }}
                        style={{
                            padding: '8px 14px',
                            borderRadius: 10,
                            border: 'none',
                            background: '#10B981',
                            color: '#06281E',
                            fontSize: 13,
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                        }}
                    >
                        <UserPlus size={15} />
                        + Member Baru
                    </button>
                    <button
                        type="button"
                        onClick={() => setSubTab('members')}
                        style={{
                            padding: '8px 14px',
                            borderRadius: 10,
                            border: `1px solid ${subTab === 'members' ? MAROON_LIGHT : BORDER}`,
                            background: subTab === 'members' ? MAROON : SURFACE_ALT,
                            color: subTab === 'members' ? '#FFF' : TEXT,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        Data Member ({members.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setSubTab('receipts')}
                        style={{
                            padding: '8px 14px',
                            borderRadius: 10,
                            border: `1px solid ${subTab === 'receipts' ? MAROON_LIGHT : BORDER}`,
                            background: subTab === 'receipts' ? MAROON : SURFACE_ALT,
                            color: subTab === 'receipts' ? '#FFF' : TEXT,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                        }}
                    >
                        <Receipt size={15} />
                        Verifikasi Struk
                        {pendingClaims.length > 0 && (
                            <span style={{ background: '#F59E0B', color: '#111', borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 800 }}>
                                {pendingClaims.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => void loadAll()}
                        title="Refresh"
                        style={{
                            padding: 8,
                            borderRadius: 10,
                            border: `1px solid ${BORDER}`,
                            background: SURFACE,
                            color: TEXT_MUTED,
                            cursor: 'pointer',
                            display: 'inline-flex',
                        }}
                    >
                        <RefreshCw size={16} />
                    </button>
                </div>
            </div>

            {/* KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
                {[
                    { label: 'Total Member Aktif', value: kpis.active, accent: '#34D399' },
                    { label: 'Menunggu Verifikasi', value: kpis.pending, accent: '#FBBF24' },
                    { label: 'Peringatan H-7 Expired', value: kpis.expiringSoon, accent: '#F87171' },
                    { label: 'Antrean Struk Pending', value: pendingClaims.length, accent: '#C084FC' },
                ].map(kpi => (
                    <div
                        key={kpi.label}
                        style={{
                            background: SURFACE,
                            borderRadius: 16,
                            padding: '14px 16px',
                            border: `1px solid ${BORDER}`,
                        }}
                    >
                        <div style={{ fontSize: 11, color: TEXT_MUTED, fontWeight: 600 }}>{kpi.label}</div>
                        <div style={{ fontSize: 26, fontWeight: 800, color: kpi.accent, marginTop: 4 }}>{kpi.value}</div>
                    </div>
                ))}
            </div>

            {/* SUB-TAB 1: MEMBERS */}
            {subTab === 'members' && (
                <div>
                    {/* Search + Filter */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16, alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: '1 1 240px' }}>
                            <Search size={15} color={TEXT_MUTED} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                            <input
                                type="text"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Cari..."
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '10px 12px 10px 36px',
                                    borderRadius: 12,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE,
                                    color: TEXT,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            />
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {(
                                [
                                    ['all', 'Semua'],
                                    ['pending_payment', 'Pending'],
                                    ['active', 'Aktif'],
                                    ['expiring_7', 'H-7 Expired'],
                                    ['expired', 'Expired'],
                                ] as [StatusFilter, string][]
                            ).map(([k, label]) => (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => setFilter(k)}
                                    style={{
                                        padding: '7px 12px',
                                        borderRadius: 999,
                                        border: `1px solid ${filter === k ? MAROON_LIGHT : BORDER}`,
                                        background: filter === k ? MAROON : SURFACE,
                                        color: filter === k ? '#FFF' : TEXT_MUTED,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {label}
                                </button>
                            ))}

                            <button
                                type="button"
                                onClick={handleToggleFlipAll}
                                style={{
                                    padding: '7px 12px',
                                    borderRadius: 999,
                                    border: `1px solid ${allFlipped ? '#F5D08A' : BORDER}`,
                                    background: allFlipped ? 'rgba(245,208,138,0.16)' : SURFACE,
                                    color: allFlipped ? '#F5D08A' : TEXT,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                }}
                            >
                                <RotateCw size={13} />
                                {allFlipped ? 'Depan Semua' : 'Balik Semua'}
                            </button>
                        </div>
                    </div>

                    {/* Member list — Interactive 3D Physical Member Cards */}
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: 40, color: TEXT_MUTED }}>Memuat daftar member...</div>
                    ) : filteredMembers.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 40, color: TEXT_MUTED, background: SURFACE, borderRadius: 16 }}>
                            Belum ada member pada filter ini.
                        </div>
                    ) : (
                        <>
                            <div style={{ fontSize: 11, color: TEXT_MUTED, marginBottom: 10 }}>
                                Klik kartu untuk membalik dan melihat stamp &amp; milestone. Klik <strong>Kelola</strong> untuk aktivasi atau catat klaim.
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 18 }}>
                                {filteredMembers.map(m => (
                                    <MemberCard
                                        key={m.id}
                                        member={m}
                                        flipped={Boolean(flippedCards[m.id])}
                                        selected={selectedMemberId === m.id}
                                        onToggleFlip={() => toggleCardFlip(m.id)}
                                        onOpenManage={() => setSelectedMemberId(m.id)}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* SUB-TAB 2: RECEIPT CLAIM VERIFICATION QUEUE */}
            {subTab === 'receipts' && (
                <div>
                    {pendingClaims.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 48, color: TEXT_MUTED, background: SURFACE, borderRadius: 16 }}>
                            Semua antrean struk Méra Hause sudah diverifikasi!
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 14 }}>
                            {pendingClaims.map(claim => {
                                const m = claim.mera_members
                                const selectedStamp = stampOverrides[claim.id] ?? (claim.calculated_stamps === 2 ? 2 : 1)
                                return (
                                    <div
                                        key={claim.id}
                                        style={{
                                            background: SURFACE,
                                            borderRadius: 18,
                                            padding: 16,
                                            border: `1px solid ${BORDER}`,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 12,
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: 15 }}>{m?.full_name ?? 'Member'}</div>
                                                <div style={{ fontSize: 12, color: TEXT_MUTED }}>
                                                    @{m?.instagram_handle} • <span style={{ fontFamily: 'monospace', color: '#F5D08A' }}>{m?.member_code}</span>
                                                </div>
                                            </div>
                                            <span
                                                style={{
                                                    fontSize: 10,
                                                    fontWeight: 800,
                                                    padding: '3px 9px',
                                                    borderRadius: 999,
                                                    background: claim.ocr_status === 'verified' ? 'rgba(52,211,153,0.18)' : 'rgba(251,191,36,0.2)',
                                                    color: claim.ocr_status === 'verified' ? '#6EE7B7' : '#FDE68A',
                                                }}
                                            >
                                                {claim.ocr_status === 'verified' ? 'OCR VERIFIED' : 'MANUAL REVIEW'}
                                            </span>
                                        </div>

                                        {/* Receipt thumbnail */}
                                        <div
                                            onClick={() => setZoomImageUrl(claim.receipt_image_url)}
                                            style={{
                                                position: 'relative',
                                                borderRadius: 12,
                                                overflow: 'hidden',
                                                background: '#000',
                                                cursor: 'zoom-in',
                                                height: 190,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                            }}
                                        >
                                            <img
                                                src={claim.receipt_image_url}
                                                alt="Struk Hause"
                                                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                            />
                                            <span
                                                style={{
                                                    position: 'absolute',
                                                    bottom: 8,
                                                    right: 8,
                                                    background: 'rgba(0,0,0,0.7)',
                                                    color: '#FFF',
                                                    fontSize: 11,
                                                    padding: '4px 8px',
                                                    borderRadius: 8,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 4,
                                                }}
                                            >
                                                <ZoomIn size={13} /> Zoom
                                            </span>
                                        </div>

                                        {/* Parsed info */}
                                        <div style={{ background: SURFACE_ALT, borderRadius: 12, padding: 12, fontSize: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                                            <div>
                                                <span style={{ color: TEXT_MUTED }}>Tanggal:</span>{' '}
                                                <strong>{claim.receipt_date}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: TEXT_MUTED }}>Hari:</span>{' '}
                                                <strong style={{ color: claim.day_type === 'weekday' ? '#6EE7B7' : '#FDE68A' }}>
                                                    {claim.day_type.toUpperCase()}
                                                </strong>
                                            </div>
                                            <div>
                                                <span style={{ color: TEXT_MUTED }}>Total OCR:</span>{' '}
                                                <strong>Rp {Number(claim.detected_total).toLocaleString('id-ID')}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: TEXT_MUTED }}>No. Struk:</span>{' '}
                                                <strong>{claim.receipt_number ?? '-'}</strong>
                                            </div>
                                        </div>

                                        {/* Stamp amount override + Approve/Reject */}
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                {([1, 2] as const).map(n => (
                                                    <button
                                                        key={n}
                                                        type="button"
                                                        onClick={() => setStampOverrides(prev => ({ ...prev, [claim.id]: n }))}
                                                        style={{
                                                            padding: '6px 10px',
                                                            borderRadius: 8,
                                                            border: `1px solid ${selectedStamp === n ? MAROON_LIGHT : BORDER}`,
                                                            background: selectedStamp === n ? MAROON : SURFACE_ALT,
                                                            color: '#FFF',
                                                            fontSize: 12,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        +{n} Stamp
                                                    </button>
                                                ))}
                                            </div>

                                            <div style={{ display: 'flex', gap: 8 }}>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null}
                                                    onClick={() => void handleRejectReceipt(claim)}
                                                    style={{
                                                        padding: '8px 12px',
                                                        borderRadius: 10,
                                                        border: '1px solid rgba(248,113,113,0.4)',
                                                        background: 'rgba(239,68,68,0.12)',
                                                        color: '#FCA5A5',
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                    }}
                                                >
                                                    <XCircle size={14} /> Tolak
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null}
                                                    onClick={() => void handleApproveReceipt(claim)}
                                                    style={{
                                                        padding: '8px 14px',
                                                        borderRadius: 10,
                                                        border: 'none',
                                                        background: '#10B981',
                                                        color: '#06281E',
                                                        fontSize: 12,
                                                        fontWeight: 800,
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                    }}
                                                >
                                                    <CheckCircle2 size={14} /> Approve
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* SLIDE-OVER DRAWER: MEMBER ACTIVATION, FULFILLMENT & REDEMPTION LOGGER */}
            {selectedMember && (
                <div
                    onClick={() => setSelectedMemberId(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1000,
                        background: 'rgba(0,0,0,0.65)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        justifyContent: 'flex-end',
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: 480,
                            height: '100%',
                            overflowY: 'auto',
                            background: SURFACE,
                            borderLeft: `1px solid ${BORDER}`,
                            padding: 22,
                            boxSizing: 'border-box',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 18,
                        }}
                    >
                        {/* Drawer Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                {selectedMember.avatar_url ? (
                                    <img
                                        src={selectedMember.avatar_url}
                                        alt={selectedMember.full_name}
                                        style={{ width: 56, height: 56, borderRadius: 16, objectFit: 'cover' }}
                                    />
                                ) : (
                                    <div style={{ width: 56, height: 56, borderRadius: 16, background: MAROON, color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18 }}>
                                        {selectedMember.full_name.slice(0, 2).toUpperCase()}
                                    </div>
                                )}
                                <div>
                                    <div style={{ fontSize: 18, fontWeight: 800 }}>{selectedMember.full_name}</div>
                                    <div style={{ fontSize: 13, color: TEXT_MUTED }}>@{selectedMember.instagram_handle}</div>
                                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                                        <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#F5D08A', fontWeight: 700 }}>
                                            {selectedMember.member_code}
                                        </span>
                                        {selectedMember.has_vip_badge && (
                                            <span style={{ fontSize: 10, fontWeight: 800, background: '#F5D08A', color: '#2C1810', padding: '2px 7px', borderRadius: 999 }}>
                                                ★ VIP
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedMemberId(null)}
                                style={{ background: SURFACE_ALT, border: 'none', color: TEXT_MUTED, borderRadius: 10, padding: 8, cursor: 'pointer' }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Drawer Tab Bar */}
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr 1fr',
                                gap: 6,
                                background: SURFACE_ALT,
                                padding: 4,
                                borderRadius: 12,
                                border: `1px solid ${BORDER}`,
                            }}
                        >
                            {(
                                [
                                    ['claim', 'Stamp & Klaim'],
                                    ['card', 'Kartu & DM'],
                                    ['history', `Riwayat (${memberRedemptions.length})`],
                                ] as const
                            ).map(([tabKey, label]) => (
                                <button
                                    key={tabKey}
                                    type="button"
                                    onClick={() => setDrawerTab(tabKey)}
                                    style={{
                                        padding: '8px 6px',
                                        borderRadius: 9,
                                        border: 'none',
                                        background: drawerTab === tabKey ? MAROON : 'transparent',
                                        color: drawerTab === tabKey ? '#FFF' : TEXT_MUTED,
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        {/* ── TAB 1: STAMP & KLAIM (SUPER SIMPLE COUNTER FLOW) ── */}
                        {drawerTab === 'claim' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                {getEffectiveMemberStatus(selectedMember) !== 'active' && (
                                    <div
                                        style={{
                                            background: 'rgba(245,158,11,0.14)',
                                            border: '1px solid rgba(251,191,36,0.4)',
                                            borderRadius: 14,
                                            padding: 12,
                                            fontSize: 12,
                                            color: '#FDE68A',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 10,
                                        }}
                                    >
                                        <span>Kartu belum aktif. Aktifkan dulu sebelum mencatat klaim.</span>
                                        <button
                                            type="button"
                                            onClick={() => setDrawerTab('card')}
                                            style={{ padding: '6px 10px', borderRadius: 8, border: 'none', background: '#F59E0B', color: '#111', fontSize: 11, fontWeight: 800, cursor: 'pointer', flexShrink: 0 }}
                                        >
                                            Aktifkan
                                        </button>
                                    </div>
                                )}

                                {/* 1. TAMBAH STAMP */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <div style={{ fontSize: 11, fontWeight: 800, color: TEXT_MUTED, letterSpacing: '0.08em' }}>
                                        1. TAMBAH STAMP
                                    </div>

                                    {/* Studio Stamp Card */}
                                    <div style={{ background: SURFACE_ALT, borderRadius: 16, padding: 14, border: `1px solid ${BORDER}` }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700 }}>Self Studio</div>
                                                <div style={{ fontSize: 11, color: TEXT_MUTED }}>
                                                    {selectedMember.studio_stamps} dari {MPC_STUDIO_STAMP_TARGET} stamp
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null || selectedMember.studio_stamps <= 0}
                                                    onClick={() => void handleCancelStudioStamp(selectedMember)}
                                                    title="Cancel / kurangi 1 stamp studio"
                                                    style={{
                                                        padding: '8px 10px',
                                                        borderRadius: 10,
                                                        border: '1px solid rgba(248,113,113,0.35)',
                                                        background: 'rgba(239,68,68,0.12)',
                                                        color: selectedMember.studio_stamps <= 0 ? TEXT_MUTED : '#FCA5A5',
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: selectedMember.studio_stamps <= 0 ? 'not-allowed' : 'pointer',
                                                        opacity: selectedMember.studio_stamps <= 0 ? 0.45 : 1,
                                                    }}
                                                >
                                                    -1
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null || selectedMember.studio_stamps >= MPC_STUDIO_STAMP_TARGET}
                                                    onClick={() => void handleAddStudioStamp(selectedMember, recommendedStudioStamp)}
                                                    style={{
                                                        padding: '8px 14px',
                                                        borderRadius: 10,
                                                        border: 'none',
                                                        background: selectedMember.studio_stamps >= MPC_STUDIO_STAMP_TARGET ? SURFACE : '#10B981',
                                                        color: selectedMember.studio_stamps >= MPC_STUDIO_STAMP_TARGET ? TEXT_MUTED : '#06281E',
                                                        fontSize: 12,
                                                        fontWeight: 800,
                                                        cursor: selectedMember.studio_stamps >= MPC_STUDIO_STAMP_TARGET ? 'not-allowed' : 'pointer',
                                                    }}
                                                >
                                                    +1 Stamp / Sesi
                                                </button>
                                            </div>
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                                            {Array.from({ length: MPC_STUDIO_STAMP_TARGET }, (_, i) => {
                                                const n = i + 1
                                                const filled = n <= selectedMember.studio_stamps
                                                return (
                                                    <div
                                                        key={n}
                                                        style={{
                                                            height: 8,
                                                            borderRadius: 999,
                                                            background: filled ? '#F5D08A' : 'rgba(255,255,255,0.08)',
                                                        }}
                                                    />
                                                )
                                            })}
                                        </div>
                                    </div>

                                    {/* Hause Stamp Card */}
                                    <div style={{ background: SURFACE_ALT, borderRadius: 16, padding: 14, border: `1px solid ${BORDER}` }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700 }}>Méra Hause (Kafe)</div>
                                                <div style={{ fontSize: 11, color: TEXT_MUTED }}>
                                                    {selectedMember.hause_stamps} dari {MPC_HAUSE_STAMP_TARGET} stamp
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null || selectedMember.hause_stamps <= 0}
                                                    onClick={() => void handleCancelHauseStamp(selectedMember)}
                                                    title="Cancel / kurangi 1 stamp hause"
                                                    style={{
                                                        padding: '7px 10px',
                                                        borderRadius: 10,
                                                        border: '1px solid rgba(248,113,113,0.35)',
                                                        background: 'rgba(239,68,68,0.12)',
                                                        color: selectedMember.hause_stamps <= 0 ? TEXT_MUTED : '#FCA5A5',
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: selectedMember.hause_stamps <= 0 ? 'not-allowed' : 'pointer',
                                                        opacity: selectedMember.hause_stamps <= 0 ? 0.45 : 1,
                                                    }}
                                                >
                                                    -1
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null || selectedMember.hause_stamps >= MPC_HAUSE_STAMP_TARGET}
                                                    onClick={() => void handleAddHauseStamp(selectedMember, 1)}
                                                    style={{
                                                        padding: '7px 12px',
                                                        borderRadius: 10,
                                                        border: `1px solid ${BORDER}`,
                                                        background: SURFACE,
                                                        color: TEXT,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: selectedMember.hause_stamps >= MPC_HAUSE_STAMP_TARGET ? 'not-allowed' : 'pointer',
                                                    }}
                                                >
                                                    +1
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyAction !== null || selectedMember.hause_stamps >= MPC_HAUSE_STAMP_TARGET}
                                                    onClick={() => void handleAddHauseStamp(selectedMember, 2)}
                                                    style={{
                                                        padding: '7px 12px',
                                                        borderRadius: 10,
                                                        border: `1px solid ${BORDER}`,
                                                        background: SURFACE,
                                                        color: TEXT,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: selectedMember.hause_stamps >= MPC_HAUSE_STAMP_TARGET ? 'not-allowed' : 'pointer',
                                                    }}
                                                >
                                                    +2
                                                </button>
                                            </div>
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 4 }}>
                                            {Array.from({ length: MPC_HAUSE_STAMP_TARGET }, (_, i) => {
                                                const n = i + 1
                                                const filled = n <= selectedMember.hause_stamps
                                                return (
                                                    <div
                                                        key={n}
                                                        style={{
                                                            height: 8,
                                                            borderRadius: 999,
                                                            background: filled ? MAROON_LIGHT : 'rgba(255,255,255,0.08)',
                                                        }}
                                                    />
                                                )
                                            })}
                                        </div>
                                    </div>
                                </div>

                                {/* 2. KLAIM BENEFIT */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div style={{ fontSize: 11, fontWeight: 800, color: TEXT_MUTED, letterSpacing: '0.08em' }}>
                                        2. KLAIM BENEFIT
                                    </div>

                                    {/* Daily Studio Benefit */}
                                    <div
                                        style={{
                                            background: SURFACE_ALT,
                                            borderRadius: 14,
                                            padding: '12px 14px',
                                            border: `1px solid ${hasClaimedDailyStudioToday ? 'rgba(52,211,153,0.35)' : BORDER}`,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 10,
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700 }}>
                                                    {todayDailyType === 'weekday' ? 'Weekday (Sen–Kam): Pilih Salah Satu' : 'Weekend (Jum–Min): Free 1 Print'}
                                                </div>
                                                <div style={{ fontSize: 11, color: TEXT_MUTED }}>
                                                    Benefit harian studio (maks. 1x/hari paket reguler)
                                                </div>
                                            </div>
                                            {hasClaimedDailyStudioToday && (
                                                <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(16,185,129,0.18)', color: '#6EE7B7' }}>
                                                    ✓ Sudah Hari Ini
                                                </span>
                                            )}
                                        </div>
                                        {!hasClaimedDailyStudioToday && (
                                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                                {todayDailyType === 'weekday' ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={busyAction !== null}
                                                            onClick={() =>
                                                                void handleLogRedemption(
                                                                    selectedMember,
                                                                    'weekday_free_5min',
                                                                    `Klaim Weekday Free 5 Menit (${todayWib})`,
                                                                )
                                                            }
                                                            style={{
                                                                flex: 1,
                                                                padding: '9px 12px',
                                                                borderRadius: 10,
                                                                border: 'none',
                                                                background: MAROON,
                                                                color: '#FFF',
                                                                fontSize: 12,
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            ⏱ Free 5 Menit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={busyAction !== null}
                                                            onClick={() =>
                                                                void handleLogRedemption(
                                                                    selectedMember,
                                                                    'weekday_free_print',
                                                                    `Klaim Weekday Free 1 Print (${todayWib})`,
                                                                )
                                                            }
                                                            style={{
                                                                flex: 1,
                                                                padding: '9px 12px',
                                                                borderRadius: 10,
                                                                border: `1px solid ${MAROON_LIGHT}`,
                                                                background: SURFACE,
                                                                color: TEXT,
                                                                fontSize: 12,
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            🖨 Free 1 Print
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={busyAction !== null}
                                                        onClick={() =>
                                                            void handleLogRedemption(
                                                                selectedMember,
                                                                'weekend_free_print',
                                                                `Klaim Weekend Free 1 Print (${todayWib})`,
                                                            )
                                                        }
                                                        style={{
                                                            width: '100%',
                                                            padding: '9px 14px',
                                                            borderRadius: 10,
                                                            border: 'none',
                                                            background: MAROON,
                                                            color: '#FFF',
                                                            fontSize: 12,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        🖨 Klaim Free 1 Print
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Birthday Treat (highlighted when eligible) */}
                                    {isBirthdayTreatEligible(selectedMember.birth_date) && (
                                        <div
                                            style={{
                                                background: 'rgba(244,114,182,0.14)',
                                                borderRadius: 14,
                                                padding: '12px 14px',
                                                border: '1px solid rgba(244,114,182,0.45)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: 10,
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700, color: '#FBCFE8' }}>🎂 Birthday Treat</div>
                                                <div style={{ fontSize: 11, color: '#F9A8D4' }}>Cek KTP/SIM/Kartu Pelajar (H-3 s/d H+3)</div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={busyAction !== null}
                                                onClick={() => void handleLogRedemption(selectedMember, 'birthday_treat', 'Verifikasi KTP/SIM/Kartu Pelajar')}
                                                style={{
                                                    padding: '8px 14px',
                                                    borderRadius: 10,
                                                    border: 'none',
                                                    background: '#EC4899',
                                                    color: '#FFF',
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                Klaim
                                            </button>
                                        </div>
                                    )}

                                    {/* Signup Free 5m */}
                                    <div
                                        style={{
                                            background: SURFACE_ALT,
                                            borderRadius: 14,
                                            padding: '12px 14px',
                                            border: `1px solid ${BORDER}`,
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 10,
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 700 }}>Foto Profil Kartu (5 Menit)</div>
                                            <div style={{ fontSize: 11, color: TEXT_MUTED }}>Bonus 1x untuk member baru</div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={busyAction !== null || hasClaimedSignupFree}
                                            onClick={() => void handleLogRedemption(selectedMember, 'signup_free_5min')}
                                            style={{
                                                padding: '8px 14px',
                                                borderRadius: 10,
                                                border: `1px solid ${BORDER}`,
                                                background: hasClaimedSignupFree ? 'rgba(16,185,129,0.18)' : SURFACE,
                                                color: hasClaimedSignupFree ? '#6EE7B7' : TEXT,
                                                fontSize: 12,
                                                fontWeight: 700,
                                                cursor: hasClaimedSignupFree ? 'not-allowed' : 'pointer',
                                                flexShrink: 0,
                                            }}
                                        >
                                            {hasClaimedSignupFree ? '✓ Sudah' : 'Klaim'}
                                        </button>
                                    </div>

                                    {/* Special Event: Exclusive Photobooth Rental Discount */}
                                    <div
                                        style={{
                                            background: SURFACE_ALT,
                                            borderRadius: 14,
                                            padding: '12px 14px',
                                            border: `1px solid ${BORDER}`,
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 10,
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 700 }}>🎉 Special Event (Sewa Photobooth)</div>
                                            <div style={{ fontSize: 11, color: TEXT_MUTED }}>Diskon eksklusif member untuk sewa Photobooth Méra</div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={busyAction !== null}
                                            onClick={() => void handleLogRedemption(selectedMember, 'special_event_treat', 'Diskon eksklusif sewa Photobooth Méra')}
                                            style={{
                                                padding: '8px 14px',
                                                borderRadius: 10,
                                                border: `1px solid ${BORDER}`,
                                                background: SURFACE,
                                                color: TEXT,
                                                fontSize: 12,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                flexShrink: 0,
                                            }}
                                        >
                                            Catat
                                        </button>
                                    </div>
                                </div>

                                {/* 3. HADIAH MILESTONE & FULL COLLECTION */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div style={{ fontSize: 11, fontWeight: 800, color: TEXT_MUTED, letterSpacing: '0.08em' }}>
                                        3. HADIAH MILESTONE &amp; FULL COLLECTION
                                    </div>

                                    {(
                                        [
                                            {
                                                key: 'studio_5_claimed',
                                                title: '📷 Studio #5 — Free Sesi + Produk Hause',
                                                sub: 'Hadiah akhir 5 Stamp Méra Self Studio',
                                                progress: `${selectedMember.studio_stamps}/5`,
                                                claimed: selectedMember.studio_5_claimed,
                                                ready: selectedMember.studio_stamps >= 5,
                                                benefit: 'studio_milestone_5' as MpcBenefitType,
                                                unlockVip: false,
                                            },
                                            {
                                                key: 'hause_10_claimed',
                                                title: '☕ Kafe #10 — Free Sesi + Produk Hause',
                                                sub: 'Hadiah akhir 10 Stamp Méra Hause (≥50K=+1, ≥150K=+2)',
                                                progress: `${selectedMember.hause_stamps}/10`,
                                                claimed: selectedMember.hause_10_claimed,
                                                ready: selectedMember.hause_stamps >= 10,
                                                benefit: 'hause_milestone_10' as MpcBenefitType,
                                                unlockVip: false,
                                            },
                                            {
                                                key: 'full_collection_claimed',
                                                title: '🎁 Full Collection (5+10) — Merch Eksklusif + VIP',
                                                sub: 'Bonus tambahan saat Studio (5/5) & Kafe (10/10) penuh',
                                                progress: `${selectedMember.studio_stamps}/5 · ${selectedMember.hause_stamps}/10`,
                                                claimed: Boolean(selectedMember.full_collection_claimed),
                                                ready: selectedMember.studio_stamps >= 5 && selectedMember.hause_stamps >= 10,
                                                benefit: 'full_collection_vip_merch' as MpcBenefitType,
                                                unlockVip: true,
                                            },
                                        ] as const
                                    ).map(ms => (
                                        <div
                                            key={ms.key}
                                            style={{
                                                background: SURFACE_ALT,
                                                borderRadius: 14,
                                                padding: '11px 14px',
                                                border: `1px solid ${ms.claimed ? 'rgba(52,211,153,0.35)' : ms.ready ? 'rgba(245,208,138,0.55)' : BORDER}`,
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: 10,
                                            }}
                                        >
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: 13, fontWeight: 700, color: ms.claimed ? '#6EE7B7' : ms.ready ? '#F5D08A' : TEXT }}>
                                                    {ms.title}
                                                </div>
                                                <div style={{ fontSize: 11, color: TEXT_MUTED }}>{ms.sub}</div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={ms.claimed || !ms.ready || busyAction !== null}
                                                onClick={() =>
                                                    void handleLogRedemption(selectedMember, ms.benefit, `Milestone dikunci oleh ${staffName}`, {
                                                        [ms.key]: true,
                                                        ...(ms.unlockVip ? { has_vip_badge: true } : {}),
                                                    })
                                                }
                                                style={{
                                                    padding: '7px 12px',
                                                    borderRadius: 10,
                                                    border: 'none',
                                                    background: ms.claimed
                                                        ? 'rgba(16,185,129,0.18)'
                                                        : ms.ready
                                                        ? '#F5D08A'
                                                        : SURFACE,
                                                    color: ms.claimed
                                                        ? '#6EE7B7'
                                                        : ms.ready
                                                        ? '#2C1810'
                                                        : TEXT_MUTED,
                                                    fontSize: 11,
                                                    fontWeight: 800,
                                                    cursor: ms.claimed || !ms.ready ? 'not-allowed' : 'pointer',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                {ms.claimed ? '✓ Diklaim' : ms.ready ? 'Klaim Hadiah' : ms.progress}
                                            </button>
                                        </div>
                                    ))}

                                    {/* Carry-over stamps from previous renewal period */}
                                    {((selectedMember.carry_studio_stamps ?? 0) > 0 || (selectedMember.carry_hause_stamps ?? 0) > 0) && (
                                        <div
                                            style={{
                                                background: 'rgba(245, 158, 11, 0.1)',
                                                borderRadius: 14,
                                                padding: '11px 14px',
                                                border: '1px solid rgba(251, 191, 36, 0.35)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8,
                                            }}
                                        >
                                            <div style={{ fontSize: 11, fontWeight: 800, color: '#FDE68A', letterSpacing: '0.06em' }}>
                                                🔄 SISA STAMP PERIODE SEBELUMNYA (DITERUSKAN)
                                            </div>
                                            {(selectedMember.carry_studio_stamps ?? 0) > 0 && (
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                                    <span>Studio Lama: <strong>{selectedMember.carry_studio_stamps}/5</strong></span>
                                                    <div style={{ display: 'flex', gap: 6 }}>
                                                        {(selectedMember.carry_studio_stamps ?? 0) < 5 && (
                                                            <button
                                                                type="button"
                                                                disabled={busyAction !== null}
                                                                onClick={() =>
                                                                    void handleLogRedemption(selectedMember, 'studio_stamp_add', `Lanjut +1 Stamp Studio (Periode Sebelumnya)`, {
                                                                        carry_studio_stamps: Math.min(5, (selectedMember.carry_studio_stamps ?? 0) + 1),
                                                                    })
                                                                }
                                                                style={{ padding: '5px 9px', borderRadius: 8, border: 'none', background: '#10B981', color: '#06281E', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                                                            >
                                                                +1
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={Boolean(selectedMember.carry_studio_claimed) || (selectedMember.carry_studio_stamps ?? 0) < 5 || busyAction !== null}
                                                            onClick={() =>
                                                                void handleLogRedemption(selectedMember, 'carry_studio_milestone_5', `Klaim Studio #5 Periode Sebelumnya oleh ${staffName}`, {
                                                                    carry_studio_claimed: true,
                                                                })
                                                            }
                                                            style={{ padding: '5px 10px', borderRadius: 8, border: 'none', background: selectedMember.carry_studio_claimed ? 'rgba(16,185,129,0.2)' : '#F5D08A', color: selectedMember.carry_studio_claimed ? '#6EE7B7' : '#2C1810', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                                                        >
                                                            {selectedMember.carry_studio_claimed ? '✓ Diklaim' : 'Klaim'}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                            {(selectedMember.carry_hause_stamps ?? 0) > 0 && (
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                                    <span>Kafe Lama: <strong>{selectedMember.carry_hause_stamps}/10</strong></span>
                                                    <div style={{ display: 'flex', gap: 6 }}>
                                                        {(selectedMember.carry_hause_stamps ?? 0) < 10 && (
                                                            <button
                                                                type="button"
                                                                disabled={busyAction !== null}
                                                                onClick={() =>
                                                                    void handleLogRedemption(selectedMember, 'hause_stamp_add', `Lanjut +1 Stamp Kafe (Periode Sebelumnya)`, {
                                                                        carry_hause_stamps: Math.min(10, (selectedMember.carry_hause_stamps ?? 0) + 1),
                                                                    })
                                                                }
                                                                style={{ padding: '5px 9px', borderRadius: 8, border: 'none', background: '#10B981', color: '#06281E', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                                                            >
                                                                +1
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={Boolean(selectedMember.carry_hause_claimed) || (selectedMember.carry_hause_stamps ?? 0) < 10 || busyAction !== null}
                                                            onClick={() =>
                                                                void handleLogRedemption(selectedMember, 'carry_hause_milestone_10', `Klaim Kafe #10 Periode Sebelumnya oleh ${staffName}`, {
                                                                    carry_hause_claimed: true,
                                                                })
                                                            }
                                                            style={{ padding: '5px 10px', borderRadius: 8, border: 'none', background: selectedMember.carry_hause_claimed ? 'rgba(16,185,129,0.2)' : '#F5D08A', color: selectedMember.carry_hause_claimed ? '#6EE7B7' : '#2C1810', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                                                        >
                                                            {selectedMember.carry_hause_claimed ? '✓ Diklaim' : 'Klaim'}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ── TAB 2: KARTU, AKTIVASI & DM ── */}
                        {drawerTab === 'card' && (() => {
                            const designMeta = getCardDesignMeta(selectedMember.card_design)
                            const isDark = designMeta.isDark
                            const isVintage = designMeta.isVintage
                            const st = getEffectiveMemberStatus(selectedMember)
                            const isActivated = st === 'active'
                            const frontSrc = isActivated
                                ? designMeta.templatePath
                                : designMeta.templatePath.replace(/\.png$/, '-pending.png')
                            const backSrc = designMeta.templatePath.replace(/\.png$/, '-back.png')
                            const stampSrc = isDark ? '/mera-stamp-white.png' : '/mera-stamp-maroon.png'
                            const studioSlots: Array<[number, number]> = isVintage
                                ? [[11.08, 33.32], [24.06, 33.32], [37.02, 33.32], [49.98, 33.32], [62.94, 33.32]]
                                : [[10.45, 30.51], [23.72, 30.51], [36.93, 30.51], [50.2, 30.51], [63.41, 30.51]]
                            const cafeSlots: Array<[number, number]> = isVintage
                                ? [[37.02, 63.3], [50.01, 63.3], [62.97, 63.3], [75.92, 63.3], [88.88, 63.3], [37.02, 83.87], [50.01, 83.87], [62.97, 83.87], [75.92, 83.87], [88.88, 83.87]]
                                : [[34.52, 63.9], [47.79, 63.9], [61.0, 63.9], [74.27, 63.9], [87.48, 63.9], [34.52, 84.73], [47.79, 84.73], [61.0, 84.73], [74.27, 84.73], [87.48, 84.73]]
                            const rots = [-8, 5, -4, 7, -6, 4, -7, 6, -5, 8]
                            const stampW = isVintage ? '11.0%' : '13.2%'
                            const studioCount = Math.min(5, Math.max(0, Number(selectedMember.studio_stamps || 0)))
                            const cafeCount = Math.min(10, Math.max(0, Number(selectedMember.hause_stamps || 0)))

                            return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                {/* Live Digital Card Preview (Front / Back with Dynamic Stamps) */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: 11, fontWeight: 800, color: TEXT_MUTED, letterSpacing: '0.07em' }}>
                                            PREVIEW KARTU DIGITAL ({previewCardSide === 'front' ? 'DEPAN' : 'BELAKANG · STAMP'})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewCardSide(s => (s === 'front' ? 'back' : 'front'))}
                                            style={{
                                                border: `1px solid ${BORDER}`,
                                                background: SURFACE_ALT,
                                                color: TEXT,
                                                borderRadius: 999,
                                                padding: '4px 10px',
                                                fontSize: 11,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            ↻ {previewCardSide === 'front' ? `Lihat Stamp (${studioCount}/5 · ${cafeCount}/10)` : 'Lihat Depan'}
                                        </button>
                                    </div>

                                    <div
                                        onClick={() => setPreviewCardSide(s => (s === 'front' ? 'back' : 'front'))}
                                        style={{
                                            position: 'relative',
                                            width: '100%',
                                            aspectRatio: '1011 / 639',
                                            borderRadius: 12,
                                            overflow: 'hidden',
                                            border: `1px solid ${BORDER}`,
                                            cursor: 'pointer',
                                            background: isDark ? '#1A1818' : '#F4EFE5',
                                        }}
                                    >
                                        <img
                                            src={previewCardSide === 'front' ? frontSrc : backSrc}
                                            alt="Preview Kartu"
                                            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                        />
                                        {previewCardSide === 'front' && selectedMember.avatar_url && (
                                            <div style={{ position: 'absolute', left: '4.5%', top: '21.0%', width: '32.8%', height: '67.4%', borderRadius: 8, overflow: 'hidden' }}>
                                                <img src={selectedMember.avatar_url} alt={selectedMember.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                            </div>
                                        )}
                                        {previewCardSide === 'back' && (
                                            <>
                                                {studioSlots.slice(0, studioCount).map(([cx, cy], idx) => (
                                                    <img
                                                        key={`pos-st-${idx}`}
                                                        src={stampSrc}
                                                        alt=""
                                                        style={{
                                                            position: 'absolute',
                                                            left: `${cx}%`,
                                                            top: `${cy}%`,
                                                            width: stampW,
                                                            height: 'auto',
                                                            transform: `translate(-50%, -50%) rotate(${rots[idx % rots.length]}deg)`,
                                                            pointerEvents: 'none',
                                                        }}
                                                    />
                                                ))}
                                                {cafeSlots.slice(0, cafeCount).map(([cx, cy], idx) => (
                                                    <img
                                                        key={`pos-cf-${idx}`}
                                                        src={stampSrc}
                                                        alt=""
                                                        style={{
                                                            position: 'absolute',
                                                            left: `${cx}%`,
                                                            top: `${cy}%`,
                                                            width: stampW,
                                                            height: 'auto',
                                                            transform: `translate(-50%, -50%) rotate(${rots[(idx + 3) % rots.length]}deg)`,
                                                            pointerEvents: 'none',
                                                        }}
                                                    />
                                                ))}
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div style={{ background: SURFACE_ALT, borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: TEXT_MUTED }}>Status</span>
                                        <strong>{getEffectiveMemberStatus(selectedMember).toUpperCase()}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: TEXT_MUTED }}>Berlaku s/d</span>
                                        <strong>{formatMpcDateId(selectedMember.valid_until)}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: TEXT_MUTED }}>Tanggal Lahir</span>
                                        <strong>{selectedMember.birth_date}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: TEXT_MUTED }}>Diaktifkan oleh</span>
                                        <strong>{selectedMember.activated_by ?? '-'}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: TEXT_MUTED }}>Foto Resmi Studio</span>
                                        <strong style={{ color: selectedMember.has_official_photo ? '#34D399' : '#FBBF24' }}>
                                            {selectedMember.has_official_photo ? '✓ Sudah' : 'Belum'}
                                        </strong>
                                    </div>

                                    <div style={{ marginTop: 4 }}>
                                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: TEXT_MUTED, marginBottom: 4 }}>
                                            Lokasi / Kru Pengaktif
                                        </label>
                                        <select
                                            value={drawerActivatedBy}
                                            onChange={e => setDrawerActivatedBy(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '8px 10px',
                                                borderRadius: 10,
                                                border: `1px solid ${BORDER}`,
                                                background: SURFACE,
                                                color: TEXT,
                                                fontSize: 12,
                                                fontWeight: 600,
                                            }}
                                        >
                                            {MERA_CREW_LOCATIONS.map(loc => (
                                                <option key={loc} value={loc}>
                                                    {loc}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div style={{ marginTop: 4 }}>
                                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: TEXT_MUTED, marginBottom: 4 }}>
                                            Pembayaran Member (Masuk Rekap Studio)
                                        </label>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                                            {(['QRIS', 'CASH'] as const).map(method => (
                                                <button
                                                    key={method}
                                                    type="button"
                                                    onClick={() => setDrawerPayMethod(method)}
                                                    style={{
                                                        padding: '8px 10px',
                                                        borderRadius: 10,
                                                        border: drawerPayMethod === method ? `1.5px solid ${MAROON}` : `1px solid ${BORDER}`,
                                                        background: drawerPayMethod === method ? 'rgba(98,33,40,0.22)' : SURFACE,
                                                        color: drawerPayMethod === method ? '#FFF' : TEXT_MUTED,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {method === 'QRIS' ? 'QRIS Studio' : 'CASH Studio'}
                                                </button>
                                            ))}
                                        </div>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11.5, color: TEXT_MUTED, cursor: 'pointer' }}>
                                            <input
                                                type="checkbox"
                                                checked={recordStudioTx}
                                                onChange={e => setRecordStudioTx(e.target.checked)}
                                            />
                                            <span>Catat otomatis ke Transaksi, QRIS &amp; Rekap Studio</span>
                                        </label>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={busyAction !== null}
                                        onClick={() => void handleActivateOrRenew(selectedMember)}
                                        style={{
                                            marginTop: 4,
                                            width: '100%',
                                            padding: '12px 14px',
                                            borderRadius: 12,
                                            border: 'none',
                                            background: MAROON,
                                            color: '#FFF',
                                            fontSize: 13,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {selectedMember.status === 'pending_payment'
                                            ? `Aktifkan Member (90 Hari — Rp ${MPC_PRICE_NEW.toLocaleString('id-ID')})`
                                            : getEffectiveMemberStatus(selectedMember) === 'active'
                                            ? `Early Renewal (+90 Hari — Rp ${MPC_PRICE_EARLY_RENEWAL.toLocaleString('id-ID')})`
                                            : `Renewal (+90 Hari — Rp ${MPC_PRICE_RENEWAL.toLocaleString('id-ID')})`}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setPrintLabelMember(selectedMember)}
                                        style={{
                                            width: '100%',
                                            padding: '10px 14px',
                                            borderRadius: 12,
                                            border: `1px solid ${BORDER}`,
                                            background: SURFACE,
                                            color: '#F5D08A',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <Printer size={14} /> Cetak Kartu 4R DNP (2x Kartu + Adjust Foto)
                                    </button>

                                    <input
                                        ref={avatarInputRef}
                                        type="file"
                                        accept="image/*"
                                        style={{ display: 'none' }}
                                        onChange={e => {
                                            const f = e.target.files?.[0]
                                            if (f) void handleUploadAvatar(selectedMember, f)
                                        }}
                                    />
                                    <button
                                        type="button"
                                        disabled={busyAction !== null}
                                        onClick={() => avatarInputRef.current?.click()}
                                        style={{
                                            width: '100%',
                                            padding: '10px 14px',
                                            borderRadius: 12,
                                            border: `1px solid ${BORDER}`,
                                            background: SURFACE,
                                            color: TEXT,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <Upload size={14} /> Upload / Ganti Foto Profil
                                    </button>
                                </div>

                                <div style={{ background: SURFACE_ALT, borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: TEXT_MUTED, letterSpacing: '0.06em' }}>
                                        SALIN TEMPLATE INSTAGRAM DM
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => void handleCopyText('act', buildActivationDmTemplate(selectedMember, portalOrigin))}
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: `1px solid ${BORDER}`,
                                            background: copiedKey === 'act' ? '#065F46' : SURFACE,
                                            color: copiedKey === 'act' ? '#FFF' : TEXT,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        {copiedKey === 'act' ? <Check size={14} /> : <Copy size={14} />}
                                        {copiedKey === 'act' ? 'Tersalin!' : 'Salin DM Aktivasi & Link Kartu'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleCopyText('rem', buildRenewalReminderDmTemplate(selectedMember, portalOrigin))}
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: `1px solid ${BORDER}`,
                                            background: copiedKey === 'rem' ? '#065F46' : SURFACE,
                                            color: copiedKey === 'rem' ? '#FFF' : TEXT,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        {copiedKey === 'rem' ? <Check size={14} /> : <Copy size={14} />}
                                        {copiedKey === 'rem' ? 'Tersalin!' : 'Salin DM Reminder Perpanjangan H-7'}
                                    </button>
                                    <a
                                        href={`${portalOrigin}/member/card/${selectedMember.member_code}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ fontSize: 12, color: '#F5D08A', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 4 }}
                                    >
                                        <ExternalLink size={13} /> Buka Kartu Digital Publik
                                    </a>
                                </div>

                                {/* Danger Zone: Delete Member Permanently */}
                                <div
                                    style={{
                                        background: 'rgba(239, 68, 68, 0.08)',
                                        border: '1px solid rgba(248, 113, 113, 0.32)',
                                        borderRadius: 16,
                                        padding: 14,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 8,
                                    }}
                                >
                                    <div style={{ fontSize: 11, fontWeight: 800, color: '#FCA5A5', letterSpacing: '0.06em' }}>
                                        ZONA BAHAYA
                                    </div>
                                    <button
                                        type="button"
                                        disabled={busyAction !== null}
                                        onClick={() => void handleDeleteMember(selectedMember)}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: '1px solid rgba(248, 113, 113, 0.5)',
                                            background: 'rgba(239, 68, 68, 0.18)',
                                            color: '#FCA5A5',
                                            fontSize: 12,
                                            fontWeight: 800,
                                            cursor: busyAction !== null ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <Trash2 size={14} />
                                        {busyAction === 'delete-member' ? 'Menghapus...' : 'Hapus Member Permanen (Database)'}
                                    </button>
                                </div>
                            </div>
                            )
                        })()}

                        {/* ── TAB 3: RIWAYAT ── */}
                        {drawerTab === 'history' && (
                            <div>
                                {memberRedemptions.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: 32, fontSize: 12, color: TEXT_MUTED, background: SURFACE_ALT, borderRadius: 14 }}>
                                        Belum ada riwayat klaim atau penambahan stamp.
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        {memberRedemptions.map(r => (
                                            <div key={r.id} style={{ background: SURFACE_ALT, borderRadius: 12, padding: '10px 12px', fontSize: 12 }}>
                                                <div style={{ fontWeight: 700 }}>{MPC_BENEFIT_LABELS[r.benefit_type] ?? r.benefit_type}</div>
                                                {r.notes && <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 2 }}>{r.notes}</div>}
                                                <div style={{ fontSize: 10, color: TEXT_MUTED, marginTop: 4 }}>
                                                    {formatMpcDateId(r.redeemed_at)} {r.staff_name ? `• oleh ${r.staff_name}` : ''}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* CREATE MEMBER MODAL (ADMIN) */}
            {showCreateModal && (
                <div
                    onClick={() => !creatingMember && setShowCreateModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1500,
                        background: 'rgba(0,0,0,0.72)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 18,
                    }}
                >
                    <form
                        onSubmit={e => void handleCreateMember(e)}
                        onClick={e => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: 440,
                            background: SURFACE,
                            borderRadius: 20,
                            border: `1px solid ${BORDER}`,
                            padding: 22,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 14,
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <UserPlus size={18} color="#34D399" />
                                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Pendaftaran Méra Member Card</h3>
                            </div>
                            <button
                                type="button"
                                disabled={creatingMember}
                                onClick={() => setShowCreateModal(false)}
                                style={{ background: SURFACE_ALT, border: 'none', color: TEXT_MUTED, borderRadius: 8, padding: 6, cursor: 'pointer' }}
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Nama*
                            </label>
                            <input
                                type="text"
                                required
                                placeholder="Contoh: Ajeng Febria"
                                value={newFullName}
                                onChange={e => setNewFullName(e.target.value)}
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE_ALT,
                                    color: TEXT,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Instagram Aktif*
                            </label>
                            <input
                                type="text"
                                required
                                placeholder="@username"
                                value={newInstagram}
                                onChange={e => setNewInstagram(e.target.value.replace(/^@+/, ''))}
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE_ALT,
                                    color: TEXT,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Tanggal Lahir*
                            </label>
                            <input
                                type="date"
                                required
                                value={newBirthDate}
                                onChange={e => setNewBirthDate(e.target.value)}
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE_ALT,
                                    color: TEXT,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Pilihan Desain Kartu (4 Pilihan)*
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                {MPC_CARD_DESIGNS.map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setNewCardDesign(opt.id)}
                                        style={{
                                            padding: '9px 10px',
                                            borderRadius: 10,
                                            border: newCardDesign === opt.id ? `1.5px solid ${MAROON_LIGHT}` : `1px solid ${BORDER}`,
                                            background: newCardDesign === opt.id ? 'rgba(98,33,40,0.22)' : SURFACE_ALT,
                                            color: TEXT,
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <div style={{ fontSize: 12, fontWeight: 800 }}>{opt.label}</div>
                                        <div style={{ fontSize: 10.5, color: TEXT_MUTED }}>{opt.subtitle}</div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Lokasi / Kru Pengaktif*
                            </label>
                            <select
                                value={newActivatedBy}
                                onChange={e => setNewActivatedBy(e.target.value)}
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE_ALT,
                                    color: TEXT,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            >
                                {MERA_CREW_LOCATIONS.map(loc => (
                                    <option key={loc} value={loc}>
                                        {loc}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: TEXT_MUTED, marginBottom: 5 }}>
                                Foto Profil (Kamera / Upload — Opsional)
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={e => setNewAvatarFile(e.target.files?.[0] ?? null)}
                                style={{ fontSize: 12, color: TEXT_MUTED, width: '100%' }}
                            />
                        </div>

                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                background: SURFACE_ALT,
                                padding: '10px 12px',
                                borderRadius: 12,
                                fontSize: 13,
                                cursor: 'pointer',
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={newActivateNow}
                                onChange={e => setNewActivateNow(e.target.checked)}
                                style={{ accentColor: '#10B981' }}
                            />
                            <span>
                                <strong>Langsung Aktifkan (90 Hari)</strong>
                                <span style={{ display: 'block', fontSize: 11, color: TEXT_MUTED }}>
                                    Otomatis mulai 2 Stamp Hause + 1 Stamp Studio.
                                </span>
                            </span>
                        </label>

                        {createError && (
                            <div style={{ background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.4)', color: '#FCA5A5', padding: '9px 12px', borderRadius: 10, fontSize: 12 }}>
                                {createError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                            <button
                                type="button"
                                disabled={creatingMember}
                                onClick={() => setShowCreateModal(false)}
                                style={{
                                    padding: '10px 14px',
                                    borderRadius: 10,
                                    border: `1px solid ${BORDER}`,
                                    background: 'transparent',
                                    color: TEXT_MUTED,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={creatingMember}
                                style={{
                                    padding: '10px 18px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: '#10B981',
                                    color: '#06281E',
                                    fontSize: 13,
                                    fontWeight: 800,
                                    cursor: creatingMember ? 'not-allowed' : 'pointer',
                                    opacity: creatingMember ? 0.7 : 1,
                                }}
                            >
                                {creatingMember
                                    ? 'Menyimpan...'
                                    : newActivateNow
                                    ? 'Simpan & Langsung Aktifkan (90 Hari)'
                                    : 'Simpan Member'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* SUCCESS MODAL AFTER "TERIMA JADI" REGISTRATION (INSTANT QR + IG DM + THERMAL PRINT) */}
            {createdSuccessMember && (
                <div
                    onClick={() => setCreatedSuccessMember(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1550,
                        background: 'rgba(0,0,0,0.78)',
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
                            maxWidth: 420,
                            background: SURFACE,
                            borderRadius: 22,
                            border: `1px solid ${BORDER}`,
                            padding: 24,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 14,
                            textAlign: 'center',
                        }}
                    >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 999, background: 'rgba(16,185,129,0.18)', color: '#6EE7B7', fontSize: 11, fontWeight: 800 }}>
                            <CheckCircle2 size={14} /> MEMBER TERIMA JADI AKTIF
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{createdSuccessMember.full_name}</h3>
                            <div style={{ fontSize: 13, color: TEXT_MUTED, marginTop: 2 }}>
                                @{createdSuccessMember.instagram_handle} · <strong style={{ color: '#F5D08A', fontFamily: 'monospace' }}>{createdSuccessMember.member_code}</strong>
                            </div>
                        </div>

                        <div style={{ background: '#FFFFFF', padding: 14, borderRadius: 16, boxShadow: '0 8px 24px rgba(0,0,0,0.28)' }}>
                            <QRCode
                                value={`${portalOrigin}/member/card/${createdSuccessMember.member_code}`}
                                size={172}
                                bgColor="#FFFFFF"
                                fgColor="#2C1810"
                            />
                        </div>
                        <div style={{ fontSize: 12, color: TEXT_MUTED, lineHeight: 1.45 }}>
                            Arahkan kamera HP pelanggan ke QR Code di atas untuk langsung membuka <strong>Méra Member Card</strong> aktif.
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                            <button
                                type="button"
                                onClick={() => void handleCopyText('quick-dm', buildActivationDmTemplate(createdSuccessMember, portalOrigin))}
                                style={{
                                    width: '100%',
                                    padding: '11px 14px',
                                    borderRadius: 12,
                                    border: `1px solid ${BORDER}`,
                                    background: copiedKey === 'quick-dm' ? '#065F46' : SURFACE_ALT,
                                    color: copiedKey === 'quick-dm' ? '#FFF' : TEXT,
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                }}
                            >
                                {copiedKey === 'quick-dm' ? <Check size={14} /> : <Copy size={14} />}
                                {copiedKey === 'quick-dm' ? 'Link Aktivasi IG DM Tersalin!' : 'Salin Link Aktivasi ke Instagram DM'}
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    const target = createdSuccessMember
                                    setCreatedSuccessMember(null)
                                    setPrintLabelMember(target)
                                }}
                                style={{
                                    width: '100%',
                                    padding: '11px 14px',
                                    borderRadius: 12,
                                    border: `1px solid ${BORDER}`,
                                    background: SURFACE_ALT,
                                    color: '#F5D08A',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                }}
                            >
                                <Printer size={14} /> Cetak Kartu 4R DNP (2x Kartu)
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    const id = createdSuccessMember.id
                                    setCreatedSuccessMember(null)
                                    setSelectedMemberId(id)
                                }}
                                style={{
                                    width: '100%',
                                    padding: '10px 14px',
                                    borderRadius: 12,
                                    border: 'none',
                                    background: MAROON,
                                    color: '#FFF',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                Selesai &amp; Buka Detail Member
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 4R DNP CARD PRINT MODAL (2x CARDS + PHOTO ZOOM & PAN) */}
            {printLabelMember && (
                <CardPrint4RModal
                    member={printLabelMember}
                    portalOrigin={portalOrigin}
                    onClose={() => setPrintLabelMember(null)}
                    onUploadOfficialPhoto={file => handleUploadAvatar(printLabelMember, file)}
                    onChangeCardDesign={design => handleUpdateCardDesign(printLabelMember, design)}
                />
            )}

            {/* Receipt Zoom Lightbox */}
            {zoomImageUrl && (
                <div
                    onClick={() => setZoomImageUrl(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 2000,
                        background: 'rgba(0,0,0,0.88)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                        cursor: 'zoom-out',
                    }}
                >
                    <img
                        src={zoomImageUrl}
                        alt="Zoom Struk"
                        style={{ maxWidth: '94vw', maxHeight: '90vh', objectFit: 'contain', borderRadius: 12 }}
                    />
                </div>
            )}
        </div>
    )
}
