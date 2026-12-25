// ============================================================================
// @mera/supabase — mpc.ts
// Shared business rules, WIB date helpers, and DM templates for
// Méra Member Card Ecosystem v1.0
// ============================================================================

import type { MpcBenefitType, MpcCardDesign, MpcDayType, MpcMember, MpcMemberStatus } from './types/database.types'

// ── Pricing Constants (IDR) ─────────────────────────────────────────────────
export const MPC_PRICE_NEW = 50_000
export const MPC_PRICE_RENEWAL = 40_000
export const MPC_PRICE_EARLY_RENEWAL = 30_000
export const MPC_DURATION_DAYS = 90
export const MPC_HAUSE_STAMP_TARGET = 10
export const MPC_STUDIO_STAMP_TARGET = 5
export const MPC_HAUSE_MIN_STAMP_1 = 50_000
export const MPC_HAUSE_MIN_STAMP_2 = 150_000
export const MPC_HAUSE_MIN_WEEKDAY_SPEND = MPC_HAUSE_MIN_STAMP_1
export const MPC_IG_DM_URL = 'https://ig.me/m/meraselfstudio'
export const MERA_MEMBER_STORAGE_BUCKET = 'mera-member-avatars'
export const MERA_CREW_LOCATIONS = ['Crew Méra Self Studio', 'Crew Méra Hause'] as const

export interface MpcCardDesignMeta {
    id: MpcCardDesign
    label: string
    shortLabel: string
    subtitle: string
    templatePath: string
    isDark: boolean
    isVintage: boolean
}

export const MPC_CARD_DESIGNS: MpcCardDesignMeta[] = [
    {
        id: 'minimalist_light',
        label: '1. Minimalist Light',
        shortLabel: 'Minimalist Light',
        subtitle: 'Paper White & Black',
        templatePath: '/card-minimalist-light.png',
        isDark: false,
        isVintage: false,
    },
    {
        id: 'minimalist_dark',
        label: '2. Minimalist Dark',
        shortLabel: 'Minimalist Dark',
        subtitle: 'Charcoal & Maroon',
        templatePath: '/card-minimalist-dark.png',
        isDark: true,
        isVintage: false,
    },
    {
        id: 'vintage_light',
        label: '3. Vintage Light',
        shortLabel: 'Vintage Light',
        subtitle: 'Warm Cream & Gradient',
        templatePath: '/card-vintage-light.png',
        isDark: false,
        isVintage: true,
    },
    {
        id: 'vintage_dark',
        label: '4. Vintage Dark',
        shortLabel: 'Vintage Dark',
        subtitle: 'Noir & Gradient',
        templatePath: '/card-vintage-dark.png',
        isDark: true,
        isVintage: true,
    },
]

export function normalizeCardDesign(raw?: string | null): MpcCardDesign {
    if (raw === 'minimalist_dark' || raw === 'vintage_light' || raw === 'vintage_dark') {
        return raw
    }
    if (raw === 'retro') return 'vintage_light'
    return 'minimalist_light'
}

export function getCardDesignMeta(raw?: string | null): MpcCardDesignMeta {
    const id = normalizeCardDesign(raw)
    return MPC_CARD_DESIGNS.find(d => d.id === id) ?? MPC_CARD_DESIGNS[0]
}

// ── WIB (UTC+7) Date Helpers ────────────────────────────────────────────────
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

/** Returns current Date shifted so UTC getters correspond to WIB wall-clock time */
export function getWibNowShifted(): Date {
    return new Date(Date.now() + WIB_OFFSET_MS)
}

/** Returns today's date in WIB as YYYY-MM-DD */
export function getWibTodayString(): string {
    return getWibNowShifted().toISOString().slice(0, 10)
}

/**
 * Returns day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday) for a YYYY-MM-DD date string.
 * If omitted, uses today in WIB.
 */
export function getWibDayOfWeek(dateStr?: string | null): number {
    const target = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getWibTodayString()
    const [y, m, d] = target.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/**
 * Méra Hause & Daily Benefits Weekday rule:
 * Weekday = Senin–Kamis (1..4)
 * Weekend = Jumat–Minggu (5, 6, 0)
 */
export function getHauseDayType(dateStr?: string | null): MpcDayType {
    const dow = getWibDayOfWeek(dateStr)
    return dow >= 1 && dow <= 4 ? 'weekday' : 'weekend'
}

/**
 * Méra Self Studio Daily Benefit Weekday rule (Senin–Kamis = weekday, Jumat–Minggu = weekend)
 */
export function getDailyBenefitDayType(dateStr?: string | null): MpcDayType {
    return getHauseDayType(dateStr)
}

/**
 * Méra Self Studio Stamp Earning rule (v3.0):
 * 1 Stamp per photo session (Weekday & Weekend).
 */
export function getStudioStampDayType(dateStr?: string | null): MpcDayType {
    return getHauseDayType(dateStr)
}

/**
 * Méra Hause Stamp Earning rule (v3.0 — same for Weekday & Weekend):
 * - Total >= Rp 150.000 (1 struk) → +2 Stamps
 * - Total >= Rp 50.000  (1 struk) → +1 Stamp
 * - Below Rp 50.000               →  0 Stamps
 */
export function calculateHauseStamps(_dayType: MpcDayType, detectedTotal: number): 0 | 1 | 2 {
    if (detectedTotal >= MPC_HAUSE_MIN_STAMP_2) return 2
    if (detectedTotal >= MPC_HAUSE_MIN_STAMP_1) return 1
    return 0
}

export function calculateStudioStamps(_dateStr?: string | null): 1 {
    return 1
}

/** Extracts clean 1-2 letter monogram initials from a member's full name (first + last word, or first 2 chars for single-word names). */
export function getMemberInitials(fullName: string | null | undefined): string {
    const words = (fullName ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    if (words.length === 0) return 'M'
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}

const INITIALS_GRADIENTS = [
    'linear-gradient(135deg, #622128 0%, #2C1810 100%)',
    'linear-gradient(135deg, #7C2D36 0%, #3E1F1A 100%)',
    'linear-gradient(135deg, #8B4513 0%, #3A1D12 100%)',
    'linear-gradient(135deg, #5C2C2E 0%, #2B1A17 100%)',
    'linear-gradient(135deg, #9A4A35 0%, #4A1C20 100%)',
]

/** Deterministic warm Méra-palette gradient for an initials avatar based on the member's name. */
export function getMemberInitialsGradient(fullName: string | null | undefined): string {
    const clean = (fullName ?? '').trim().toLowerCase()
    if (!clean) return INITIALS_GRADIENTS[0]
    let hash = 0
    for (let i = 0; i < clean.length; i++) {
        hash = (hash * 31 + clean.charCodeAt(i)) >>> 0
    }
    return INITIALS_GRADIENTS[hash % INITIALS_GRADIENTS.length]
}

// ── Member Identity & Code Helpers ──────────────────────────────────────────
export function normalizeInstagramHandle(raw: string): string {
    return raw.trim().replace(/^@+/, '').toLowerCase().replace(/\s+/g, '')
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Generates a member code in format MERA-26-XXXX */
export function generateMemberCode(): string {
    let suffix = ''
    for (let i = 0; i < 4; i++) {
        suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    }
    return `MERA-26-${suffix}`
}

// ── Membership Lifecycle Helpers ────────────────────────────────────────────
export function getDaysRemaining(validUntil: string | null): number | null {
    if (!validUntil) return null
    const endMs = new Date(validUntil).getTime()
    if (Number.isNaN(endMs)) return null
    return Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000))
}

export function getEffectiveMemberStatus(
    member: Pick<MpcMember, 'status' | 'valid_until'>,
): MpcMemberStatus {
    if (member.status === 'active' && member.valid_until) {
        if (new Date(member.valid_until).getTime() < Date.now()) {
            return 'expired'
        }
    }
    return member.status
}

export function isExpiringSoon(
    member: Pick<MpcMember, 'status' | 'valid_until'>,
    thresholdDays = 7,
): boolean {
    if (getEffectiveMemberStatus(member) !== 'active') return false
    const days = getDaysRemaining(member.valid_until)
    return days !== null && days >= 0 && days <= thresholdDays
}

export function getRenewalPrice(member: Pick<MpcMember, 'status' | 'valid_until'>): number {
    return getEffectiveMemberStatus(member) === 'active'
        ? MPC_PRICE_EARLY_RENEWAL
        : MPC_PRICE_RENEWAL
}

/**
 * Checks whether today (WIB) is within H-3 to H+3 of the member's birth_date (YYYY-MM-DD).
 * Handles year boundaries (e.g. Dec 30 .. Jan 2).
 */
export function isBirthdayTreatEligible(birthDate: string | null | undefined): boolean {
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false
    const todayStr = getWibTodayString()
    const [ty, tm, td] = todayStr.split('-').map(Number)
    const [, bm, bd] = birthDate.split('-').map(Number)

    const todayUtc = Date.UTC(ty, tm - 1, td)
    const candidates = [
        Date.UTC(ty - 1, bm - 1, bd),
        Date.UTC(ty, bm - 1, bd),
        Date.UTC(ty + 1, bm - 1, bd),
    ]
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000
    return candidates.some(c => Math.abs(todayUtc - c) <= threeDaysMs)
}

export function formatMpcDateId(isoOrDate: string | null | undefined): string {
    if (!isoOrDate) return '-'
    const d = new Date(isoOrDate)
    if (Number.isNaN(d.getTime())) return isoOrDate
    return d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
    })
}

export function formatMpcDateSlash(isoOrDate: string | null | undefined): string {
    if (!isoOrDate) return '-'
    const d = new Date(isoOrDate)
    if (Number.isNaN(d.getTime())) return isoOrDate
    const parts = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
    }).format(d)
    return parts
}

// ── Labels & DM Copy Templates ──────────────────────────────────────────────
export const MPC_BENEFIT_LABELS: Record<MpcBenefitType, string> = {
    signup_free_5min: 'Daftar Baru: Free 5 Menit Foto Profil',
    weekday_free_5min: 'Weekday (Sen–Kam): Free 5 Menit',
    weekday_free_print: 'Weekday (Sen–Kam): Free 1 Print',
    weekend_free_print: 'Weekend (Jum–Min): Free 1 Print',
    birthday_treat: 'Birthday Treat (H-3 s/d H+3)',
    special_event_treat: 'Special Event: Diskon Sewa Photobooth Méra',
    review_follow_print: 'Extra Reward (Legacy)',
    hause_stamp_add: 'Tambah Stamp Méra Hause',
    hause_stamp_remove: 'Hapus / Koreksi Stamp Méra Hause',
    studio_stamp_add: 'Tambah Stamp Méra Self Studio',
    studio_stamp_remove: 'Hapus / Koreksi Stamp Méra Self Studio',
    hause_milestone_5_weekday_drink: 'Milestone Hause #5 (Legacy)',
    hause_milestone_10: 'Milestone Kafe #10: Free Sesi Foto + Free Produk Méra Hause',
    studio_milestone_3: 'Milestone Studio #3 (Legacy)',
    studio_milestone_5: 'Milestone Studio #5: Free Sesi Foto + Free Produk Méra Hause',
    carry_hause_milestone_10: 'Milestone Kafe #10 (Periode Sebelumnya): Free Sesi + Free Produk Hause',
    carry_studio_milestone_5: 'Milestone Studio #5 (Periode Sebelumnya): Free Sesi + Free Produk Hause',
    full_collection_vip_merch: 'Full Collection (5+10): Merch Eksklusif Méra + Badge VIP',
    membership_early_renewal_30k: 'Early Renewal (+90 Hari — Rp 30.000)',
    membership_renewal_35k: 'Standard Renewal (+90 Hari — Rp 35.000 Legacy)',
    membership_renewal_40k: 'Standard Renewal (+90 Hari — Rp 40.000)',
}

export function buildRegistrationDmTemplate(member: Pick<MpcMember, 'full_name' | 'instagram_handle' | 'member_code'>): string {
    return [
        'Halo Méra! Saya sudah mendaftar Méra Member Card & melakukan pembayaran QRIS Rp 50.000.',
        '',
        `Nama: ${member.full_name}`,
        `Instagram: @${member.instagram_handle}`,
        `Member Code: ${member.member_code}`,
        '',
        '(Lampirkan bukti transfer QRIS di sini ya)',
    ].join('\n')
}

export function buildActivationDmTemplate(
    member: Pick<MpcMember, 'full_name' | 'member_code' | 'valid_until'>,
    portalOrigin = 'https://meraselfstudio.com',
): string {
    const cardUrl = `${portalOrigin}/member/card/${member.member_code}`
    const loginUrl = `${portalOrigin}/member/login`
    return [
        `Halo ${member.full_name}! Selamat bergabung di Méra Member Card`,
        '',
        `Keanggotaan kamu sudah AKTIF hingga ${formatMpcDateId(member.valid_until)}.`,
        `Member Code: ${member.member_code}`,
        '',
        `Kartu Digital: ${cardUrl}`,
        `Dashboard & Klaim Stamp: ${loginUrl}`,
        '',
        'Bonus awal langsung aktif: 2 Stamp Méra Hause + 1 Stamp Méra Self Studio + Free 5 menit sesi foto profil kartu! Sampai ketemu di Méra!',
    ].join('\n')
}

export function buildRenewalReminderDmTemplate(
    member: Pick<MpcMember, 'full_name' | 'member_code' | 'valid_until'>,
    portalOrigin = 'https://meraselfstudio.com',
): string {
    const days = getDaysRemaining(member.valid_until)
    const daysText = days !== null && days > 0 ? `${days} hari lagi` : 'segera berakhir'
    return [
        `Halo ${member.full_name}! Pengingat ramah dari Méra Member Card`,
        '',
        `Masa aktif kartu kamu (${member.member_code}) tersisa ${daysText} (berakhir ${formatMpcDateId(member.valid_until)}).`,
        '',
        'Perpanjang sekarang sebelum masa berlaku habis hanya Rp 30.000 untuk 90 hari berikutnya! (Perpanjangan setelah expired: Rp 40.000). Sisa stamp dari periode sebelumnya tetap berlaku & dapat diteruskan!',
        '',
        `Cek status & stamp kamu di: ${portalOrigin}/member/login`,
        'Balas DM ini jika ingin perpanjang ya!',
    ].join('\n')
}
