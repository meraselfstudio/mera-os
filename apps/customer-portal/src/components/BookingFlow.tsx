'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@mera/supabase/client'
import type { Product, BookingType, Studio, MpcMember } from '@mera/supabase'
import { calcBookingLineItems, getDailyBenefitDayType, getEffectiveMemberStatus } from '@mera/supabase'
import { sanitizeSessionId } from '@/lib/sanitize'
import { getMpcSession } from '@/lib/mpc'
import QRCode from 'react-qr-code'
import PhoneboothPromoCard from './PhoneboothPromoCard'
import { useLanguage } from '@/lib/i18n'

// ── Constants & Design Tokens ────────────────────────────────────

const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif"
const SERIF = "Georgia, 'Times New Roman', serif"
const BG = 'hsl(33, 24%, 93%)'
const BG_NAV = 'hsla(33, 24%, 93%, 0.88)'
const TEXT = '#2e1b1f'
const TEXT_SEC = '#4a3438'
const MAROON = '#622128'
const INSTAGRAM_DM_TARGET = 'mera.selfstudio'
export const CLOSED_DATES = ['2026-08-29']
export const GRANMA_EVENING_ONLY_DATES = ['2026-12-19', '2026-12-20']
const isGranmaRoom = (room?: string | null) => (room ?? '').toLowerCase().includes('closet')

export const VARIANTS = {
    'Basic Studio': [
        { code: 'LG', label: 'Light Grey', hex: '#aaaaaa' },
        { code: 'MR', label: 'Maroon', hex: '#6f0505' },
        { code: 'DG', label: 'Dark Grey', hex: '#494747' },
        { code: 'SP', label: 'Soft Pink', hex: '#E3C0C5' },
        { code: 'CC', label: 'Choco', hex: '#815333' },
        { code: 'GR', label: 'Olive Green', hex: '#7C8052' },
    ]
}

export const WEEKDAY_SLOTS = [
    "12:00", "12:30", "13:00", "13:30", "14:00",
    "14:30", "15:00", "15:30", "16:00", "16:30",
    "17:00", "17:30", "18:00", "18:30", "19:00",
    "19:30", "20:00", "20:30", "21:00"
]

export const WEEKEND_SLOTS = [
    "09:00", "09:30", "10:00", "10:30",
    "11:00", "11:30", "12:00", "12:30",
    "13:00", "13:30", "14:00", "14:30",
    "15:00", "15:30", "16:00", "16:30",
    "17:00", "17:30", "18:00", "18:30",
    "19:00", "19:30", "20:00", "20:30", "21:00"
]

const BOOKING_TYPE_LABELS: Record<BookingType, { label: string; desc: string; icon: string }> = {
    ONLINE_KEEPSLOT: { icon: '📌', label: 'Keep Slot - 6 Jam (Bayar di Studio)', desc: 'Slot terkunci selama 6 jam. Pembayaran (Cash/QRIS) dilakukan di studio saat sesi. Lewat 6 jam, booking otomatis terhapus.' },
    ONLINE_QRIS: { icon: '💳', label: 'Bayar Sekarang via QRIS', desc: 'Bayar sekarang via QRIS. Slot langsung terkonfirmasi 100% tanpa batas waktu 6 jam.' },
}

const ADDON_EDITED_COLORED = 'EDITED_COLORED'
const MONTH_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const STUDIO_CARD_IMAGES: Record<string, string> = {
    'Basic Studio': '/1.basic-studio-card.png',
    'Close Up Room': '/2.close-up-room-card.png',
    'Pas Photo': '/3.pas-photo-card.png',
    "Granma's Closet": "/4.grandmas-closet-card.png",
    "Grandma's Closet": "/4.grandmas-closet-card.png",
}

const DEFAULT_STUDIOS: Studio[] = [
    {
        id: 'Basic Studio',
        name: 'Basic Studio',
        emoji: '🖤',
        description: 'Self Photo & Party Photo Session',
        image_url: '/1.basic-studio-card.png',
        sort_order: 1,
        allowed_categories: ['basic studio'],
        shared_slots_group: null,
        is_active: true,
    },
    {
        id: 'Close Up Room',
        name: 'Close Up Room',
        emoji: '✨',
        description: 'Ganti 3 Background dalam Satu Sesi',
        image_url: '/2.close-up-room-card.png',
        sort_order: 2,
        allowed_categories: ['close up room'],
        shared_slots_group: 'shared_closeup',
        is_active: true,
    },
    {
        id: 'Pas Photo',
        name: 'Pas Photo',
        emoji: '🎩',
        description: 'Pas Photo Formal & Studio',
        image_url: '/3.pas-photo-card.png',
        sort_order: 3,
        allowed_categories: ['pas photo'],
        shared_slots_group: 'shared_closeup',
        is_active: true,
    },
    {
        id: "Granma's Closet",
        name: "Granma's Closet",
        emoji: '👗',
        description: 'Background "Dalam Lemari"',
        image_url: "/4.grandmas-closet-card.png",
        sort_order: 4,
        allowed_categories: ["granma's closet", "grandma's closet"],
        shared_slots_group: null,
        is_active: true,
    },
]

const FALLBACK_GRANMA_PRODUCT: Product = {
    id: 9999,
    nama: "Granma's Closet Session",
    kategori: "Granma's Closet",
    tipe_harga: 'normal',
    harga_dasar: 70000,
    tier_1: null,
    tier_2: null,
    tier_3: null,
    tier_lebih: null,
    max_orang: 2,
    default_bw: false,
    is_addon: false,
    is_active: true,
    pricing_basis: 'qty',
    deskripsi: '1-2 orang • 10 menit sesi foto • foto di dalam lemari • unlimited jepret • free 1 print special frame • soft files berwarna',
    metadata: null,
}

// ── Types ───────────────────────────────────────────────────────
type Step = 'studio' | 'packages' | 'datetime' | 'form' | 'confirm'

interface BookingState {
    selectedRoom: string | null
    selectedPackage: Product | null
    selectedVariant: string | null
    selectedAddons: string[]
    preferredDate: string
    preferredTime: string
    customerName: string
    instagramHandle: string
    bookingType: BookingType
    sessionId: string | null
    registrationId: string | null
    pax: number
}

const INITIAL: BookingState = {
    selectedRoom: 'Basic Studio',
    selectedPackage: null,
    selectedVariant: null,
    selectedAddons: [],
    preferredDate: '',
    preferredTime: '',
    customerName: '',
    instagramHandle: '',
    bookingType: 'ONLINE_KEEPSLOT',
    sessionId: null,
    registrationId: null,
    pax: 1,
}

// ── Helpers ─────────────────────────────────────────────────────
function generateSessionId(name: string, room: string | null, variant: string | null, attempt = 0): string {
    const wibNow = new Date(Date.now() + 7 * 3600 * 1000)
    const dd = String(wibNow.getUTCDate()).padStart(2, '0')
    const sanitizedName = sanitizeSessionId(name).toUpperCase().replace(/-/g, '').slice(0, 6) || 'GUEST'
    let code = 'XXX'
    if (room === 'Basic Studio') {
        code = variant ? sanitizeSessionId(variant).toUpperCase() : 'BS'
    } else if (room === 'Close Up Room') {
        code = 'CU'
    } else if (room === 'Pas Photo') {
        code = 'PS'
    } else if (room === "Granma's Closet" || room === "Grandma's Closet") {
        code = 'GC'
    } else {
        code = Math.random().toString(36).slice(2, 6).toUpperCase()
    }
    if (attempt > 0) {
        const suffix = Math.random().toString(36).slice(2, 4).toUpperCase()
        code = `${code}${suffix}`.slice(0, 6)
    }
    return sanitizeSessionId(`${dd}-${sanitizedName}-${code}`).toUpperCase()
}

const todayISO = () => {
    const now = new Date()
    const wib = new Date(now.getTime() + 7 * 3600 * 1000)
    return wib.toISOString().split('T')[0]
}

const getWIBTimeStr = () => {
    const now = new Date()
    const wib = new Date(now.getTime() + 7 * 3600 * 1000)
    return `${String(wib.getUTCHours()).padStart(2, '0')}:${String(wib.getUTCMinutes()).padStart(2, '0')}`
}

const formatIDR = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

function isSessionIdConflict(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const e = error as { code?: string; message?: string }
    return e.code === '23505' && (e.message ?? '').includes('registrations_session_id_key')
}

// ── Dynamic QRIS Generator ─────────────────────────────────────
function crc16(data: string) {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
        crc ^= data.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            if ((crc & 0x8000) > 0) {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc = crc << 1;
            }
        }
        crc &= 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

function generateDynamicQRIS(amount: number) {
    const REAL_STATIC = "00020101021126690021ID.CO.BANKMANDIRI.WWW01189360000801777298280211717772982880303UMI51440014ID.CO.QRIS.WWW0215ID10253901525400303UMI5204274153033605802ID5915Mera Selfstudio6015Mojokerto (Kab)61056136362070703A0163042FA3";
    let base = REAL_STATIC.slice(0, -8);
    base = base.replace("010211", "010212");

    const amountStr = amount.toString();
    const amountLen = amountStr.length.toString().padStart(2, '0');
    const amountField = `54${amountLen}${amountStr}`;

    const idx = base.indexOf("5802ID");
    if (idx !== -1) {
        base = base.slice(0, idx) + amountField + base.slice(idx);
    } else {
        base += amountField;
    }

    base += "6304";
    return base + crc16(base);
}

// ── Main Component ──────────────────────────────────────────────
export default function BookingFlow() {
    const { lang, tr } = useLanguage()
    const searchParams = useSearchParams()
    const [step, setStep] = useState<Step>('studio')
    const [state, setState] = useState<BookingState>(INITIAL)
    const [allProducts, setAllProducts] = useState<Product[]>([])
    const [addonProducts, setAddonProducts] = useState<Product[]>([])
    const [studios, setStudios] = useState<Studio[]>(DEFAULT_STUDIOS)
    const [loading, setLoading] = useState(false)
    const [ticketLinkCopied, setTicketLinkCopied] = useState(false)
    const [showReschedule, setShowReschedule] = useState(false)
    const [rescDate, setRescDate] = useState('')
    const [rescTime, setRescTime] = useState('')
    const [rescLoading, setRescLoading] = useState(false)
    const [activeMpcMember, setActiveMpcMember] = useState<MpcMember | null>(null)
    const [claimMpcBenefit, setClaimMpcBenefit] = useState(true)
    const [weekdayBenefitChoice, setWeekdayBenefitChoice] = useState<'5min' | '1print'>('5min')

    // Detect active Méra Member Card session (optional — Guest Booking stays 100% open)
    useEffect(() => {
        const session = getMpcSession()
        if (!session) return
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(supabase.from('mera_members') as any)
            .select('*')
            .eq('id', session.member_id)
            .maybeSingle()
            .then(({ data }: { data: MpcMember | null }) => {
                if (data && getEffectiveMemberStatus(data) === 'active') {
                    setActiveMpcMember(data)
                    setState(prev => ({
                        ...prev,
                        customerName: prev.customerName || data.full_name,
                        instagramHandle: prev.instagramHandle || `@${data.instagram_handle}`,
                    }))
                }
            })
    }, [])

    // Fetch Products & Studios
    useEffect(() => {
        supabase.from('products').select('*').eq('is_active', true).order('id')
            .then(({ data }) => {
                let all = (data ?? []) as Product[]
                if (!all.some(p => p.kategori.toLowerCase().includes('closet') || p.nama.toLowerCase().includes('closet'))) {
                    all = [...all, FALLBACK_GRANMA_PRODUCT]
                }
                setAllProducts(all.filter(p => !p.is_addon))
                setAddonProducts(all.filter(p => p.is_addon))
            })
        supabase.from('studios').select('*').eq('is_active', true).order('sort_order')
            .then(({ data }) => {
                if (data && data.length > 0) {
                    let list = data as Studio[]
                    if (!list.some(s => s.id.toLowerCase().includes('closet'))) {
                        const granmaDef = DEFAULT_STUDIOS.find(s => s.id === "Granma's Closet")
                        if (granmaDef) list = [...list, granmaDef]
                    }
                    setStudios(list)
                }
            })
    }, [])

    // URL Pre-select Logic
    useEffect(() => {
        const pkgParam = searchParams.get('package')
        const roomParam = searchParams.get('room')

        if (roomParam && !pkgParam) {
            setState(p => ({ ...p, selectedRoom: roomParam }))
            setStep('studio')
            return
        }
        if (pkgParam) {
            supabase.from('products').select('*').eq('id', Number(pkgParam)).single()
                .then(({ data }) => {
                    if (data) {
                        const product = data as Product
                        let detectedRoom = roomParam || 'Basic Studio'
                        if (!roomParam) {
                            if (product.kategori.toLowerCase().includes('close up')) detectedRoom = 'Close Up Room'
                            else if (product.kategori.toLowerCase().includes('pas photo')) detectedRoom = 'Pas Photo'
                            else if (product.kategori.toLowerCase().includes('closet') || product.kategori.toLowerCase().includes('granma') || product.kategori.toLowerCase().includes('grandma')) detectedRoom = "Granma's Closet"
                        }
                        setState(p => ({ ...p, selectedRoom: detectedRoom, selectedPackage: product }))
                        setStep('datetime')
                    }
                })
        }
    }, [searchParams])

    const filteredPackages = useMemo(() => {
        if (!state.selectedRoom) return []
        return allProducts.filter(p => {
            const cat = p.kategori.toLowerCase()
            const activeStudio = studios.find(s => s.id === state.selectedRoom)
            if (activeStudio && activeStudio.allowed_categories) {
                return activeStudio.allowed_categories.some(allowed => cat.includes(allowed.toLowerCase()))
            }
            return false
        })
    }, [state.selectedRoom, allProducts, studios])

    // Booked Slots Query
    const [bookedSlots, setBookedSlots] = useState<string[]>([])
    useEffect(() => {
        if (!state.preferredDate) {
            setBookedSlots([])
            return
        }
        supabase.from('registrations')
            .select('preferred_time, addons')
            .eq('preferred_date', state.preferredDate)
            .in('status', ['PENDING', 'VERIFIED', 'PROCESSED'])
            .then(({ data }) => {
                if (!data) { setBookedSlots([]); return }
                const selected = state.selectedRoom
                const activeStudio = studios.find(s => s.id === selected)
                let blockRooms: string[] = [selected || '']
                if (activeStudio && activeStudio.shared_slots_group) {
                    blockRooms = studios
                        .filter(s => s.shared_slots_group === activeStudio.shared_slots_group)
                        .map(s => s.id)
                } else if (!activeStudio) {
                    if (selected === 'Close Up Room' || selected === 'Pas Photo') blockRooms = ['Close Up Room', 'Pas Photo']
                }

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const blocked = (data as any[]).filter(row => {
                    const room = row.addons?.room
                    return blockRooms.includes(room)
                }).map((row: { preferred_time: string }) => row.preferred_time)
                setBookedSlots(blocked)
            })
    }, [state.preferredDate, state.selectedRoom, studios])

    const availableSlots = useMemo(() => {
        if (!state.preferredDate) return []
        if (CLOSED_DATES.includes(state.preferredDate)) return []
        const todayStr = todayISO()
        if (state.preferredDate < todayStr) return []
        const d = new Date(`${state.preferredDate}T12:00:00Z`)
        const day = d.getUTCDay()
        const baseSlots = (day === 0 || day === 5 || day === 6) ? WEEKEND_SLOTS : WEEKDAY_SLOTS
        let slots = baseSlots
        if (state.preferredDate === todayStr) {
            const currentTimeStr = getWIBTimeStr()
            slots = slots.filter(slot => slot > currentTimeStr)
        }
        if (isGranmaRoom(state.selectedRoom) && GRANMA_EVENING_ONLY_DATES.includes(state.preferredDate)) {
            slots = slots.filter(slot => slot >= '18:00')
        }
        return slots.filter(slot => !bookedSlots.includes(slot))
    }, [state.preferredDate, state.selectedRoom, bookedSlots])

    // Reschedule Booked Slots Query
    const [rescBookedSlots, setRescBookedSlots] = useState<string[]>([])
    const [rescSlotsLoading, setRescSlotsLoading] = useState(false)

    useEffect(() => {
        if (!rescDate) {
            setRescBookedSlots([])
            return
        }
        setRescSlotsLoading(true)
        supabase.from('registrations')
            .select('id, session_id, preferred_time, addons')
            .eq('preferred_date', rescDate)
            .in('status', ['PENDING', 'VERIFIED', 'PROCESSED'])
            .then(({ data }) => {
                setRescSlotsLoading(false)
                if (!data) { setRescBookedSlots([]); return }
                const selected = state.selectedRoom
                const activeStudio = studios.find(s => s.id === selected)
                let blockRooms: string[] = [selected || '']
                if (activeStudio && activeStudio.shared_slots_group) {
                    blockRooms = studios
                        .filter(s => s.shared_slots_group === activeStudio.shared_slots_group)
                        .map(s => s.id)
                } else if (!activeStudio) {
                    if (selected === 'Close Up Room' || selected === 'Pas Photo') blockRooms = ['Close Up Room', 'Pas Photo']
                }

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const blocked = (data as any[]).filter(row => {
                    if (state.registrationId && row.id === state.registrationId) return false
                    if (state.sessionId && row.session_id === state.sessionId) return false
                    const room = row.addons?.room
                    return blockRooms.includes(room)
                }).map((row: { preferred_time: string }) => row.preferred_time)
                setRescBookedSlots(blocked)
            })
    }, [rescDate, state.selectedRoom, state.registrationId, state.sessionId, studios])

    // Reschedule Available Slots
    const rescAvailableSlots = useMemo(() => {
        if (!rescDate) return []
        if (CLOSED_DATES.includes(rescDate)) return []
        const todayStr = todayISO()
        if (rescDate < todayStr) return []
        const d = new Date(`${rescDate}T12:00:00Z`)
        const day = d.getUTCDay()
        const baseSlots = (day === 0 || day === 5 || day === 6) ? WEEKEND_SLOTS : WEEKDAY_SLOTS
        let slots = baseSlots
        if (rescDate === todayStr) {
            const cur = getWIBTimeStr()
            slots = slots.filter(s => s > cur)
        }
        if (isGranmaRoom(state.selectedRoom) && GRANMA_EVENING_ONLY_DATES.includes(rescDate)) {
            slots = slots.filter(s => s >= '18:00')
        }
        return slots.filter(slot => !rescBookedSlots.includes(slot))
    }, [rescDate, state.selectedRoom, rescBookedSlots])

    const handleReschedule = async () => {
        const regId = state.registrationId
        const sid = state.sessionId
        if ((!regId && !sid) || !rescDate || !rescTime) return
        if (!rescAvailableSlots.includes(rescTime)) {
            alert('Slot jam ini tidak tersedia atau sudah lewat. Silakan pilih jam lain.')
            return
        }
        setRescLoading(true)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (supabase as any).rpc('self_reschedule', {
            p_id: regId || null,
            p_session_id: sid || null,
            p_preferred_date: rescDate,
            p_preferred_time: rescTime,
        })
        setRescLoading(false)
        if (!error) {
            setState(p => {
                const next = { ...p, preferredDate: rescDate, preferredTime: rescTime }
                localStorage.setItem('mera_ticket_state_v2', JSON.stringify(next))
                return next
            })
            setShowReschedule(false)
            alert(`Jadwal berhasil diubah ke ${rescDate} jam ${rescTime}`)
        } else {
            alert('Gagal reschedule: ' + error.message)
        }
    }

    // Price Calculation
    const bookingLineItems = state.selectedPackage
        ? calcBookingLineItems([...allProducts, ...addonProducts], {
            room: state.selectedRoom,
            selected_addons: state.selectedAddons,
            pax: state.pax,
            product_id: state.selectedPackage.id,
        })
        : []
    const displayPrice = bookingLineItems.reduce((sum, item) => sum + item.price, 0)

    const addonProductData = addonProducts.find(
        p =>
            p.nama.toLowerCase().replace(/[\s_]+/g, '') === 'editedcolored' ||
            p.nama.toLowerCase().includes('edit'),
    )
    const addonDisplayPrice = addonProductData?.harga_dasar ?? 20_000

    const needsVariant = state.selectedRoom === 'Basic Studio'
    const isPackageStepComplete = state.selectedPackage &&
        (needsVariant ? state.selectedVariant !== null : true)

    const isBwPackage = (name: string) => name.toLowerCase().includes('self photo') || name.toLowerCase().includes('party photo')
    const isPasPhoto = state.selectedRoom === 'Pas Photo' || (state.selectedPackage && state.selectedPackage.nama.toLowerCase().includes('pas photo'))
    const showAddonSelector = state.selectedPackage ? (!isPasPhoto && (state.selectedPackage.default_bw || isBwPackage(state.selectedPackage.nama))) : false

    // Ticket State Persistence (skip when user deep-links with ?package or ?room)
    useEffect(() => {
        if (searchParams.get('package') || searchParams.get('room')) return
        const saved = localStorage.getItem('mera_ticket_state_v2')
        if (saved) {
            try {
                const parsed = JSON.parse(saved)
                if (parsed && typeof parsed.customerName === 'string') {
                    setState(parsed)
                    setStep('confirm')
                }
            } catch (e) {
                console.error('Failed to parse saved ticket', e)
            }
        }
    }, [searchParams])

    const handleSubmit = async () => {
        setLoading(true)

        if (state.preferredDate && CLOSED_DATES.includes(state.preferredDate)) {
            setLoading(false)
            alert('Maaf, Méra Studio libur / tutup pada tanggal 29 Agustus 2026. Silakan pilih tanggal lain.')
            setStep('datetime')
            return
        }

        if (
            state.preferredDate &&
            state.preferredTime &&
            isGranmaRoom(state.selectedRoom) &&
            GRANMA_EVENING_ONLY_DATES.includes(state.preferredDate) &&
            state.preferredTime < '18:00'
        ) {
            setLoading(false)
            alert("Maaf, Granma's Closet pada tanggal 19 & 20 Desember 2026 hanya buka mulai jam 18:00 WIB.")
            setStep('datetime')
            return
        }

        if (state.preferredDate && state.preferredTime) {
            const { data: slotCheck } = await supabase
                .from('registrations')
                .select('id, addons')
                .eq('preferred_date', state.preferredDate)
                .eq('preferred_time', state.preferredTime)
                .in('status', ['PENDING', 'VERIFIED', 'PROCESSED'])

            if (slotCheck && slotCheck.length > 0) {
                const selected = state.selectedRoom
                const activeStudio = studios.find(s => s.id === selected)
                let blockRooms: string[] = [selected || '']
                if (activeStudio && activeStudio.shared_slots_group) {
                    blockRooms = studios
                        .filter(s => s.shared_slots_group === activeStudio.shared_slots_group)
                        .map(s => s.id)
                } else if (!activeStudio && (selected === 'Close Up Room' || selected === 'Pas Photo')) {
                    blockRooms = ['Close Up Room', 'Pas Photo']
                }
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const conflict = (slotCheck as any[]).some(row =>
                    blockRooms.includes(row.addons?.room)
                )
                if (conflict) {
                    setLoading(false)
                    alert('Maaf, slot waktu ini baru saja dipesan pelanggan lain. Silakan pilih waktu lain.')
                    setStep('datetime')
                    return
                }
            }
        }

        const now = new Date()
        const expiresAt = state.bookingType === 'ONLINE_KEEPSLOT'
            ? new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString()
            : null

        let sid = ''
        let data: { id: string } | null = null
        let error: { message?: string } | null = null

        for (let attempt = 0; attempt < 6; attempt++) {
            sid = generateSessionId(state.customerName, state.selectedRoom, state.selectedVariant, attempt)
            const trimmedIg = state.instagramHandle.trim()
            const payload = {
                customer_name: state.customerName.trim(),
                instagram_handle: trimmedIg.startsWith('@') ? trimmedIg : `@${trimmedIg}`,
                booking_type: state.bookingType,
                preferred_date: state.preferredDate || null,
                preferred_time: state.preferredTime || null,
                session_id: sid,
                expires_at: expiresAt,
                addons: {
                    room: state.selectedRoom,
                    variant: state.selectedVariant,
                    selected_addons: state.selectedAddons,
                    pax: state.pax,
                    product_id: state.selectedPackage?.id ?? null,
                    computed_price: displayPrice,
                    ...(activeMpcMember
                        ? {
                              mpc_member_code: activeMpcMember.member_code,
                              mpc_benefit_claim:
                                  claimMpcBenefit && (state.selectedRoom ?? '').toLowerCase() !== 'pas photo'
                                      ? getDailyBenefitDayType(state.preferredDate) === 'weekday'
                                          ? weekdayBenefitChoice === '5min'
                                              ? 'Weekday (Sen–Kam): Free 5 Menit'
                                              : 'Weekday (Sen–Kam): Free 1 Print'
                                          : 'Weekend (Jum–Min): Free 1 Print'
                                      : null,
                          }
                        : {}),
                }
            }
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const result: any = await (supabase.from('registrations') as any).insert(payload).select('id').single()

            if (!result.error && result.data) {
                data = result.data as { id: string }
                error = null
                break
            }

            if (isSessionIdConflict(result.error)) {
                error = { message: 'Session ID bentrok, mencoba ulang...' }
                continue
            }

            error = result.error
            break
        }

        setLoading(false)
        if (!error && data) {
            const newState = { ...state, registrationId: data.id, sessionId: sid }
            setState(newState)
            localStorage.setItem('mera_ticket_state_v2', JSON.stringify(newState))
            setStep('confirm')
        } else {
            alert(`Gagal booking: ${error?.message || 'Terjadi kendala saat membuat transaksi.'}`)
        }
    }

    const formValid = state.customerName.trim() !== '' && state.instagramHandle.trim() !== ''

    // Step index helper for progress indicator
    const stepOrder: Step[] = ['studio', 'packages', 'datetime', 'form', 'confirm']
    const currentStepIdx = stepOrder.indexOf(step)

    return (
        <main style={{ minHeight: '100dvh', background: BG, color: TEXT, fontFamily: FONT, display: 'flex', flexDirection: 'column' }}>
            {/* ── Sticky Top Nav ───────────────────────────────────── */}
            <nav style={{
                position: 'sticky', top: 0, zIndex: 50,
                background: BG_NAV, backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
                borderBottom: '1px solid rgba(98,33,40,0.08)',
                padding: '12px 20px',
                display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center',
            }}>
                {/* Back Button */}
                {step === 'studio' ? (
                    <Link href="/" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '6px 14px', borderRadius: 999,
                        border: '1px solid rgba(98,33,40,0.15)', background: 'rgba(255,255,255,0.7)',
                        fontSize: 12, fontWeight: 700, color: MAROON, textDecoration: 'none',
                        justifySelf: 'start',
                    }}>
                        ← Home
                    </Link>
                ) : step !== 'confirm' ? (
                    <button onClick={() => {
                        if (step === 'packages') setStep('studio')
                        else if (step === 'datetime') setStep('packages')
                        else if (step === 'form') setStep('datetime')
                    }} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '6px 14px', borderRadius: 999,
                        border: '1px solid rgba(98,33,40,0.15)', background: 'rgba(255,255,255,0.7)',
                        fontSize: 12, fontWeight: 700, color: MAROON, cursor: 'pointer',
                        justifySelf: 'start',
                    }}>
                        ←
                    </button>
                ) : <span />}

                {/* Logo */}
                <Link href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Image src="/mera-logo-maroon.png" alt="Méra" width={90} height={32} style={{ height: 26, width: 'auto' }} priority />
                </Link>

                {/* Right Link */}
                <div style={{ justifySelf: 'end', display: 'flex', gap: 16, alignItems: 'center' }}>
                    <Link href="/pricelist" style={{ fontSize: 12, color: TEXT_SEC, textDecoration: 'none', fontWeight: 600, opacity: 0.7 }}>{tr('Daftar Harga', 'Pricelist')}</Link>
                </div>
            </nav>

            {/* ── Progress Step Bar (Steps 1-4) ────────────────────── */}
            {step !== 'confirm' && (
                <div style={{ maxWidth: 640, width: '100%', margin: '20px auto 0', padding: '0 20px', boxSizing: 'border-box' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
                        {/* Connecting Line */}
                        <div style={{ position: 'absolute', top: 12, left: 24, right: 24, height: 2, background: 'rgba(98,33,40,0.12)', zIndex: 1 }} />
                        <div style={{
                            position: 'absolute', top: 12, left: 24,
                            width: `${(currentStepIdx / 3) * 100}%`, maxWidth: 'calc(100% - 48px)',
                            height: 2, background: MAROON, zIndex: 2, transition: 'width 0.3s ease'
                        }} />

                        {[tr('Studio', 'Studio'), tr('Paket', 'Package'), tr('Jadwal', 'Schedule'), tr('Data Diri', 'Details')].map((label, idx) => {
                            const isDone = currentStepIdx > idx
                            const isCurrent = currentStepIdx === idx
                            return (
                                <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 3, gap: 6 }}>
                                    <div style={{
                                        width: 26, height: 26, borderRadius: '50%',
                                        background: isCurrent ? MAROON : isDone ? MAROON : '#fff',
                                        color: isCurrent || isDone ? '#fff' : TEXT_SEC,
                                        border: `2px solid ${isCurrent || isDone ? MAROON : 'rgba(98,33,40,0.2)'}`,
                                        fontSize: 11, fontWeight: 800,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        boxShadow: isCurrent ? '0 4px 12px rgba(98,33,40,0.25)' : 'none',
                                    }}>
                                        {isDone ? '✓' : idx + 1}
                                    </div>
                                    <span style={{ fontSize: 10, fontWeight: isCurrent ? 700 : 500, color: isCurrent ? MAROON : TEXT_SEC, opacity: isCurrent ? 1 : 0.5 }}>
                                        {label}
                                    </span>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {/* ── Content Container ─────────────────────────────────── */}
            <div style={{ flex: 1, maxWidth: 640, width: '100%', margin: '0 auto', padding: '24px 20px 48px', boxSizing: 'border-box' }}>

                {/* ── STEP 1: STUDIO SELECTION ────────────────────────── */}
                {step === 'studio' && (
                    <section>
                        <div style={{ textAlign: 'center', marginBottom: 28 }}>
                            <p style={{ fontSize: 11, fontWeight: 700, color: MAROON, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 8 }}>Step 1/4</p>
                            <h1 style={{ margin: 0, fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', fontWeight: 700, fontFamily: SERIF, fontStyle: 'italic', color: TEXT }}>
                                {tr('Pilih Studio', 'Choose Studio')}
                            </h1>
                        </div>

                        <div style={{ display: 'grid', gap: 16 }}>
                            {studios.map(st => {
                                const isSelected = state.selectedRoom === st.id
                                const cardImg = STUDIO_CARD_IMAGES[st.id] || st.image_url
                                return (
                                    <div key={st.id}
                                        onClick={() => setState(p => ({ ...p, selectedRoom: st.id }))}
                                        style={{
                                            position: 'relative',
                                            borderRadius: 20, overflow: 'hidden', cursor: 'pointer',
                                            border: isSelected ? `3px solid ${MAROON}` : '1px solid rgba(98,33,40,0.12)',
                                            transition: 'all 0.25s ease',
                                            boxShadow: isSelected ? '0 10px 28px rgba(98,33,40,0.2)' : '0 2px 12px rgba(0,0,0,0.04)'
                                        }}>
                                        {cardImg && (
                                            <div style={{ position: 'relative', width: '100%', aspectRatio: '1.87 / 1', overflow: 'hidden', background: 'rgba(98,33,40,0.04)' }}>
                                                <Image
                                                    src={cardImg}
                                                    alt={st.name}
                                                    fill
                                                    style={{ objectFit: 'cover' }}
                                                    sizes="(max-width: 640px) 100vw, 640px"
                                                />
                                                {isSelected && (
                                                    <div style={{
                                                        position: 'absolute', top: 12, right: 12,
                                                        background: MAROON, color: '#fff',
                                                        fontSize: 11, fontWeight: 800,
                                                        padding: '5px 14px', borderRadius: 999,
                                                        boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
                                                        letterSpacing: '0.05em'
                                                    }}>
                                                        ✓
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>

                        <button onClick={() => setStep('packages')}
                            disabled={!state.selectedRoom}
                            style={{
                                width: '100%', marginTop: 28, background: MAROON, color: '#fff',
                                fontWeight: 800, fontSize: 15, padding: '14px 24px', borderRadius: 999,
                                border: 'none', cursor: 'pointer', boxShadow: '0 8px 24px rgba(98,33,40,0.25)',
                                opacity: state.selectedRoom ? 1 : 0.5
                            }}>
                            {tr('Lanjut →', 'Continue →')}
                        </button>
                    </section>
                )}

                {/* ── STEP 2: PACKAGE & VARIANT SELECTION ────────────── */}
                {step === 'packages' && (
                    <section>
                        <div style={{ textAlign: 'center', marginBottom: 28 }}>
                            <p style={{ fontSize: 11, fontWeight: 700, color: MAROON, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 8 }}>Step 2/4</p>
                            <h1 style={{ margin: 0, fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', fontWeight: 700, fontFamily: SERIF, fontStyle: 'italic', color: TEXT }}>
                                {tr('Pilih Paket', 'Choose Package')}
                            </h1>
                            <p style={{ margin: '6px 0 0', fontSize: 14, color: TEXT_SEC, opacity: 0.6 }}>
                                Studio: <strong style={{ color: MAROON }}>{state.selectedRoom}</strong>
                            </p>
                        </div>

                        {/* Package List */}
                        <div style={{ display: 'grid', gap: 14, marginBottom: 28 }}>
                            {filteredPackages.map(pkg => {
                                const isSelected = state.selectedPackage?.id === pkg.id
                                return (
                                    <div key={pkg.id}
                                        onClick={() => setState(p => ({
                                            ...p,
                                            selectedPackage: pkg,
                                            pax: Math.max(pkg.max_orang || 1, 1)
                                        }))}
                                        style={{
                                            background: isSelected ? 'linear-gradient(135deg, rgba(98,33,40,0.08) 0%, rgba(98,33,40,0.03) 100%)' : 'rgba(255,255,255,0.7)',
                                            border: isSelected ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.1)',
                                            borderRadius: 20, padding: 20, cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            boxShadow: isSelected ? '0 8px 24px rgba(98,33,40,0.12)' : '0 2px 12px rgba(0,0,0,0.03)'
                                        }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                                    <span style={{ fontSize: 16, fontWeight: 700, color: TEXT }}>{pkg.nama}</span>
                                                </div>
                                                <p style={{ margin: 0, fontSize: 12, color: TEXT_SEC, opacity: 0.65, lineHeight: 1.4 }}>
                                                    {pkg.deskripsi || pkg.kategori}
                                                </p>
                                            </div>
                                            <span style={{ fontSize: 16, fontWeight: 800, color: MAROON, whiteSpace: 'nowrap' }}>
                                                {formatIDR(pkg.harga_dasar)}
                                            </span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Pax (Jumlah Orang) Selector */}
                        {state.selectedPackage && (
                            <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 20, padding: 20, marginBottom: 28 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: TEXT }}>
                                            {tr('Jumlah Orang', 'Number of Guests')} ({state.pax} Pax)
                                        </h3>
                                        <p style={{ margin: '4px 0 0', fontSize: 12, color: TEXT_SEC, opacity: 0.6 }}>
                                            {state.selectedPackage.nama.includes('Party')
                                                ? tr('Termasuk 8 orang (Tambahan orang +Rp 25.000/orang)', 'Includes 8 guests (Extra guest +Rp 25.000/person)')
                                                : state.selectedPackage.nama.includes('Pas Photo')
                                                ? tr(`Termasuk ${state.selectedPackage.max_orang} orang`, `Includes ${state.selectedPackage.max_orang} guest(s)`)
                                                : tr('Termasuk 2 orang (Tambahan orang +Rp 25.000/orang)', 'Includes 2 guests (Extra guest +Rp 25.000/person)')}
                                        </p>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1px solid rgba(98,33,40,0.15)', borderRadius: 999, padding: '4px 8px' }}>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setState(p => ({ ...p, pax: Math.max(1, p.pax - 1) }))
                                            }}
                                            disabled={state.pax <= 1}
                                            style={{
                                                width: 32, height: 32, borderRadius: 16, border: 'none',
                                                background: state.pax > 1 ? MAROON : 'rgba(0,0,0,0.05)',
                                                color: state.pax > 1 ? '#fff' : 'rgba(0,0,0,0.3)',
                                                fontSize: 18, fontWeight: 700, cursor: state.pax > 1 ? 'pointer' : 'not-allowed',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}>
                                            −
                                        </button>
                                        <span style={{ fontSize: 16, fontWeight: 800, color: MAROON, minWidth: 24, textAlign: 'center' }}>
                                            {state.pax}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setState(p => ({ ...p, pax: Math.min(20, p.pax + 1) }))
                                            }}
                                            disabled={state.pax >= 20}
                                            style={{
                                                width: 32, height: 32, borderRadius: 16, border: 'none',
                                                background: state.pax < 20 ? MAROON : 'rgba(0,0,0,0.05)',
                                                color: state.pax < 20 ? '#fff' : 'rgba(0,0,0,0.3)',
                                                fontSize: 18, fontWeight: 700, cursor: state.pax < 20 ? 'pointer' : 'not-allowed',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}>
                                            +
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Variant Color Selector for Basic Studio */}
                        {needsVariant && (
                            <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 20, padding: 20, marginBottom: 28 }}>
                                <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: TEXT }}>
                                    {tr('Pilih Warna Background', 'Choose Backdrop Color')} <span style={{ color: MAROON }}>*</span>
                                </h3>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                                    {VARIANTS['Basic Studio'].map(v => {
                                        const isSel = state.selectedVariant === v.code
                                        return (
                                            <button key={v.code}
                                                onClick={() => setState(p => ({ ...p, selectedVariant: v.code }))}
                                                style={{
                                                    background: isSel ? MAROON : 'rgba(255,255,255,0.9)',
                                                    color: isSel ? '#fff' : TEXT,
                                                    border: isSel ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.15)',
                                                    borderRadius: 12, padding: '10px 8px',
                                                    display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
                                                    fontSize: 12, fontWeight: 700
                                                }}>
                                                <span style={{ width: 16, height: 16, borderRadius: '50%', background: v.hex, border: '1px solid rgba(0,0,0,0.15)', flexShrink: 0 }} />
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.label}</span>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Optional Add-on Selector */}
                        {showAddonSelector && (
                            <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 20, padding: 20, marginBottom: 28 }}>
                                <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: TEXT }}>{tr('+ Add-Ons (Opsional)', '+ Add-Ons (Optional)')}</h3>
                                <p style={{ margin: '0 0 16px', fontSize: 12, color: TEXT_SEC, opacity: 0.6 }}>
                                    {tr(
                                        'Paket ini menghasilkan softfile Hitam-Putih. Tambahkan Add-Ons dibawah untuk mendapat cetak dan softfile Ter-Edit dan Berwarna.',
                                        'This package includes Black & White soft copies. Add this option below to receive Edited & Colored prints and soft copies.',
                                    )}
                                </p>

                                <div onClick={() => {
                                    const has = state.selectedAddons.includes(ADDON_EDITED_COLORED)
                                    setState(p => ({
                                        ...p,
                                        selectedAddons: has ? p.selectedAddons.filter(a => a !== ADDON_EDITED_COLORED) : [...p.selectedAddons, ADDON_EDITED_COLORED]
                                    }))
                                }} style={{
                                    background: state.selectedAddons.includes(ADDON_EDITED_COLORED) ? 'linear-gradient(135deg, rgba(98,33,40,0.08) 0%, rgba(98,33,40,0.03) 100%)' : '#fff',
                                    border: state.selectedAddons.includes(ADDON_EDITED_COLORED) ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.15)',
                                    borderRadius: 14, padding: 14, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div>
                                        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: TEXT }}>Edited + Colored</p>
                                        <p style={{ margin: '2px 0 0', fontSize: 11, color: TEXT_SEC, opacity: 0.6 }}>
                                            {tr(`Dapatkan cetak dan softfile Ter-Edit dan Berwarna (+${formatIDR(addonDisplayPrice)})`, `Get Edited & Colored prints and soft copies (+${formatIDR(addonDisplayPrice)})`)}
                                        </p>
                                    </div>
                                    <input type="checkbox" checked={state.selectedAddons.includes(ADDON_EDITED_COLORED)} readOnly style={{ accentColor: MAROON, width: 18, height: 18 }} />
                                </div>
                            </div>
                        )}

                        <button onClick={() => setStep('datetime')}
                            disabled={!isPackageStepComplete}
                            style={{
                                width: '100%', background: MAROON, color: '#fff',
                                fontWeight: 800, fontSize: 15, padding: '14px 24px', borderRadius: 999,
                                border: 'none', cursor: 'pointer', boxShadow: '0 8px 24px rgba(98,33,40,0.25)',
                                opacity: isPackageStepComplete ? 1 : 0.5
                            }}>
                            {tr('Lanjut →', 'Continue →')}
                        </button>
                    </section>
                )}

                {/* ── STEP 3: DATE & TIME PICKER (Mobile-First Single Screen) ── */}
                {step === 'datetime' && (
                    <section style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                        <div style={{ textAlign: 'center', marginBottom: 12 }}>
                            <p style={{ fontSize: 10, fontWeight: 700, color: MAROON, letterSpacing: '0.15em', textTransform: 'uppercase', margin: '0 0 2px' }}>Step 3/4</p>
                            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, fontFamily: SERIF, fontStyle: 'italic', color: TEXT }}>
                                {tr('Pilih Tanggal & Jam', 'Choose Date & Time')}
                            </h1>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: TEXT_SEC, opacity: 0.6 }}>
                                {tr('Paket:', 'Package:')} <strong style={{ color: MAROON }}>{state.selectedPackage?.nama}</strong>
                            </p>
                        </div>

                        {/* Date Picker Scrollable Pills */}
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: TEXT_SEC, marginBottom: 6, opacity: 0.7, letterSpacing: '0.05em' }}>
                                {tr('Pilih Tanggal Sesi Foto', 'Select Session Date')}
                            </label>
                            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', paddingBottom: 4, margin: '0 -20px', paddingInline: 20 }}>
                                <div style={{ display: 'flex', gap: 8, width: 'max-content' }}>
                                    {Array.from({ length: 35 }).map((_, i) => {
                                        const wib = new Date(Date.now() + 7 * 3600 * 1000)
                                        wib.setUTCDate(wib.getUTCDate() + i)
                                        const iso = wib.toISOString().split('T')[0]
                                        const isClosed = CLOSED_DATES.includes(iso)
                                        const isSel = state.preferredDate === iso
                                        const dayName = DAY_SHORT[wib.getUTCDay()]
                                        const dateNum = wib.getUTCDate()
                                        const monthName = MONTH_ID[wib.getUTCMonth()].slice(0, 3)

                                        return (
                                            <button key={iso}
                                                onClick={() => {
                                                    if (isClosed) {
                                                        alert(`Méra Studio Libur / Tutup pada tanggal ${dateNum} ${MONTH_ID[wib.getUTCMonth()]} ${wib.getUTCFullYear()}.`)
                                                    }
                                                    setState(p => ({ ...p, preferredDate: iso, preferredTime: '' }))
                                                }}
                                                style={{
                                                    background: isClosed ? 'rgba(98,33,40,0.06)' : isSel ? MAROON : 'rgba(255,255,255,0.85)',
                                                    color: isClosed ? 'rgba(98,33,40,0.45)' : isSel ? '#fff' : TEXT,
                                                    border: isClosed ? '1px dashed rgba(98,33,40,0.3)' : isSel ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.12)',
                                                    borderRadius: 12, padding: '8px 12px',
                                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1,
                                                    cursor: isClosed ? 'not-allowed' : 'pointer', minWidth: 54, flexShrink: 0,
                                                    opacity: isClosed ? 0.65 : 1
                                                }}>
                                                <span style={{ fontSize: 9, fontWeight: 700, opacity: isSel ? 0.8 : 0.5, textTransform: 'uppercase' }}>{dayName}</span>
                                                <span style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.1 }}>{dateNum}</span>
                                                <span style={{ fontSize: 9, fontWeight: 700, color: isClosed ? MAROON : undefined, opacity: isSel ? 0.8 : 0.6 }}>{isClosed ? 'LIBUR' : monthName}</span>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Slot Grid */}
                        {state.preferredDate && (
                            <div style={{ background: 'rgba(255,255,255,0.75)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 16, padding: 12, marginBottom: 14 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <label style={{ fontSize: 10, fontWeight: 700, color: TEXT_SEC, opacity: 0.7, letterSpacing: '0.05em' }}>
                                        {tr('Pilih Slot Waktu Sesi Foto', 'Select Session Time Slot')}
                                    </label>
                                    <span style={{ fontSize: 10, color: MAROON, fontWeight: 700 }}>
                                        {availableSlots.length} {tr('slot tersisa', 'slots left')}
                                    </span>
                                </div>

                                {isGranmaRoom(state.selectedRoom) && GRANMA_EVENING_ONLY_DATES.includes(state.preferredDate) && (
                                    <p style={{ fontSize: 11, color: MAROON, background: 'rgba(98,33,40,0.07)', padding: '6px 10px', borderRadius: 8, margin: '0 0 10px', fontWeight: 600 }}>
                                        {tr("ℹ️ Granma's Closet pada 19 & 20 Desember 2026 hanya buka mulai jam 18:00 WIB.", "ℹ️ Granma's Closet on Dec 19 & 20, 2026 is only open from 18:00 WIB.")}
                                    </p>
                                )}

                                {CLOSED_DATES.includes(state.preferredDate) ? (
                                    <div style={{ textAlign: 'center', color: MAROON, fontSize: 13, padding: '16px 0', fontWeight: 700 }}>
                                        {tr(`🔴 Méra Studio Libur / Tutup pada tanggal ini (${state.preferredDate}). Pendaftaran tidak dibuka.`, `🔴 Méra Studio is closed on this date (${state.preferredDate}). Bookings are unavailable.`)}
                                    </div>
                                ) : availableSlots.length === 0 ? (
                                    <p style={{ textAlign: 'center', color: TEXT_SEC, opacity: 0.6, fontSize: 12, padding: '12px 0', margin: 0 }}>
                                        {tr('Semua slot untuk tanggal ini sudah penuh. Silakan pilih tanggal lain.', 'All slots for this date are full. Please select another date.')}
                                    </p>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                                        {availableSlots.map(time => {
                                            const isSel = state.preferredTime === time
                                            return (
                                                <button key={time}
                                                    onClick={() => setState(p => ({ ...p, preferredTime: time }))}
                                                    style={{
                                                        background: isSel ? MAROON : '#fff',
                                                        color: isSel ? '#fff' : TEXT,
                                                        border: isSel ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.15)',
                                                        borderRadius: 10, padding: '7px 2px',
                                                        fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                                        textAlign: 'center'
                                                    }}>
                                                    {time}
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        <button onClick={() => setStep('form')}
                            disabled={!state.preferredDate || !state.preferredTime}
                            style={{
                                width: '100%', background: MAROON, color: '#fff',
                                fontWeight: 800, fontSize: 14, padding: '12px 20px', borderRadius: 999,
                                border: 'none', cursor: 'pointer', boxShadow: '0 6px 20px rgba(98,33,40,0.22)',
                                opacity: state.preferredDate && state.preferredTime ? 1 : 0.5
                            }}>
                            {tr('Lanjut →', 'Continue →')}
                        </button>
                    </section>
                )}

                {/* ── STEP 4: FORM & CHECKOUT ─────────────────────────── */}
                {step === 'form' && (
                    <section>
                        <div style={{ textAlign: 'center', marginBottom: 28 }}>
                            <p style={{ fontSize: 11, fontWeight: 700, color: MAROON, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 8 }}>Step 4/4</p>
                            <h1 style={{ margin: 0, fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', fontWeight: 700, fontFamily: SERIF, fontStyle: 'italic', color: TEXT }}>
                                {tr('Data Diri', 'Your Details')}
                            </h1>
                            <p style={{ margin: '6px 0 0', fontSize: 14, color: TEXT_SEC, opacity: 0.6 }}>
                                {tr('Masukkan nama kamu dan instagram untuk pengiriman soft file dan komunikasi lainnya.', 'Enter your name and Instagram handle for soft copy delivery and session updates.')}
                            </p>
                        </div>

                        {/* Active MPC Member Banner & Daily Benefit Option */}
                        {activeMpcMember && (
                            <div
                                style={{
                                    background: 'linear-gradient(135deg, rgba(98,33,40,0.09) 0%, rgba(44,24,16,0.05) 100%)',
                                    border: `1.5px solid rgba(98,33,40,0.28)`,
                                    borderRadius: 18,
                                    padding: 16,
                                    marginBottom: 18,
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                                    <span style={{ fontSize: 12, fontWeight: 800, color: MAROON, letterSpacing: '0.06em' }}>
                                        ★ MÉRA MEMBER CARD AKTIF
                                    </span>
                                    <span style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700, background: MAROON, color: '#FFF', padding: '2px 8px', borderRadius: 999 }}>
                                        {activeMpcMember.member_code}
                                    </span>
                                </div>
                                {(state.selectedRoom ?? '').toLowerCase() === 'pas photo' ? (
                                    <p style={{ margin: 0, fontSize: 12, color: TEXT_SEC }}>
                                        Benefit harian studio tidak berlaku untuk paket Pas Photo (hanya paket studio reguler).
                                    </p>
                                ) : (
                                    <div>
                                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 13, color: TEXT }}>
                                            <input
                                                type="checkbox"
                                                checked={claimMpcBenefit}
                                                onChange={e => setClaimMpcBenefit(e.target.checked)}
                                                style={{ marginTop: 2, accentColor: MAROON }}
                                            />
                                            <span>
                                                <strong>Klaim Benefit Harian Member Card:</strong>{' '}
                                                {getDailyBenefitDayType(state.preferredDate) === 'weekday'
                                                    ? 'Weekday (Sen–Kam) — pilih salah satu:'
                                                    : 'Weekend (Jum–Min): Free 1 Print'}
                                                <span style={{ display: 'block', fontSize: 11, color: TEXT_SEC, opacity: 0.75, marginTop: 2 }}>
                                                    Akan dicatat di booking kamu. Tunjukkan Live Member Card di kasir saat datang.
                                                </span>
                                            </span>
                                        </label>
                                        {claimMpcBenefit && getDailyBenefitDayType(state.preferredDate) === 'weekday' && (
                                            <div style={{ display: 'flex', gap: 8, marginTop: 10, paddingLeft: 24, flexWrap: 'wrap' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => setWeekdayBenefitChoice('5min')}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 999,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        border: weekdayBenefitChoice === '5min' ? `1.5px solid ${MAROON}` : '1px solid rgba(44,24,16,0.18)',
                                                        background: weekdayBenefitChoice === '5min' ? MAROON : '#FFF',
                                                        color: weekdayBenefitChoice === '5min' ? '#FFF' : TEXT,
                                                    }}
                                                >
                                                    ⏱ Free 5 Menit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setWeekdayBenefitChoice('1print')}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 999,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        border: weekdayBenefitChoice === '1print' ? `1.5px solid ${MAROON}` : '1px solid rgba(44,24,16,0.18)',
                                                        background: weekdayBenefitChoice === '1print' ? MAROON : '#FFF',
                                                        color: weekdayBenefitChoice === '1print' ? '#FFF' : TEXT,
                                                    }}
                                                >
                                                    🖨 Free 1 Print
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Customer Form */}
                        <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 20, padding: 20, marginBottom: 24 }}>
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: TEXT_SEC, marginBottom: 6 }}>{tr('Nama*', 'Name*')}</label>
                                <input type="text"
                                    placeholder="..."
                                    value={state.customerName}
                                    onChange={e => setState(p => ({ ...p, customerName: e.target.value }))}
                                    style={{
                                        width: '100%', padding: '12px 14px', background: '#fff',
                                        border: '1px solid rgba(98,33,40,0.2)', borderRadius: 12, color: TEXT,
                                        fontSize: 14, outline: 'none', boxSizing: 'border-box'
                                    }} />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: TEXT_SEC, marginBottom: 6 }}>Instagram*</label>

                                <input type="text"
                                    placeholder="@..."
                                    value={state.instagramHandle}
                                    onChange={e => setState(p => ({ ...p, instagramHandle: e.target.value }))}
                                    style={{
                                        width: '100%', padding: '12px 14px', background: '#fff',
                                        border: '1px solid rgba(98,33,40,0.2)', borderRadius: 12, color: TEXT,
                                        fontSize: 14, outline: 'none', boxSizing: 'border-box'
                                    }} />
                                <p style={{ margin: '6px 0 0', fontSize: 12, color: TEXT_SEC, opacity: 0.6 }}>
                                    {tr('Pastikan nama akun instagram @username sudah benar dan aktif.', 'Make sure your Instagram @username is active and spelled correctly.')}
                                </p>
                            </div>
                        </div>

                        {/* Payment Type Selection */}
                        <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(98,33,40,0.1)', borderRadius: 20, padding: 20, marginBottom: 24 }}>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: TEXT_SEC, marginBottom: 12 }}>{tr('METODE PEMBAYARAN', 'PAYMENT METHOD')}</label>

                            <div style={{ display: 'grid', gap: 10 }}>
                                {(['ONLINE_KEEPSLOT', 'ONLINE_QRIS'] as BookingType[]).map(type => {
                                    const isSel = state.bookingType === type
                                    const meta = BOOKING_TYPE_LABELS[type]
                                    const label = lang === 'en'
                                        ? (type === 'ONLINE_QRIS' ? 'Pay Now via Instant QRIS' : 'Keep Slot - 6 Hours (Pay at Studio)')
                                        : meta.label
                                    const desc = lang === 'en'
                                        ? (type === 'ONLINE_QRIS' ? 'Pay instantly via QRIS — slot 100% locked immediately.' : 'Slot held for 6 hours. Pay Cash/QRIS at studio.')
                                        : meta.desc
                                    return (
                                        <div key={type}
                                            onClick={() => setState(p => ({ ...p, bookingType: type }))}
                                            style={{
                                                background: isSel ? 'linear-gradient(135deg, rgba(98,33,40,0.08) 0%, rgba(98,33,40,0.03) 100%)' : '#fff',
                                                border: isSel ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.15)',
                                                borderRadius: 14, padding: 14, cursor: 'pointer',
                                                display: 'flex', gap: 12, alignItems: 'center'
                                            }}>
                                            <span style={{ fontSize: 24 }}>{meta.icon}</span>
                                            <div style={{ flex: 1 }}>
                                                <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: TEXT }}>{label}</p>
                                                <p style={{ margin: '2px 0 0', fontSize: 11, color: TEXT_SEC, opacity: 0.65 }}>{desc}</p>
                                            </div>
                                            <input type="radio" checked={isSel} readOnly style={{ accentColor: MAROON, width: 18, height: 18 }} />
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Order Summary */}
                        <div style={{ background: 'linear-gradient(135deg, rgba(98,33,40,0.08) 0%, rgba(98,33,40,0.03) 100%)', border: '1px solid rgba(98,33,40,0.15)', borderRadius: 20, padding: 20, marginBottom: 28 }}>
                            <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: TEXT }}>{tr('Ringkasan Pesanan', 'Order Summary')}</h3>

                            <div style={{ display: 'grid', gap: 8, fontSize: 13, color: TEXT_SEC }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Studio</span>
                                    <strong style={{ color: TEXT }}>{state.selectedRoom}</strong>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{tr('Paket Sesi', 'Package')}</span>
                                    <strong style={{ color: TEXT }}>{state.selectedPackage?.nama}</strong>
                                </div>
                                {state.selectedVariant && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span>Background</span>
                                        <strong style={{ color: TEXT }}>{VARIANTS['Basic Studio'].find(v => v.code === state.selectedVariant)?.label}</strong>
                                    </div>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{tr('Jadwal Sesi', 'Schedule')}</span>
                                    <strong style={{ color: TEXT }}>{state.preferredDate} ({state.preferredTime})</strong>
                                </div>

                                <div style={{ borderTop: '1px solid rgba(98,33,40,0.15)', paddingTop: 10, marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontWeight: 700, fontSize: 15, color: TEXT }}>{tr('Total Biaya', 'Total Price')}</span>
                                    <span style={{ fontWeight: 800, fontSize: 18, color: MAROON }}>{formatIDR(displayPrice)}</span>
                                </div>
                            </div>
                        </div>

                        <button onClick={handleSubmit}
                            disabled={!formValid || loading}
                            style={{
                                width: '100%', background: MAROON, color: '#fff',
                                fontWeight: 800, fontSize: 15, padding: '14px 24px', borderRadius: 999,
                                border: 'none', cursor: 'pointer', boxShadow: '0 8px 24px rgba(98,33,40,0.25)',
                                opacity: formValid && !loading ? 1 : 0.5
                            }}>
                            {loading ? tr('Membuat Pesanan...', 'Creating Booking...') : tr('Konfirmasi Booking Sekarang 📸', 'Confirm Booking Now 📸')}
                        </button>
                    </section>
                )}

                {/* ── STEP 5: TICKET CONFIRMATION ────────────────────── */}
                {step === 'confirm' && (
                    <section style={{ textAlign: 'center' }}>
                        <div style={{ marginBottom: 24 }}>
                            <span style={{ fontSize: 40 }}>🎉</span>
                            <h1 style={{ margin: '8px 0 4px', fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', fontWeight: 700, fontFamily: SERIF, fontStyle: 'italic', color: TEXT }}>
                                {tr('Booking Berhasil!', 'Booking Confirmed!')}
                            </h1>
                            <p style={{ margin: 0, fontSize: 14, color: TEXT_SEC, opacity: 0.65 }}>
                                {tr('Simpan tiket ini & tunjukkan kepada kasir saat sesi.', 'Save this ticket & show it to our crew at the studio.')}
                            </p>
                        </div>

                        {/* Ticket Card */}
                        <div style={{ background: '#fff', border: '1px solid rgba(98,33,40,0.15)', borderRadius: 24, padding: 24, boxShadow: '0 12px 36px rgba(98,33,40,0.12)', textAlign: 'left', marginBottom: 28, position: 'relative', overflow: 'hidden' }}>
                            <div style={{ background: MAROON, color: '#fff', padding: '14px 20px', margin: '-24px -24px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <p style={{ margin: 0, fontSize: 10, opacity: 0.8, textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>SESSION CODE</p>
                                    <p style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '0.05em' }}>{state.sessionId || 'PENDING'}</p>
                                </div>
                                <span style={{ fontSize: 11, fontWeight: 800, background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: 999 }}>
                                    {state.bookingType === 'ONLINE_QRIS' ? 'QRIS' : 'KEEP SLOT'}
                                </span>
                            </div>

                            <div style={{ display: 'grid', gap: 12, fontSize: 13, color: TEXT_SEC, marginBottom: 20 }}>
                                <div>
                                    <span style={{ fontSize: 11, opacity: 0.5, textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>{tr('NAMA PEMESAN', 'GUEST NAME')}</span>
                                    <strong style={{ fontSize: 15, color: TEXT }}>{state.customerName} ({state.instagramHandle})</strong>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                    <div>
                                        <span style={{ fontSize: 11, opacity: 0.5, textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>{tr('STUDIO & PAKET', 'STUDIO & PACKAGE')}</span>
                                        <strong style={{ color: TEXT }}>{state.selectedRoom} — {state.selectedPackage?.nama}</strong>
                                    </div>
                                    <div>
                                        <span style={{ fontSize: 11, opacity: 0.5, textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>{tr('TANGGAL & JAM', 'DATE & TIME')}</span>
                                        <strong style={{ color: MAROON }}>{state.preferredDate} ({state.preferredTime})</strong>
                                    </div>
                                </div>
                            </div>

                            {/* QRIS Dynamic Display if QRIS booking */}
                            {state.bookingType === 'ONLINE_QRIS' && displayPrice > 0 && (
                                <div style={{ background: 'rgba(98,33,40,0.04)', border: '1px solid rgba(98,33,40,0.12)', borderRadius: 16, padding: 16, textAlign: 'center', marginBottom: 20 }}>
                                    <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: MAROON }}>{tr('SCAN QRIS UNTUK PEMBAYARAN', 'SCAN QRIS TO PAY')} ({formatIDR(displayPrice)})</p>
                                    <div style={{ background: '#fff', padding: 12, borderRadius: 12, display: 'inline-block', border: '1px solid rgba(0,0,0,0.1)' }}>
                                        <QRCode value={generateDynamicQRIS(displayPrice)} size={160} />
                                    </div>
                                </div>
                            )}

                            {/* QR Code Ticket */}
                            <div style={{ borderTop: '1px dashed rgba(98,33,40,0.2)', paddingTop: 20, textAlign: 'center' }}>
                                <p style={{ margin: '0 0 10px', fontSize: 11, color: TEXT_SEC, opacity: 0.6 }}>{tr('Scan QR Code ini saat tiba di studio untuk Check-in', 'Scan this QR Code at the studio to Check In')}</p>
                                <div style={{ background: '#fff', padding: 10, borderRadius: 12, display: 'inline-block', border: '1px solid rgba(0,0,0,0.08)' }}>
                                    <QRCode value={`https://meraselfstudio.com/checkin?sid=${encodeURIComponent(state.sessionId || '')}`} size={120} />
                                </div>
                            </div>
                        </div>

                        {/* Méra PhoneBooth Promo Card */}
                        <PhoneboothPromoCard />

                        {/* Action Buttons */}
                        <div style={{ display: 'grid', gap: 10 }}>
                            {(state.sessionId || state.registrationId) && (
                                <Link
                                    href={`/tiket/${encodeURIComponent(state.sessionId || state.registrationId || '')}`}
                                    style={{
                                        display: 'block', textAlign: 'center', textDecoration: 'none',
                                        width: '100%', boxSizing: 'border-box',
                                        background: MAROON, color: '#fff',
                                        fontWeight: 800, fontSize: 14, padding: '12px 20px', borderRadius: 999,
                                    }}
                                >
                                    {tr('🎫 Buka Halaman Tiket & Status Live', '🎫 Open Live Ticket & Status')}
                                </Link>
                            )}

                            <button onClick={() => {
                                const ticketId = state.sessionId || state.registrationId
                                if (!ticketId) return
                                const url = `${window.location.origin}/tiket/${encodeURIComponent(ticketId)}`
                                navigator.clipboard.writeText(url).then(() => {
                                    setTicketLinkCopied(true)
                                    setTimeout(() => setTicketLinkCopied(false), 3000)
                                }).catch(() => {
                                    alert(`${tr('Salin link tiket', 'Copy ticket link')}: ${url}`)
                                })
                            }} style={{
                                width: '100%', background: 'rgba(255,255,255,0.85)', color: MAROON,
                                fontWeight: 800, fontSize: 14, padding: '12px 20px', borderRadius: 999,
                                border: '1px solid rgba(98,33,40,0.25)', cursor: 'pointer'
                            }}>
                                {ticketLinkCopied ? tr('✓ Link Tiket Tersalin!', '✓ Ticket Link Copied!') : tr('📋 Salin Link Tiket', '📋 Copy Ticket Link')}
                            </button>

                            <button onClick={() => {
                                setRescDate(state.preferredDate || todayISO())
                                setRescTime('')
                                setShowReschedule(true)
                            }} style={{
                                width: '100%', background: 'rgba(255,255,255,0.8)', color: TEXT,
                                fontWeight: 700, fontSize: 14, padding: '12px 20px', borderRadius: 999,
                                border: '1px solid rgba(98,33,40,0.2)', cursor: 'pointer'
                            }}>
                                {tr('🗓 Reschedule Jadwal', '🗓 Reschedule Session')}
                            </button>

                            <button onClick={() => {
                                localStorage.removeItem('mera_ticket_state_v2')
                                setState(INITIAL)
                                setStep('studio')
                            }} style={{
                                width: '100%', background: 'rgba(98,33,40,0.08)', color: MAROON,
                                fontWeight: 800, fontSize: 14, padding: '12px 20px', borderRadius: 999,
                                border: '1px solid rgba(98,33,40,0.2)', cursor: 'pointer', marginTop: 4
                            }}>
                                {tr('➕ Buat Booking Sesi Baru', '➕ Book Another Session')}
                            </button>

                            <a href={`https://ig.me/m/${INSTAGRAM_DM_TARGET}`} target="_blank" rel="noopener noreferrer" style={{
                                display: 'block', textDecoration: 'none', background: 'transparent',
                                color: MAROON, fontWeight: 700, fontSize: 13, padding: '10px 20px'
                            }}>
                                {tr('Ubah Pesanan via Instagram DM →', 'Modify Booking via Instagram DM →')}
                            </a>
                        </div>

                        {/* Reschedule Modal */}
                        {showReschedule && (
                            <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                                <div style={{ background: BG, borderRadius: 24, padding: 24, maxWidth: 440, width: '100%', textAlign: 'left', border: '1px solid rgba(98,33,40,0.2)' }}>
                                    <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700, color: TEXT, fontFamily: SERIF }}>{tr('Reschedule Jadwal Sesi', 'Reschedule Session')}</h3>
                                    <p style={{ margin: '0 0 16px', fontSize: 12, color: TEXT_SEC, opacity: 0.6 }}>{tr('Pilih tanggal & slot waktu baru untuk sesi fotomu.', 'Pick a new date & time slot for your photo session.')}</p>

                                    <div style={{ marginBottom: 14 }}>
                                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: TEXT_SEC, marginBottom: 6 }}>{tr('TANGGAL BARU', 'NEW DATE')}</label>
                                        <input type="date" min={todayISO()} value={rescDate} onChange={e => { setRescDate(e.target.value); setRescTime('') }}
                                            style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid rgba(98,33,40,0.2)', background: '#fff', fontSize: 13 }} />
                                    </div>

                                    {rescDate && (
                                        <div style={{ marginBottom: 20 }}>
                                            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: TEXT_SEC, marginBottom: 6 }}>
                                                {tr('JAM BARU', 'NEW TIME')} {rescSlotsLoading && <span style={{ fontWeight: 400, opacity: 0.7 }}>{tr('(Memeriksa slot...)', '(Checking slots...)')}</span>}
                                            </label>
                                            {rescAvailableSlots.length === 0 && !rescSlotsLoading ? (
                                                <p style={{ fontSize: 12, color: '#c62828', margin: '6px 0', fontWeight: 600 }}>
                                                    {tr('Tidak ada slot tersedia pada tanggal ini. Silakan pilih tanggal lain.', 'No slots available on this date. Please choose another date.')}
                                                </p>
                                            ) : (
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                                                    {rescAvailableSlots.map(t => (
                                                        <button key={t} onClick={() => setRescTime(t)} style={{
                                                            background: rescTime === t ? MAROON : '#fff',
                                                            color: rescTime === t ? '#fff' : TEXT,
                                                            border: rescTime === t ? `2px solid ${MAROON}` : '1px solid rgba(98,33,40,0.15)',
                                                            borderRadius: 8, padding: '8px 2px', fontSize: 12, fontWeight: 700, cursor: 'pointer'
                                                        }}>
                                                            {t}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', gap: 10 }}>
                                        <button onClick={() => setShowReschedule(false)} style={{ flex: 1, padding: 12, borderRadius: 999, border: '1px solid rgba(0,0,0,0.15)', background: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                                            {tr('Batal', 'Cancel')}
                                        </button>
                                        <button onClick={handleReschedule} disabled={!rescDate || !rescTime || rescLoading || !rescAvailableSlots.includes(rescTime)} style={{ flex: 1, padding: 12, borderRadius: 999, border: 'none', background: MAROON, color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer', opacity: rescDate && rescTime && !rescLoading && rescAvailableSlots.includes(rescTime) ? 1 : 0.5 }}>
                                            {rescLoading ? tr('Menyimpan...', 'Saving...') : tr('Simpan Perubahan', 'Save Changes')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </section>
                )}

            </div>
        </main>
    )
}
