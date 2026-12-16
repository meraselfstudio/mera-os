'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import QRCode from 'react-qr-code'
import {
    supabase,
    buildRegistrationDmTemplate,
    generateMemberCode,
    getMemberInitials,
    getMemberInitialsGradient,
    MERA_MEMBER_STORAGE_BUCKET,
    MPC_IG_DM_URL,
    MPC_PRICE_EARLY_RENEWAL,
    MPC_PRICE_NEW,
    MPC_PRICE_RENEWAL,
    normalizeInstagramHandle,
    type MpcCardDesign,
    type MpcMember,
} from '@mera/supabase'
import { compressAvatarImage, generateMpcDynamicQRIS, getMpcSession, setMpcSession } from '@/lib/mpc'
import MeraDigitalMemberCard from './MeraDigitalMemberCard'
import { useLanguage } from '@/lib/i18n'

const BG = '#FAF8F5'
const CARD = '#FFFFFF'
const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT = '#1D1D1F'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(98, 33, 40, 0.12)'

export default function ClubLandingPage() {
    const { tr } = useLanguage()
    const [fullName, setFullName] = useState('')
    const [instagram, setInstagram] = useState('')
    const [birthDate, setBirthDate] = useState('')
    const [cardDesign, setCardDesign] = useState<MpcCardDesign>('identification')
    const [photoMode, setPhotoMode] = useState<'camera' | 'gallery' | 'skip'>('skip')
    const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null)
    const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null)
    const [avatarSizeKb, setAvatarSizeKb] = useState<number | null>(null)
    const [compressingPhoto, setCompressingPhoto] = useState(false)
    const cameraInputRef = useRef<HTMLInputElement | null>(null)
    const galleryInputRef = useRef<HTMLInputElement | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [registeredMember, setRegisteredMember] = useState<MpcMember | null>(null)
    const [copiedDm, setCopiedDm] = useState(false)
    const [hasSession, setHasSession] = useState(false)

    useEffect(() => {
        setHasSession(Boolean(getMpcSession()))
    }, [])

    useEffect(() => {
        return () => {
            if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl)
        }
    }, [avatarPreviewUrl])

    const handlePhotoSelected = async (
        e: React.ChangeEvent<HTMLInputElement>,
        mode: 'camera' | 'gallery',
    ) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return

        setError(null)
        setCompressingPhoto(true)
        try {
            const { blob, previewUrl } = await compressAvatarImage(file, 1200, 0.85)
            if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl)
            setAvatarBlob(blob)
            setAvatarPreviewUrl(previewUrl)
            setAvatarSizeKb(Math.max(1, Math.round(blob.size / 1024)))
            setPhotoMode(mode)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to process photo. Please try another image.')
        } finally {
            setCompressingPhoto(false)
        }
    }

    const handleSkipPhoto = () => {
        if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl)
        setAvatarBlob(null)
        setAvatarPreviewUrl(null)
        setAvatarSizeKb(null)
        setPhotoMode('skip')
    }

    const previewInitials = getMemberInitials(fullName)
    const previewGradient = getMemberInitialsGradient(fullName)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        const cleanName = fullName.trim()
        const cleanIg = normalizeInstagramHandle(instagram)

        if (cleanName.length < 2) {
            setError('Please enter your full name.')
            return
        }
        if (cleanIg.length < 2) {
            setError('Please enter a valid Instagram username (without spaces).')
            return
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
            setError('Please select your birth date.')
            return
        }

        setSubmitting(true)
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: existing } = await (supabase.from('mera_members') as any)
                .select('id, member_code')
                .eq('instagram_handle', cleanIg)
                .maybeSingle()

            if (existing) {
                setError(`@${cleanIg} is already registered (${existing.member_code}). Please sign in via My Member Card.`)
                setSubmitting(false)
                return
            }

            let uploadedAvatarUrl: string | null = null
            if (avatarBlob && photoMode !== 'skip') {
                const filePath = `avatars/${cleanIg}-${Date.now()}.jpg`
                const { error: uploadErr } = await supabase.storage
                    .from(MERA_MEMBER_STORAGE_BUCKET)
                    .upload(filePath, avatarBlob, {
                        contentType: 'image/jpeg',
                        upsert: true,
                    })

                if (uploadErr) {
                    setError(`Photo upload failed: ${uploadErr.message}. You can select "Skip for Now" to continue without a photo.`)
                    setSubmitting(false)
                    return
                }

                const { data: pubData } = supabase.storage
                    .from(MERA_MEMBER_STORAGE_BUCKET)
                    .getPublicUrl(filePath)
                uploadedAvatarUrl = pubData.publicUrl
            }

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
                        avatar_url: uploadedAvatarUrl,
                        card_design: cardDesign,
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
                lastErr = insertErr?.message ?? 'Registration failed. Please try again.'
                break
            }

            if (!created) {
                setError(lastErr ?? 'Could not create your member card. Please try again.')
                setSubmitting(false)
                return
            }

            setMpcSession({
                member_id: created.id,
                member_code: created.member_code,
                instagram_handle: created.instagram_handle,
                full_name: created.full_name,
                birth_date: created.birth_date,
            })
            setHasSession(true)
            setRegisteredMember(created)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Network error. Please try again.')
        } finally {
            setSubmitting(false)
        }
    }

    const handleCopyDm = async () => {
        if (!registeredMember) return
        const text = buildRegistrationDmTemplate(registeredMember)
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
        setTimeout(() => setCopiedDm(false), 2500)
    }

    const qrisPayload = generateMpcDynamicQRIS(MPC_PRICE_NEW)

    const previewValidUntil = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
    const livePreviewMember: MpcMember = {
        id: 'preview',
        member_code: 'MERA-26-XXXX',
        full_name: fullName.trim() || 'Kim',
        instagram_handle: normalizeInstagramHandle(instagram) || 'juhoon',
        birth_date: birthDate || '2008-01-03',
        avatar_url: avatarPreviewUrl,
        card_design: cardDesign,
        status: 'active',
        membership_tier_type: 'new',
        valid_from: new Date().toISOString(),
        valid_until: previewValidUntil,
        activated_by: null,
        has_official_photo: Boolean(avatarPreviewUrl),
        hause_stamps: 2,
        studio_stamps: 1,
        has_vip_badge: false,
        hause_5_claimed: false,
        hause_10_claimed: false,
        studio_3_claimed: false,
        studio_5_claimed: false,
        created_at: new Date().toISOString(),
    }

    return (
        <div style={{ minHeight: '100vh', background: BG, color: TEXT, paddingBottom: 72 }}>
            {/* Minimal Sticky Nav matching Landing Page */}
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
                        href={hasSession ? '/member/dashboard' : '/member/login'}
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
                        {hasSession ? tr('Kartuku', 'My Card') : tr('Masuk', 'Log In')}
                    </Link>
                </div>
            </header>

            <main style={{ maxWidth: 520, margin: '0 auto', padding: '28px 16px 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
                {/* Compact Editorial Heading */}
                <div style={{ textAlign: 'center' }}>
                    <h1
                        style={{
                            margin: '0 0 6px',
                            fontSize: 'clamp(28px, 6vw, 36px)',
                            fontWeight: 800,
                            letterSpacing: '-0.03em',
                            lineHeight: 1.1,
                            color: MAROON,
                        }}
                    >
                        {tr('Daftar Méra Member Card', 'Join Méra Member Card')}
                    </h1>
                    <p style={{ fontSize: 13, color: '#4a3438', opacity: 0.82, margin: 0, lineHeight: 1.5 }}>
                        <strong>Rp {MPC_PRICE_NEW.toLocaleString('id-ID')}</strong> / {tr('90 hari', '90 days')} · {tr('Perpanjang mulai', 'Renew from')} Rp {MPC_PRICE_EARLY_RENEWAL.toLocaleString('id-ID')}
                    </p>
                </div>

                {/* Direct Registration Form Card */}
                <section
                    id="daftar-member"
                    style={{
                        background: CARD,
                        borderRadius: 24,
                        padding: '24px 20px',
                        border: `1px solid ${BORDER}`,
                        boxShadow: '0 14px 36px rgba(44, 24, 16, 0.07)',
                        width: '100%',
                        boxSizing: 'border-box',
                    }}
                >
                    {!registeredMember ? (
                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {/* Choose Your Card Design (2 Options) + Live Card Preview */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                    <label style={{ fontSize: 12, fontWeight: 700, color: WOOD }}>
                                        {tr('Pilih Desain Kartu', 'Choose Your Card Design')}
                                    </label>
                                    <span style={{ fontSize: 11, color: TEXT_MUTED }}>{tr('Pratinjau langsung', 'Live preview')}</span>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setCardDesign('identification')}
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 13,
                                            border: cardDesign === 'identification' ? `2px solid ${MAROON}` : `1px solid ${BORDER}`,
                                            background: cardDesign === 'identification' ? 'rgba(98, 33, 40, 0.08)' : '#FAF8F5',
                                            color: WOOD,
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <div style={{ fontSize: 12.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span>1. Minimalist</span>
                                            {cardDesign === 'identification' && <span style={{ color: MAROON }}>✓</span>}
                                        </div>
                                        <div style={{ fontSize: 10.5, color: TEXT_MUTED, marginTop: 2 }}>
                                            Classic Black &amp; Paper
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setCardDesign('retro')}
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 13,
                                            border: cardDesign === 'retro' ? `2px solid ${MAROON}` : `1px solid ${BORDER}`,
                                            background: cardDesign === 'retro' ? 'rgba(98, 33, 40, 0.08)' : '#FAF8F5',
                                            color: WOOD,
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <div style={{ fontSize: 12.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span>2. Vintage</span>
                                            {cardDesign === 'retro' && <span style={{ color: MAROON }}>✓</span>}
                                        </div>
                                        <div style={{ fontSize: 10.5, color: TEXT_MUTED, marginTop: 2 }}>
                                            Warm Cream &amp; Maroon
                                        </div>
                                    </button>
                                </div>

                                <MeraDigitalMemberCard
                                    member={livePreviewMember}
                                    compact
                                    hideStatusBanner
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: WOOD, marginBottom: 5 }}>
                                    {tr('Nama Lengkap', 'Full Name')}
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder={tr('cth. Ajeng Febria', 'e.g. Ajeng Febria')}
                                    value={fullName}
                                    onChange={e => setFullName(e.target.value)}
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

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 12 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: WOOD, marginBottom: 5 }}>
                                        {tr('Username Instagram', 'Instagram Username')}
                                    </label>
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: TEXT_MUTED, fontWeight: 600, fontSize: 14 }}>
                                            @
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            placeholder="username"
                                            value={instagram}
                                            onChange={e => setInstagram(e.target.value.replace(/^@+/, ''))}
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                padding: '12px 14px 12px 30px',
                                                borderRadius: 13,
                                                border: `1px solid ${BORDER}`,
                                                fontSize: 14,
                                                background: '#FAF8F5',
                                                color: TEXT,
                                                outline: 'none',
                                            }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: WOOD, marginBottom: 5 }}>
                                        {tr('Tanggal Lahir (PIN Login)', 'Birth Date (Login PIN)')}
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
                            </div>

                            {/* Initial Profile Photo (3 Clear Options) */}
                            <div
                                style={{
                                    background: '#FAF8F5',
                                    border: `1px solid ${BORDER}`,
                                    borderRadius: 16,
                                    padding: 14,
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                                    {avatarPreviewUrl ? (
                                        <img
                                            src={avatarPreviewUrl}
                                            alt="Profile preview"
                                            style={{
                                                width: 54,
                                                height: 54,
                                                borderRadius: 14,
                                                objectFit: 'cover',
                                                border: `2px solid ${MAROON}`,
                                                flexShrink: 0,
                                            }}
                                        />
                                    ) : (
                                        <div
                                            style={{
                                                width: 54,
                                                height: 54,
                                                borderRadius: 14,
                                                background: previewGradient,
                                                color: '#FAF7F4',
                                                border: '1.5px solid rgba(245, 208, 138, 0.45)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontSize: 19,
                                                fontWeight: 800,
                                                letterSpacing: '0.06em',
                                                flexShrink: 0,
                                                boxShadow: '0 4px 12px rgba(44, 24, 16, 0.16)',
                                            }}
                                        >
                                            {previewInitials}
                                        </div>
                                    )}
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: 12.5, fontWeight: 700, color: WOOD }}>
                                            {tr('Foto Profil Member Card', 'Member Card Avatar')}
                                        </div>
                                        <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 2, lineHeight: 1.4 }}>
                                            {compressingPhoto
                                                ? tr('Mengompres foto...', 'Compressing photo...')
                                                : avatarPreviewUrl
                                                ? tr(`Foto siap (${avatarSizeKb ?? '~'} KB, otomatis dikompres)`, `Photo ready (${avatarSizeKb ?? '~'} KB, auto-compressed)`)
                                                : fullName.trim()
                                                ? tr(`Memakai inisial "${previewInitials}" — gratis sesi foto studio 5 menit!`, `Using your initials "${previewInitials}" as avatar — free 5-min studio shoot included!`)
                                                : tr('Masukkan namamu untuk avatar inisial, atau unggah foto sekarang.', 'Enter your name for an initials avatar, or upload a photo now.')}
                                        </div>
                                    </div>
                                </div>

                                <input
                                    ref={cameraInputRef}
                                    type="file"
                                    accept="image/*"
                                    capture="user"
                                    onChange={e => void handlePhotoSelected(e, 'camera')}
                                    style={{ display: 'none' }}
                                />
                                <input
                                    ref={galleryInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={e => void handlePhotoSelected(e, 'gallery')}
                                    style={{ display: 'none' }}
                                />

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
                                    <button
                                        type="button"
                                        disabled={compressingPhoto || submitting}
                                        onClick={() => cameraInputRef.current?.click()}
                                        style={{
                                            padding: '10px 10px',
                                            borderRadius: 12,
                                            border: photoMode === 'camera' && avatarPreviewUrl ? `1.5px solid ${MAROON}` : `1px solid ${BORDER}`,
                                            background: photoMode === 'camera' && avatarPreviewUrl ? 'rgba(98,33,40,0.08)' : CARD,
                                            color: WOOD,
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {tr('📷 Ambil Foto', '📷 Take Photo')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={compressingPhoto || submitting}
                                        onClick={() => galleryInputRef.current?.click()}
                                        style={{
                                            padding: '10px 10px',
                                            borderRadius: 12,
                                            border: photoMode === 'gallery' && avatarPreviewUrl ? `1.5px solid ${MAROON}` : `1px solid ${BORDER}`,
                                            background: photoMode === 'gallery' && avatarPreviewUrl ? 'rgba(98,33,40,0.08)' : CARD,
                                            color: WOOD,
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {tr('🖼️ Dari Galeri', '🖼️ From Gallery')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={compressingPhoto || submitting}
                                        onClick={handleSkipPhoto}
                                        style={{
                                            padding: '10px 10px',
                                            borderRadius: 12,
                                            border: photoMode === 'skip' ? `1.5px solid ${MAROON}` : `1px solid ${BORDER}`,
                                            background: photoMode === 'skip' ? 'rgba(98,33,40,0.08)' : CARD,
                                            color: WOOD,
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {tr('✨ Lewati Dulu', '✨ Skip for Now')}
                                    </button>
                                </div>
                            </div>

                            {error && (
                                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '10px 13px', borderRadius: 12, fontSize: 13 }}>
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={submitting || compressingPhoto}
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
                                    cursor: submitting || compressingPhoto ? 'not-allowed' : 'pointer',
                                    opacity: submitting || compressingPhoto ? 0.7 : 1,
                                    boxShadow: '0 6px 18px rgba(98, 33, 40, 0.24)',
                                }}
                            >
                                {submitting ? tr('Membuat Kartumu...', 'Creating Your Card...') : tr('Buat Member Card Saya →', 'Create My Member Card →')}
                            </button>

                            <div style={{ textAlign: 'center', fontSize: 12.5, color: TEXT_MUTED }}>
                                {tr('Sudah jadi member?', 'Already a member?')}{' '}
                                <Link href="/member/login" style={{ color: MAROON, fontWeight: 700, textDecoration: 'none' }}>
                                    {tr('Buka Kartu Member Saya', 'Open My Member Card')}
                                </Link>
                            </div>
                        </form>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: '#FEF3C7', color: '#92400E', fontSize: 11, fontWeight: 800, letterSpacing: '0.05em', marginBottom: 8 }}>
                                    {tr('BELUM AKTIF — MENUNGGU PEMBAYARAN', 'NOT ACTIVE YET — PENDING PAYMENT')}
                                </div>
                                <h2 style={{ fontSize: 22, fontWeight: 800, color: WOOD, margin: '0 0 4px' }}>
                                    {tr('Pratinjau Kartumu Sudah Siap!', 'Your Card Preview Is Ready!')}
                                </h2>
                                <p style={{ fontSize: 13, color: TEXT_MUTED, margin: 0, lineHeight: 1.5 }}>
                                    {tr(
                                        'Tunjukkan QR Code di bawah ke kasir Méra Hause / Studio untuk aktivasi langsung, atau bayar via QRIS & konfirmasi via IG DM.',
                                        'Show the QR Code below at Méra Hause / Studio cashier to activate on the spot, or pay via QRIS & confirm on IG DM.',
                                    )}
                                </p>
                            </div>

                            <MeraDigitalMemberCard
                                member={registeredMember}
                                compact
                                pendingBadgeLabel={tr('BELUM AKTIF — MENUNGGU PEMBAYARAN', 'NOT ACTIVE YET — PENDING PAYMENT')}
                            />

                            <div
                                style={{
                                    background: '#FFFBEB',
                                    border: '1px solid #FDE68A',
                                    borderRadius: 16,
                                    padding: '13px 15px',
                                    fontSize: 12.5,
                                    color: '#92400E',
                                    lineHeight: 1.55,
                                }}
                            >
                                <strong>{tr(`2 Cara Mudah Aktivasi (Rp ${MPC_PRICE_NEW.toLocaleString('id-ID')} / 90 Hari):`, `2 Easy Ways to Activate (Rp ${MPC_PRICE_NEW.toLocaleString('id-ID')} / 90 Days):`)}</strong>
                                <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                                    <li><strong>{tr('Di Kasir:', 'At the Cashier:')}</strong> {tr('Tunjukkan QR Code kartumu di Méra Hause atau Méra Self Studio dan bayar di tempat.', 'Show your card QR Code at Méra Hause or Méra Self Studio and pay on the spot.')}</li>
                                    <li><strong>{tr('Online via QRIS & IG DM:', 'Online via QRIS & IG DM:')}</strong> {tr('Scan QRIS di bawah, lalu salin & kirim bukti bayar ke @mera.selfstudio.', 'Scan QRIS below, then copy & send your payment proof to @mera.selfstudio.')}</li>
                                </ol>
                            </div>

                            {/* QRIS Rp 50.000 */}
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ background: '#FAF8F5', border: `1px solid ${BORDER}`, borderRadius: 18, padding: 18, display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: WOOD, marginBottom: 8 }}>
                                        SCAN QRIS · Rp {MPC_PRICE_NEW.toLocaleString('id-ID')}
                                    </div>
                                    <div style={{ background: '#FFF', padding: 12, borderRadius: 14, boxShadow: '0 4px 14px rgba(0,0,0,0.06)' }}>
                                        <QRCode value={qrisPayload} size={172} bgColor="#FFFFFF" fgColor="#1D1D1F" />
                                    </div>
                                    <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 8 }}>
                                        a.n. <strong>Mera Selfstudio</strong>
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, maxWidth: 400, width: '100%', margin: '0 auto', textAlign: 'center' }}>
                                <button
                                    type="button"
                                    onClick={handleCopyDm}
                                    style={{
                                        width: '100%',
                                        padding: '12px 16px',
                                        borderRadius: 13,
                                        border: `1.5px solid ${MAROON}`,
                                        background: copiedDm ? '#ECFDF5' : '#FFF',
                                        color: copiedDm ? '#065F46' : MAROON,
                                        fontSize: 13,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {copiedDm ? '✓ IG DM Confirmation Copied!' : 'Copy IG DM Confirmation'}
                                </button>

                                <a
                                    href={MPC_IG_DM_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                        display: 'block',
                                        textDecoration: 'none',
                                        padding: '13px 16px',
                                        borderRadius: 13,
                                        background: MAROON,
                                        color: '#FFF',
                                        fontSize: 13,
                                        fontWeight: 700,
                                    }}
                                >
                                    Send Proof via IG DM (@mera.selfstudio)
                                </a>

                                <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 4 }}>
                                    <Link href={`/member/card/${registeredMember.member_code}`} style={{ textDecoration: 'none', padding: '8px 4px', color: MAROON, fontSize: 13, fontWeight: 700 }}>
                                        View My Card →
                                    </Link>
                                    <Link href="/member/dashboard" style={{ textDecoration: 'none', padding: '8px 4px', color: WOOD, fontSize: 13, fontWeight: 600 }}>
                                        Open Dashboard →
                                    </Link>
                                </div>
                            </div>
                        </div>
                    )}
                </section>

                {/* Collapsible Quick Terms */}
                <details
                    style={{
                        width: '100%',
                        background: '#F4EFE9',
                        borderRadius: 16,
                        padding: '13px 18px',
                        fontSize: 12,
                        color: WOOD,
                        boxSizing: 'border-box',
                    }}
                >
                    <summary style={{ cursor: 'pointer', fontWeight: 700, listStyle: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Quick Terms &amp; Conditions</span>
                        <span style={{ fontSize: 11, color: TEXT_MUTED }}>View ▾</span>
                    </summary>
                    <ul style={{ margin: '10px 0 0', paddingLeft: 16, lineHeight: 1.65, color: TEXT_MUTED }}>
                        <li>Personal use only (1 card = 1 person), valid for 90 days from activation.</li>
                        <li>Early renewal: Rp {MPC_PRICE_EARLY_RENEWAL.toLocaleString('id-ID')} (before expiry) · Standard renewal: Rp {MPC_PRICE_RENEWAL.toLocaleString('id-ID')}.</li>
                        <li>Live Clock validation required at cashier (screenshots are not accepted).</li>
                        <li>Studio perks apply to regular studio packages (excludes Pas Photo / print-only add-ons), max 1x/day.</li>
                        <li>10% Méra Hause discount applies to 1 main receipt per visit (no split bills).</li>
                    </ul>
                </details>
            </main>
        </div>
    )
}
