'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    supabase,
    formatMpcDateId,
    getEffectiveMemberStatus,
    getHauseDayType,
    getRenewalPrice,
    getWibTodayString,
    isBirthdayTreatEligible,
    isExpiringSoon,
    MERA_MEMBER_STORAGE_BUCKET,
    MPC_BENEFIT_LABELS,
    MPC_IG_DM_URL,
    normalizeCardDesign,
    type MpcMember,
    type MpcRedemption,
    type MpcStampClaim,
} from '@mera/supabase'
import {
    clearMpcSession,
    getMpcSession,
    parseFreeKasirReceipt,
    type ParsedReceiptResult,
} from '@/lib/mpc'
import MeraDigitalMemberCard from './MeraDigitalMemberCard'
import PhysicalStampCard from './PhysicalStampCard'
import AvatarAdjustModal from './AvatarAdjustModal'
import MemberGuideSection from './MemberGuideSection'
import { useLanguage } from '@/lib/i18n'

const BG = '#FAF8F5'
const CARD = '#FFFFFF'
const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT = '#1D1D1F'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(44, 24, 16, 0.1)'

export default function ClubDashboardPage() {
    const router = useRouter()
    const { tr } = useLanguage()
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const avatarCameraRef = useRef<HTMLInputElement | null>(null)
    const avatarGalleryRef = useRef<HTMLInputElement | null>(null)

    const [member, setMember] = useState<MpcMember | null>(null)
    const [claims, setClaims] = useState<MpcStampClaim[]>([])
    const [redemptions, setRedemptions] = useState<MpcRedemption[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [updatingAvatar, setUpdatingAvatar] = useState(false)
    const [avatarNotice, setAvatarNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
    const [adjustPhotoSrc, setAdjustPhotoSrc] = useState<string | null>(null)
    const [adjustLocalUrl, setAdjustLocalUrl] = useState<string | null>(null)

    // OCR Scanner state
    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [previewUrl, setPreviewUrl] = useState<string | null>(null)
    const [ocrProgress, setOcrProgress] = useState<number>(0)
    const [ocrRunning, setOcrRunning] = useState(false)
    const [ocrResult, setOcrResult] = useState<ParsedReceiptResult | null>(null)
    const [submittingClaim, setSubmittingClaim] = useState(false)
    const [claimFeedback, setClaimFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

    const loadData = useCallback(async () => {
        const session = getMpcSession()
        if (!session) {
            router.replace('/member/login')
            return
        }

        setLoading(true)
        setError(null)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: memberData, error: mErr } = await (supabase.from('mera_members') as any)
                .select('*')
                .eq('id', session.member_id)
                .maybeSingle()

            if (mErr || !memberData) {
                clearMpcSession()
                router.replace('/member/login')
                return
            }

            setMember(memberData as MpcMember)

            const [{ data: claimsData }, { data: redData }] = await Promise.all([
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (supabase.from('mera_member_stamp_claims') as any)
                    .select('*')
                    .eq('member_id', session.member_id)
                    .order('created_at', { ascending: false })
                    .limit(15),
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (supabase.from('mera_member_redemptions') as any)
                    .select('*')
                    .eq('member_id', session.member_id)
                    .order('redeemed_at', { ascending: false })
                    .limit(15),
            ])

            setClaims((claimsData ?? []) as MpcStampClaim[])
            setRedemptions((redData ?? []) as MpcRedemption[])
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat data member.')
        } finally {
            setLoading(false)
        }
    }, [router])

    useEffect(() => {
        void loadData()
    }, [loadData])

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl)
        }
    }, [previewUrl])

    const handlePickAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return

        const url = URL.createObjectURL(file)
        if (adjustLocalUrl) URL.revokeObjectURL(adjustLocalUrl)
        setAdjustLocalUrl(url)
        setAdjustPhotoSrc(url)
        setAvatarNotice(null)
    }

    const handleCloseAdjustModal = () => {
        setAdjustPhotoSrc(null)
        if (adjustLocalUrl) {
            URL.revokeObjectURL(adjustLocalUrl)
            setAdjustLocalUrl(null)
        }
    }

    const handleSaveAdjustedAvatar = async (croppedBlob: Blob) => {
        if (!member) return
        setUpdatingAvatar(true)
        setAvatarNotice(null)
        try {
            const filePath = `avatars/${member.instagram_handle}-${Date.now()}.jpg`
            const { error: upErr } = await supabase.storage
                .from(MERA_MEMBER_STORAGE_BUCKET)
                .upload(filePath, croppedBlob, { contentType: 'image/jpeg', upsert: true })

            if (upErr) throw new Error(upErr.message)

            const { data: pub } = supabase.storage
                .from(MERA_MEMBER_STORAGE_BUCKET)
                .getPublicUrl(filePath)

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: ok, error: rpcErr } = await (supabase as any).rpc('update_mera_member_avatar', {
                p_member_id: member.id,
                p_birth_date: member.birth_date,
                p_avatar_url: pub.publicUrl,
            })

            if (rpcErr) throw new Error(rpcErr.message)
            if (!ok) throw new Error('Gagal memperbarui foto profil. Coba login ulang.')

            setMember(prev => (prev ? { ...prev, avatar_url: pub.publicUrl } : prev))
            handleCloseAdjustModal()
            setAvatarNotice({ type: 'ok', text: '✓ Profile photo saved!' })
            window.setTimeout(() => setAvatarNotice(null), 3000)
        } catch (err) {
            setAvatarNotice({
                type: 'err',
                text: err instanceof Error ? err.message : 'Failed to save profile photo.',
            })
            throw err
        } finally {
            setUpdatingAvatar(false)
        }
    }

    const handleLogout = () => {
        clearMpcSession()
        router.push('/member/login')
    }

    const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setClaimFeedback(null)
        setOcrResult(null)
        setOcrProgress(0)

        if (previewUrl) URL.revokeObjectURL(previewUrl)
        const objUrl = URL.createObjectURL(file)
        setSelectedFile(file)
        setPreviewUrl(objUrl)

        setOcrRunning(true)
        try {
            const Tesseract = await import('tesseract.js')
            const res = await Tesseract.recognize(file, 'eng', {
                logger: m => {
                    if (m.status === 'recognizing text' && typeof m.progress === 'number') {
                        setOcrProgress(Math.round(m.progress * 100))
                    }
                },
            })
            const parsed = parseFreeKasirReceipt(res.data.text || '', getWibTodayString())
            setOcrResult(parsed)
        } catch (err) {
            // Fallback to manual_review if OCR engine fails on a device
            const todayWib = getWibTodayString()
            const dayType = getHauseDayType(todayWib)
            setOcrResult({
                rawText: '',
                hasMeraKeyword: false,
                dateMatchesToday: false,
                detectedReceiptNumber: null,
                detectedTotal: 0,
                receiptDate: todayWib,
                dayType,
                calculatedStamps: 1,
                ocrStatus: 'manual_review',
                warnings: [
                    err instanceof Error
                        ? `OCR tidak dapat memproses otomatis (${err.message}). Akan masuk antrean verifikasi manual admin.`
                        : 'OCR tidak dapat memproses otomatis. Akan masuk antrean verifikasi manual admin.',
                ],
            })
        } finally {
            setOcrRunning(false)
            setOcrProgress(100)
        }
    }

    const handleSubmitReceiptClaim = async () => {
        if (!member || !selectedFile || !ocrResult) return
        setSubmittingClaim(true)
        setClaimFeedback(null)

        try {
            const ext = selectedFile.name.split('.').pop()?.toLowerCase() || 'jpg'
            const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg'
            const storagePath = `receipts/${member.member_code}/${Date.now()}.${safeExt}`

            const { error: uploadErr } = await supabase.storage
                .from('mera-member-avatars')
                .upload(storagePath, selectedFile, {
                    contentType: selectedFile.type || 'image/jpeg',
                    upsert: false,
                })

            if (uploadErr) {
                throw new Error(`Gagal mengunggah foto struk: ${uploadErr.message}`)
            }

            const { data: pub } = supabase.storage.from('mera-member-avatars').getPublicUrl(storagePath)
            const receiptImageUrl = pub.publicUrl

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { error: insertErr } = await (supabase.from('mera_member_stamp_claims') as any).insert({
                member_id: member.id,
                receipt_image_url: receiptImageUrl,
                receipt_number: ocrResult.detectedReceiptNumber,
                receipt_date: ocrResult.receiptDate,
                detected_total: ocrResult.detectedTotal,
                day_type: ocrResult.dayType,
                calculated_stamps: ocrResult.calculatedStamps === 2 ? 2 : 1,
                ocr_status: ocrResult.ocrStatus,
                approval_status: 'pending',
            })

            if (insertErr) {
                if (insertErr.code === '23505') {
                    throw new Error('Nomor struk ini sudah pernah diklaim sebelumnya.')
                }
                throw new Error(insertErr.message)
            }

            setClaimFeedback({
                type: 'ok',
                text: 'Struk berhasil dikirim! Stamp akan otomatis bertambah setelah diverifikasi kru Méra.',
            })
            setSelectedFile(null)
            setOcrResult(null)
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl)
                setPreviewUrl(null)
            }
            if (fileInputRef.current) fileInputRef.current.value = ''
            await loadData()
        } catch (err) {
            setClaimFeedback({
                type: 'err',
                text: err instanceof Error ? err.message : 'Gagal mengirim klaim struk.',
            })
        } finally {
            setSubmittingClaim(false)
        }
    }

    if (loading) {
        return (
            <div style={{ minHeight: '100vh', background: BG, color: WOOD, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                Memuat dashboard member...
            </div>
        )
    }

    if (!member) return null

    const effectiveStatus = getEffectiveMemberStatus(member)
    const todayWib = getWibTodayString()
    const todayDayType = getHauseDayType(todayWib)
    const hasClaimedToday = claims.some(c => c.receipt_date === todayWib && c.approval_status !== 'rejected')
    const expiringSoon = isExpiringSoon(member, 7)
    const birthdayEligible = isBirthdayTreatEligible(member.birth_date)
    const renewalPrice = getRenewalPrice(member)

    return (
        <div style={{ minHeight: '100vh', background: BG, color: TEXT, paddingBottom: 72 }}>
            {/* Header */}
            <header
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 20,
                    background: 'rgba(250, 248, 245, 0.9)',
                    backdropFilter: 'blur(16px)',
                    borderBottom: `1px solid ${BORDER}`,
                }}
            >
                <div
                    style={{
                        maxWidth: 780,
                        margin: '0 auto',
                        padding: '13px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                    }}
                >
                    <Link
                        href="/member"
                        style={{ textDecoration: 'none', color: WOOD, fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}
                    >
                        <span style={{ width: 24, height: 24, borderRadius: 7, background: MAROON, color: '#FFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>
                            M
                        </span>
                        Méra Member Card
                    </Link>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Link
                            href="/booking"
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
                            {tr('Booking Studio', 'Book Studio')}
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            style={{
                                background: 'transparent',
                                border: `1px solid ${BORDER}`,
                                color: TEXT_MUTED,
                                fontSize: 12,
                                fontWeight: 600,
                                padding: '6px 12px',
                                borderRadius: 999,
                                cursor: 'pointer',
                            }}
                        >
                            {tr('Keluar', 'Log Out')}
                        </button>
                    </div>
                </div>
            </header>

            <main style={{ maxWidth: 780, margin: '0 auto', padding: '22px 18px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
                {error && (
                    <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: 14, borderRadius: 14, fontSize: 13 }}>
                        {error}
                    </div>
                )}

                {/* Digital Member Card (same clean max-width as Public Card Page) */}
                <div style={{ width: '100%', maxWidth: 520, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <MeraDigitalMemberCard member={member} />

                    {/* Self-Edit Profile Photo Controls */}
                    <input
                        ref={avatarCameraRef}
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handlePickAvatarFile}
                        style={{ display: 'none' }}
                    />
                    <input
                        ref={avatarGalleryRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePickAvatarFile}
                        style={{ display: 'none' }}
                    />
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 8,
                            padding: '10px 14px',
                            borderRadius: 14,
                            background: CARD,
                            border: `1px solid ${BORDER}`,
                        }}
                    >
                        <span style={{ fontSize: 12, fontWeight: 700, color: WOOD }}>
                            {updatingAvatar ? tr('Menyimpan foto profil...', 'Saving profile photo...') : tr('Ubah Foto Profil', 'Edit Profile Photo')}
                        </span>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {member.avatar_url && (
                                <button
                                    type="button"
                                    disabled={updatingAvatar}
                                    onClick={() => setAdjustPhotoSrc(member.avatar_url)}
                                    style={{
                                        padding: '6px 11px',
                                        borderRadius: 999,
                                        border: `1px solid ${BORDER}`,
                                        background: '#FAF8F5',
                                        color: WOOD,
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: updatingAvatar ? 'not-allowed' : 'pointer',
                                    }}
                                >
                                    {tr('✂️ Atur Posisi', '✂️ Adjust')}
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={updatingAvatar}
                                onClick={() => avatarCameraRef.current?.click()}
                                style={{
                                    padding: '6px 11px',
                                    borderRadius: 999,
                                    border: `1px solid ${BORDER}`,
                                    background: '#FAF8F5',
                                    color: WOOD,
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: updatingAvatar ? 'not-allowed' : 'pointer',
                                }}
                            >
                                {tr('📷 Kamera', '📷 Camera')}
                            </button>
                            <button
                                type="button"
                                disabled={updatingAvatar}
                                onClick={() => avatarGalleryRef.current?.click()}
                                style={{
                                    padding: '6px 11px',
                                    borderRadius: 999,
                                    border: 'none',
                                    background: MAROON,
                                    color: '#FFF',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: updatingAvatar ? 'not-allowed' : 'pointer',
                                }}
                            >
                                {tr('🖼️ Pilih Foto', '🖼️ Choose Photo')}
                            </button>
                        </div>
                    </div>

                    {adjustPhotoSrc && (
                        <AvatarAdjustModal
                            photoSrc={adjustPhotoSrc}
                            cardDesign={normalizeCardDesign(member.card_design)}
                            saving={updatingAvatar}
                            onCancel={handleCloseAdjustModal}
                            onSave={handleSaveAdjustedAvatar}
                        />
                    )}

                    {avatarNotice && (
                        <div
                            style={{
                                padding: '9px 13px',
                                borderRadius: 12,
                                fontSize: 12.5,
                                fontWeight: 600,
                                background: avatarNotice.type === 'ok' ? '#ECFDF5' : '#FEF2F2',
                                border: `1px solid ${avatarNotice.type === 'ok' ? '#A7F3D0' : '#FECACA'}`,
                                color: avatarNotice.type === 'ok' ? '#065F46' : '#991B1B',
                            }}
                        >
                            {avatarNotice.text}
                        </div>
                    )}
                </div>

                {/* Status / Alert Banners */}
                {effectiveStatus === 'pending_payment' && (
                    <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 18, padding: 16, fontSize: 13, color: '#92400E', lineHeight: 1.55 }}>
                        <strong>{tr('Kartu Belum Aktif — Menunggu Pembayaran.', 'Card Not Active Yet — Pending Payment.')}</strong>{' '}
                        {tr('Tunjukkan QR Code pada kartu di atas ke kasir ', 'Show the QR Code above at ')}
                        <strong>Méra Hause / Méra Self Studio</strong>{' '}
                        {tr('untuk aktivasi langsung di tempat, atau kirim bukti transfer QRIS Rp 50.000 ke ', 'to activate on the spot, or send your Rp 50.000 QRIS proof to ')}
                        <a href={MPC_IG_DM_URL} target="_blank" rel="noopener noreferrer" style={{ color: MAROON, fontWeight: 700 }}>
                            Instagram DM @mera.selfstudio
                        </a>{' '}
                        {tr('agar kartu kamu segera diaktifkan (90 hari).', 'to activate your 90-day membership.')}
                    </div>
                )}

                {(expiringSoon || effectiveStatus === 'expired') && (
                    <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 18, padding: 16, fontSize: 13, color: '#991B1B', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                            <strong>{effectiveStatus === 'expired' ? tr('Masa Aktif Berakhir', 'Membership Expired') : tr('Masa Aktif Hampir Habis (H-7)', 'Expiring Soon (7 Days Left)')}:</strong>{' '}
                            {tr('Perpanjang 90 hari berikutnya hanya ', 'Renew for the next 90 days for only ')}<strong>Rp {renewalPrice.toLocaleString('id-ID')}</strong>!
                        </div>
                        <a
                            href={MPC_IG_DM_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: 'none', background: MAROON, color: '#FFF', padding: '8px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700 }}
                        >
                            {tr('Perpanjang via IG DM', 'Renew via IG DM')}
                        </a>
                    </div>
                )}

                {effectiveStatus === 'active' && birthdayEligible && (
                    <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 18, padding: 16, fontSize: 13, color: '#065F46' }}>
                        🎂 <strong>{tr('Selamat Ulang Tahun!', 'Happy Birthday!')}</strong>{' '}
                        {tr(
                            'Kamu berhak klaim Birthday Treat (1x) pada periode H-3 s/d H+3 tanggal lahir. Tunjukkan kartu ini + KTP/SIM/Kartu Pelajar ke kru di studio/kafe.',
                            'You are eligible for a 1x Birthday Treat (D-3 to D+3 of your birthday). Show this card + ID card to our crew at the studio/cafe.',
                        )}
                    </div>
                )}

                {/* Physical-Style Dual-Stamp Card */}
                <PhysicalStampCard member={member} todayDayType={todayDayType} />

                {/* Smart Receipt Scanner ("Klaim Stamp Hause") */}
                <section
                    style={{
                        background: CARD,
                        borderRadius: 24,
                        padding: 22,
                        border: `1px solid ${BORDER}`,
                        boxShadow: '0 8px 28px rgba(44,24,16,0.05)',
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <div>
                            <h2 style={{ fontSize: 18, fontWeight: 800, color: WOOD, margin: 0 }}>
                                {tr('Klaim Stamp Hause (Scan Struk)', 'Claim Hause Stamp (Scan Receipt)')}
                            </h2>
                            <p style={{ fontSize: 13, color: TEXT_MUTED, margin: '4px 0 0' }}>
                                {tr(
                                    'Foto struk FreeKasir hari ini (min. Rp 50.000 = +1 Stamp, min. Rp 150.000 = +2 Stamp, berlaku tiap hari, maks. 1x klaim/hari).',
                                    "Snap today's FreeKasir receipt (min. Rp 50.000 = +1 Stamp, min. Rp 150.000 = +2 Stamps, daily, max 1 claim/day).",
                                )}
                            </p>
                        </div>
                    </div>

                    {effectiveStatus !== 'active' ? (
                        <div style={{ background: '#FAF8F5', borderRadius: 14, padding: 14, fontSize: 13, color: TEXT_MUTED }}>
                            {tr('Fitur scan struk aktif setelah status keanggotaan kamu menjadi ', 'Receipt scanning unlocks once your membership status is ')}
                            <strong>{tr('AKTIF', 'ACTIVE')}</strong>.
                        </div>
                    ) : hasClaimedToday ? (
                        <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 14, padding: 14, fontSize: 13, color: '#065F46' }}>
                            {tr(
                                `✓ Kamu sudah mengajukan klaim struk Méra Hause hari ini (${todayWib}). Batas maksimal 1x klaim per hari.`,
                                `✓ You have already submitted a Méra Hause receipt claim today (${todayWib}). Max 1 claim per day.`,
                            )}
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={handleFileSelected}
                                style={{ display: 'none' }}
                            />
                            <button
                                type="button"
                                disabled={ocrRunning || submittingClaim}
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    width: '100%',
                                    padding: '14px 18px',
                                    borderRadius: 16,
                                    border: `1.5px dashed ${MAROON}`,
                                    background: 'rgba(98,33,40,0.04)',
                                    color: MAROON,
                                    fontSize: 14,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                {ocrRunning
                                    ? `${tr('Membaca Struk dengan OCR...', 'Scanning Receipt with OCR...')} ${ocrProgress}%`
                                    : previewUrl
                                    ? tr('📷 Foto Ulang Struk', '📷 Retake Receipt Photo')
                                    : tr('📷 Ambil Foto Struk Méra Hause', '📷 Snap Méra Hause Receipt')}
                            </button>

                            {previewUrl && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, alignItems: 'start' }}>
                                    <img
                                        src={previewUrl}
                                        alt="Preview struk"
                                        style={{
                                            width: '100%',
                                            maxHeight: 280,
                                            objectFit: 'contain',
                                            borderRadius: 14,
                                            background: '#111',
                                            border: `1px solid ${BORDER}`,
                                        }}
                                    />

                                    {ocrResult && (
                                        <div style={{ background: '#FAF8F5', borderRadius: 16, padding: 16, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <strong style={{ color: WOOD }}>Hasil Baca OCR</strong>
                                                <span
                                                    style={{
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        padding: '3px 9px',
                                                        borderRadius: 999,
                                                        background: ocrResult.ocrStatus === 'verified' ? '#DCFCE7' : '#FEF3C7',
                                                        color: ocrResult.ocrStatus === 'verified' ? '#166534' : '#92400E',
                                                    }}
                                                >
                                                    {ocrResult.ocrStatus === 'verified' ? 'OCR Terverifikasi' : 'Review Manual Admin'}
                                                </span>
                                            </div>

                                            <div>Tanggal: <strong>{ocrResult.receiptDate}</strong> ({ocrResult.dayType.toUpperCase()})</div>
                                            <div>No. Struk: <strong>{ocrResult.detectedReceiptNumber ?? 'Tidak terbaca (cek manual)'}</strong></div>
                                            <div>Total Terbaca: <strong>Rp {ocrResult.detectedTotal.toLocaleString('id-ID')}</strong></div>
                                            <div style={{ color: ocrResult.calculatedStamps === 0 ? '#B91C1C' : MAROON, fontWeight: 700 }}>
                                                {ocrResult.calculatedStamps === 0
                                                    ? 'Belum memenuhi min. Rp 50.000 (akan dicek manual kru jika dikirim)'
                                                    : `Estimasi Perolehan: +${ocrResult.calculatedStamps} Stamp Hause`}
                                            </div>

                                            {ocrResult.warnings.length > 0 && (
                                                <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: '#92400E', fontSize: 12 }}>
                                                    {ocrResult.warnings.map(w => (
                                                        <li key={w}>{w}</li>
                                                    ))}
                                                </ul>
                                            )}

                                            <button
                                                type="button"
                                                disabled={submittingClaim}
                                                onClick={handleSubmitReceiptClaim}
                                                style={{
                                                    marginTop: 8,
                                                    width: '100%',
                                                    padding: '12px 16px',
                                                    borderRadius: 12,
                                                    border: 'none',
                                                    background: MAROON,
                                                    color: '#FFF',
                                                    fontSize: 14,
                                                    fontWeight: 700,
                                                    cursor: submittingClaim ? 'not-allowed' : 'pointer',
                                                    opacity: submittingClaim ? 0.7 : 1,
                                                }}
                                            >
                                                {submittingClaim ? tr('Mengirim...', 'Submitting...') : tr('Kirim Klaim Stamp', 'Submit Stamp Claim')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {claimFeedback && (
                        <div
                            style={{
                                marginTop: 12,
                                padding: '11px 14px',
                                borderRadius: 12,
                                fontSize: 13,
                                background: claimFeedback.type === 'ok' ? '#ECFDF5' : '#FEF2F2',
                                color: claimFeedback.type === 'ok' ? '#065F46' : '#991B1B',
                                border: `1px solid ${claimFeedback.type === 'ok' ? '#A7F3D0' : '#FECACA'}`,
                            }}
                        >
                            {claimFeedback.text}
                        </div>
                    )}

                    {/* Recent claims */}
                    {claims.length > 0 && (
                        <div style={{ marginTop: 18, borderTop: `1px solid ${BORDER}`, paddingTop: 14 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: TEXT_MUTED, marginBottom: 8 }}>
                                {tr('RIWAYAT KLAIM STRUK HAUSE', 'HAUSE RECEIPT CLAIM HISTORY')}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {claims.slice(0, 5).map(c => {
                                    const badge =
                                        c.approval_status === 'approved'
                                            ? { label: tr('Disetujui', 'Approved'), bg: '#DCFCE7', color: '#166534' }
                                            : c.approval_status === 'rejected'
                                            ? { label: tr('Ditolak', 'Rejected'), bg: '#FEE2E2', color: '#991B1B' }
                                            : { label: tr('Menunggu Admin', 'Pending Review'), bg: '#FEF3C7', color: '#92400E' }
                                    return (
                                        <div
                                            key={c.id}
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                background: '#FAF8F5',
                                                padding: '10px 12px',
                                                borderRadius: 12,
                                                fontSize: 13,
                                                gap: 10,
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600, color: WOOD }}>
                                                    {c.receipt_date} • Rp {Number(c.detected_total).toLocaleString('id-ID')} (+{c.calculated_stamps} Stamp)
                                                </div>
                                                <div style={{ fontSize: 11, color: TEXT_MUTED }}>
                                                    {c.day_type.toUpperCase()} {c.receipt_number ? `• #${c.receipt_number}` : ''}
                                                </div>
                                            </div>
                                            <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: badge.bg, color: badge.color, flexShrink: 0 }}>
                                                {badge.label}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </section>

                {/* Redemption History */}
                {redemptions.length > 0 && (
                    <section
                        style={{
                            background: CARD,
                            borderRadius: 24,
                            padding: 22,
                            border: `1px solid ${BORDER}`,
                            boxShadow: '0 8px 28px rgba(44,24,16,0.05)',
                        }}
                    >
                        <h3 style={{ fontSize: 16, fontWeight: 700, color: WOOD, margin: '0 0 12px' }}>
                            {tr('Riwayat Benefit & Stamp', 'Benefit & Stamp History')}
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {redemptions.map(r => (
                                <div
                                    key={r.id}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        background: '#FAF8F5',
                                        padding: '10px 12px',
                                        borderRadius: 12,
                                        fontSize: 13,
                                        gap: 10,
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 600, color: WOOD }}>
                                            {MPC_BENEFIT_LABELS[r.benefit_type] ?? r.benefit_type}
                                        </div>
                                        {r.notes && <div style={{ fontSize: 12, color: TEXT_MUTED }}>{r.notes}</div>}
                                    </div>
                                    <div style={{ fontSize: 11, color: TEXT_MUTED, flexShrink: 0 }}>
                                        {formatMpcDateId(r.redeemed_at)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Collapsible Customer Guide, T&C & FAQ */}
                <MemberGuideSection defaultOpen={false} />
            </main>
        </div>
    )
}
