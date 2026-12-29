import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPOSClient } from '@mera/supabase'
const supabase = createPOSClient()
import { Clock, RefreshCw, CheckCircle2, Circle, AlertTriangle, Camera, XCircle, ArrowLeft, LogIn, MapPin, Image as ImageIcon, ClipboardCheck, ZoomIn, X, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import type { Crew, Attendance } from '@mera/supabase'
import WeeklySchedulePanel from './WeeklySchedulePanel'
import {
    PIKET_CHECKLIST_ITEMS,
    fetchPiketChecklistFromDb,
    getItemPhotos,
    type PiketChecklistRecord,
} from './PiketChecklistModal'
import {
    calcDistanceMeters,
    calcHauseFlatBonus,
    fetchCrewRulesFromDb,
    formatDistanceLabel,
    getShiftBaseRate,
    loadCrewRules,
} from './owner/crewRulesConfig'
import {
    addDaysISO,
    generateWeeklyScheduleFromHistory,
    getMondayOfWeekISO,
    getShiftMeta,
    loadSavedSchedule,
    type ScheduleEntry,
} from './weeklyScheduleEngine'

// ── Shift Definitions ─────────────────────────────────────────
// Studio Shifts (Senin–Kamis 11.30–21.00, Jum'at–Minggu 08.30–21.00)
// Days: 0=Sun,1=Mon,2=Tue,3=Wed,4=Thu,5=Fri,6=Sat
const STUDIO_SHIFTS = [
    {
        key: 'Weekday Full Time',
        label: 'Weekday Full Time',
        desc: 'Senin – Kamis · 11.30–21.00',
        rate: 75_000,
        startH: 11, startM: 30,
        days: [1, 2, 3, 4] as number[], // Mon-Thu
    },
    {
        key: 'Weekend Shift 1',
        label: 'Weekend Shift 1',
        desc: "Jum'at – Minggu · 08.30–15.00",
        rate: 35_000,
        startH: 8, startM: 30,
        days: [0, 5, 6] as number[], // Fri,Sat,Sun
    },
    {
        key: 'Weekend Shift 2',
        label: 'Weekend Shift 2',
        desc: "Jum'at – Minggu · 14.30–21.00",
        rate: 35_000,
        startH: 14, startM: 30,
        days: [0, 5, 6] as number[],
    },
    {
        key: 'Weekend Full Time',
        label: 'Weekend Full Time',
        desc: "Jum'at – Minggu · 08.30–21.00",
        rate: 100_000,
        startH: 8, startM: 30,
        days: [0, 5, 6] as number[],
    },
] as const

// Méra Hause Cafe Shifts (Operasional 12.00–23.00, Base Rp 60.000, Full Time / Solo Rp 100.000)
const CAFE_SHIFTS = [
    {
        key: 'Cafe Shift 1',
        label: 'Shift 1 (Méra Hause)',
        desc: 'Shift 1 · 11.00–20.00',
        rate: 60_000,
        startH: 11, startM: 0,
        days: [0, 1, 2, 3, 4, 5, 6] as number[],
    },
    {
        key: 'Cafe Shift 2',
        label: 'Shift 2 (Méra Hause)',
        desc: 'Shift 2 · 15.00–23.00',
        rate: 60_000,
        startH: 15, startM: 0,
        days: [0, 1, 2, 3, 4, 5, 6] as number[],
    },
    {
        key: 'Méra Hause Full Time',
        label: 'Full Time (Méra Hause)',
        desc: 'Full Time · 11.00–23.00',
        rate: 100_000,
        startH: 11, startM: 0,
        days: [0, 1, 2, 3, 4, 5, 6] as number[],
    },
] as const

const ALL_SHIFTS = [...STUDIO_SHIFTS, ...CAFE_SHIFTS]
type ShiftItem = typeof ALL_SHIFTS[number]
type ShiftKey = ShiftItem['key']

export function isCafeCrew(c?: Crew | { role?: string; nama?: string } | null): boolean {
    if (!c) return false
    const r = (c.role || '').toLowerCase()
    const n = (c.nama || '').toLowerCase()
    return r.includes('cafe') || r.includes('hause') || r.includes('barista') || n === 'nona' || n === 'rara' || n === 'izza' || n === 'bhagas'
}

// ── Bonus Parameters (synced with Studio Recap Spreadsheet) ───
// Rumus spreadsheet: IF(omset < 1_000_000, 0, 20_000 + QUOTIENT(omset - 1_000_000, 50_000) * 5_000)
// Berlaku setiap hari (Weekday maupun Weekend), dibagi rata ke semua kru PRO yang bertugas hari itu.
const TARGET_DAILY_OMSET = 1_000_000
const GRACE_MINUTES = 10
const PENALTY_PER_10MIN = 5_000

function isWeekendDay(date: Date) {
    const d = date.getDay(); return d === 0 || d === 5 || d === 6
}

function calcLateMinutes(clockInISO: string, shift: ShiftItem): number {
    const d = new Date(clockInISO)
    const start = new Date(d)
    start.setHours(shift.startH, shift.startM, 0, 0)
    const diffMin = Math.floor((d.getTime() - start.getTime()) / 60_000)
    return diffMin > 0 ? diffMin : 0
}

function calcPenalty(lateMin: number, isIntern: boolean): number {
    const rules = loadCrewRules()
    if (isIntern || lateMin <= rules.graceMinutes) return 0
    const overGrace = lateMin - rules.graceMinutes
    return Math.ceil(overGrace / 10) * rules.penaltyPer10Min
}

function calcDailyBonus(omset: number, crewCount: number): number {
    const rules = loadCrewRules()
    if (crewCount === 0) return 0
    if (omset < rules.bonusTargetOmset) return 0
    const over = omset - rules.bonusTargetOmset
    const total = rules.bonusBaseAmount + Math.floor(over / rules.bonusStepOmset) * rules.bonusStepAmount
    return Math.floor(total / crewCount)
}

function fmtRp(n: number) { return `Rp ${n.toLocaleString('id-ID')}` }
function fmtTime(iso: string | null) {
    if (!iso) return '–'
    return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}
function todayISO() {
    const now = new Date()
    const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000)
    return wib.toISOString().slice(0, 10)
}
function wibDayToISOStart(dateStr: string): string {
    try { return new Date(`${dateStr}T00:00:00+07:00`).toISOString() }
    catch { return `${dateStr}T00:00:00Z` }
}
function wibDayToISOEnd(dateStr: string): string {
    try { return new Date(`${dateStr}T23:59:59+07:00`).toISOString() }
    catch { return `${dateStr}T23:59:59Z` }
}

// ── Webcam Hook ───────────────────────────────────────────────
function useCamera() {
    const videoRef = useRef<HTMLVideoElement>(null)
    const [ready, setReady] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const streamRef = useRef<MediaStream | null>(null)

    const start = useCallback(async () => {
        setError(null)
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
            streamRef.current = stream
            if (videoRef.current) {
                videoRef.current.srcObject = stream
                videoRef.current.play()
            }
            setReady(true)
        } catch (e) {
            setError('Camera not accessible. Please ensure camera permissions are granted.')
            setReady(false)
        }
    }, [])

    const stop = useCallback(() => {
        streamRef.current?.getTracks().forEach(t => t.stop())
        streamRef.current = null
        setReady(false)
    }, [])

    const capture = useCallback((meta?: { crewName?: string; type?: string; shift?: string; gpsLabel?: string }): string | null => {
        const video = videoRef.current
        if (!video) return null
        const canvas = document.createElement('canvas')
        const w = video.videoWidth || 640
        const h = video.videoHeight || 480
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return null

        // 1. Draw raw video frame
        ctx.drawImage(video, 0, 0, w, h)

        // 2. Format local date & time
        const now = new Date()
        const pad = (n: number) => String(n).padStart(2, '0')
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
        const dayName = days[now.getDay()]
        const dateStr = `${dayName}, ${pad(now.getDate())} ${months[now.getMonth()]} ${now.getFullYear()}`
        const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} WIB`

        // 3. Render watermark banner overlay at bottom
        const bannerHeight = Math.max(54, Math.round(h * 0.13))
        const fontSize = Math.max(14, Math.round(h * 0.033))
        const smallFontSize = Math.max(11, Math.round(h * 0.026))

        // Dark gradient overlay for clear contrast
        const grad = ctx.createLinearGradient(0, h - bannerHeight, 0, h)
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)')
        grad.addColorStop(0.25, 'rgba(0, 0, 0, 0.75)')
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.92)')
        ctx.fillStyle = grad
        ctx.fillRect(0, h - bannerHeight, w, bannerHeight)

        const leftMargin = Math.max(16, Math.round(w * 0.03))
        const bottomMargin = Math.max(12, Math.round(h * 0.022))

        // Date & Time line
        ctx.textBaseline = 'bottom'
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
        ctx.fillStyle = '#FFFFFF'
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
        ctx.shadowBlur = 4
        ctx.shadowOffsetX = 1
        ctx.shadowOffsetY = 1

        const hasSubtext = Boolean(meta?.crewName || meta?.type)
        const dateY = hasSubtext ? h - bottomMargin - smallFontSize - 5 : h - bottomMargin
        ctx.fillText(`📅 ${dateStr}   ⏰ ${timeStr}`, leftMargin, dateY)

        // Crew info / Action subtext
        if (hasSubtext) {
            ctx.font = `500 ${smallFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
            ctx.fillStyle = '#F5D0A9' // Warm gold accent
            const actionLabel = meta?.type || 'Presensi'
            const shiftLabel = meta?.shift ? ` • ${meta.shift}` : ''
            const gpsSuffix = meta?.gpsLabel ? ` • 📍 ${meta.gpsLabel}` : ''
            ctx.fillText(`👤 ${meta?.crewName || 'Kru'} [${actionLabel}]${shiftLabel}${gpsSuffix} • Méra OS`, leftMargin, h - bottomMargin)
        }

        // Clean up shadow
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0

        return canvas.toDataURL('image/jpeg', 0.85)
    }, [])

    return { videoRef, ready, error, start, stop, capture }
}

// ── Upload photo to Supabase Storage & Google Drive ──────────

interface UploadPhotoResult {
    url: string | null
    error: string | null
}

async function uploadPhoto(base64: string, filename: string, metadata?: any): Promise<UploadPhotoResult> {
    // 1. Trigger background upload to Google Drive immediately
    uploadToDriveBackground(base64, filename, metadata).catch(e => {
        console.error('[Attendance] Drive upload error:', e)
    })

    // 2. Upload to Supabase Storage
    try {
        const res = await fetch(base64)
        if (!res.ok) {
            const msg = `Gagal memproses base64 foto (HTTP ${res.status})`
            console.error('[Attendance] ' + msg)
            return { url: null, error: msg }
        }
        const blob = await res.blob()
        const { data, error } = await supabase.storage
            .from('attendance-photos')
            .upload(filename, blob, { contentType: 'image/jpeg', upsert: true })

        if (error) {
            console.error('[Attendance] Gagal upload foto ke Supabase Storage (attendance-photos):', error)
            return { url: null, error: error.message || 'Supabase Storage error (RLS 403 / Bucket issue)' }
        }

        if (!data?.path) {
            console.error('[Attendance] Upload berhasil tetapi data.path kosong')
            return { url: null, error: 'Storage path kosong' }
        }

        const { data: urlData } = supabase.storage.from('attendance-photos').getPublicUrl(data.path)
        console.log('[Attendance] Berhasil upload foto ke Supabase Storage:', urlData.publicUrl)
        return { url: urlData.publicUrl, error: null }
    } catch (err: any) {
        console.error('[Attendance] Exception upload ke Supabase Storage:', err)
        return { url: null, error: err?.message || 'Gagal koneksi storage' }
    }
}

// ── Background upload to Google Drive via server-side proxy ──

async function uploadToDriveBackground(base64: string, filename: string, metadata?: any) {
    const data = base64.split(',')[1]
    if (!data) {
        console.warn('[Attendance] Drive upload dibatalkan: data base64 kosong')
        return
    }

    const payload = {
        fileName: filename,
        mimeType: 'image/jpeg',
        data,
    }

    const posSecret = import.meta.env.VITE_POS_SECRET || ''

    try {
        const proxyRes = await fetch('/api/upload', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(posSecret ? { 'x-mera-pos-key': posSecret } : {}),
            },
            body: JSON.stringify(payload),
        })
        if (proxyRes.ok) {
            const result = await proxyRes.json().catch(() => null)
            if (result?.ok) {
                console.log('[Attendance] Drive upload success via proxy:', filename)
                return
            } else {
                console.warn('[Attendance] Proxy upload mengembalikan error:', result)
            }
        } else {
            console.warn(`[Attendance] Proxy upload HTTP ${proxyRes.status}`)
        }
    } catch (e) {
        console.error('[Attendance] Background Drive upload failed:', e)
    }
}

// ── GPS Geofence Hook (Radius default 1 km / 1000 m) ─────────
interface AttendanceGpsState {
    status: 'disabled' | 'bypass' | 'unconfigured' | 'checking' | 'ok' | 'too_far' | 'error'
    distanceMeters: number | null
    maxRadiusMeters: number
    accuracyMeters: number | null
    locationName: string
    errorMsg: string | null
    canAttend: boolean
    retry: () => void
}

function useAttendanceGps(bypass: boolean): AttendanceGpsState {
    const rules = loadCrewRules()
    const maxRadiusMeters = Math.max(50, rules.gpsMaxRadiusMeters || 1000)
    const locationName = rules.gpsLocationName || 'Méra SelfStudio & Méra Hause'
    const targetLat = rules.gpsLatitude
    const targetLng = rules.gpsLongitude
    const gpsEnabled = rules.gpsEnabled

    const [status, setStatus] = useState<AttendanceGpsState['status']>(() => {
        if (!gpsEnabled) return 'disabled'
        if (bypass) return 'bypass'
        if (targetLat === null || targetLng === null) return 'unconfigured'
        return 'checking'
    })
    const [distanceMeters, setDistanceMeters] = useState<number | null>(null)
    const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null)
    const [errorMsg, setErrorMsg] = useState<string | null>(null)

    const checkLocation = useCallback(() => {
        if (!gpsEnabled) {
            setStatus('disabled')
            setErrorMsg(null)
            return
        }
        if (bypass) {
            setStatus('bypass')
            setErrorMsg(null)
            return
        }
        if (targetLat === null || targetLng === null) {
            setStatus('unconfigured')
            setErrorMsg('Koordinat lokasi studio belum diatur di Owner Dashboard → Crew → Aturan.')
            return
        }
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setStatus('error')
            setErrorMsg('Browser/perangkat ini tidak mendukung GPS Geolocation.')
            return
        }

        setStatus('checking')
        setErrorMsg(null)

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const dist = calcDistanceMeters(
                    pos.coords.latitude,
                    pos.coords.longitude,
                    targetLat,
                    targetLng
                )
                setDistanceMeters(dist)
                setAccuracyMeters(Math.round(pos.coords.accuracy || 0))
                if (dist <= maxRadiusMeters) {
                    setStatus('ok')
                    setErrorMsg(null)
                } else {
                    setStatus('too_far')
                    setErrorMsg(
                        `Jarak kamu ${formatDistanceLabel(dist)} dari ${locationName} (maksimal ${formatDistanceLabel(maxRadiusMeters)} untuk bisa absen).`
                    )
                }
            },
            (err) => {
                setStatus('error')
                if (err.code === 1) {
                    setErrorMsg('Izin lokasi GPS ditolak. Aktifkan izin lokasi di browser/HP lalu klik Cek Ulang.')
                } else if (err.code === 2) {
                    setErrorMsg('Sinyal GPS tidak tersedia. Pastikan GPS/Location aktif di perangkat.')
                } else {
                    setErrorMsg('Waktu pencarian GPS habis. Coba klik Cek Ulang.')
                }
            },
            { enableHighAccuracy: true, timeout: 15_000, maximumAge: 20_000 }
        )
    }, [gpsEnabled, bypass, targetLat, targetLng, maxRadiusMeters, locationName])

    useEffect(() => {
        checkLocation()
    }, [checkLocation])

    const canAttend =
        status === 'disabled' ||
        status === 'bypass' ||
        status === 'unconfigured' ||
        status === 'ok'

    return {
        status,
        distanceMeters,
        maxRadiusMeters,
        accuracyMeters,
        locationName,
        errorMsg,
        canAttend,
        retry: checkLocation,
    }
}

function GpsStatusBanner({ gps }: { gps: AttendanceGpsState }) {
    if (gps.status === 'disabled') return null

    const isOk = gps.status === 'ok' || gps.status === 'bypass'
    const isWarn = gps.status === 'checking' || gps.status === 'unconfigured'
    const isErr = gps.status === 'too_far' || gps.status === 'error'

    const bg = isOk
        ? 'rgba(16, 185, 129, 0.12)'
        : isWarn
        ? 'rgba(245, 158, 11, 0.12)'
        : 'rgba(239, 68, 68, 0.12)'
    const border = isOk
        ? 'rgba(16, 185, 129, 0.34)'
        : isWarn
        ? 'rgba(245, 158, 11, 0.34)'
        : 'rgba(239, 68, 68, 0.38)'
    const color = isOk ? '#10B981' : isWarn ? '#D97706' : '#EF4444'

    return (
        <div
            style={{
                padding: '9px 12px',
                borderRadius: 'var(--mera-radius-md)',
                marginBottom: 14,
                background: bg,
                border: `1px solid ${border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, minWidth: 0 }}>
                <MapPin size={15} color={color} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 11.5, lineHeight: 1.4, color: 'var(--mera-text-primary)' }}>
                    {gps.status === 'bypass' && (
                        <span style={{ fontWeight: 700, color }}>
                            Mode Owner — validasi GPS radius {formatDistanceLabel(gps.maxRadiusMeters)} dilewati
                        </span>
                    )}
                    {gps.status === 'checking' && (
                        <span style={{ fontWeight: 700, color }}>
                            Mendeteksi lokasi GPS (radius maks {formatDistanceLabel(gps.maxRadiusMeters)})…
                        </span>
                    )}
                    {gps.status === 'ok' && (
                        <>
                            <div style={{ fontWeight: 700, color }}>
                                Lokasi terverifikasi ({formatDistanceLabel(gps.distanceMeters ?? 0)})
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--mera-text-secondary)' }}>
                                Dalam radius {formatDistanceLabel(gps.maxRadiusMeters)} dari {gps.locationName}
                            </div>
                        </>
                    )}
                    {gps.status === 'unconfigured' && (
                        <>
                            <div style={{ fontWeight: 700, color }}>Titik GPS lokasi belum diatur</div>
                            <div style={{ fontSize: 10.5, color: 'var(--mera-text-secondary)' }}>
                                Atur koordinat di Owner Dashboard → Crew → Aturan agar validasi {formatDistanceLabel(gps.maxRadiusMeters)} aktif.
                            </div>
                        </>
                    )}
                    {isErr && (
                        <>
                            <div style={{ fontWeight: 700, color }}>
                                {gps.status === 'too_far' ? 'Di luar radius absen' : 'GPS gagal dideteksi'}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--mera-text-secondary)' }}>
                                {gps.errorMsg}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {gps.status !== 'bypass' && gps.status !== 'unconfigured' && (
                <button
                    type="button"
                    onClick={gps.retry}
                    disabled={gps.status === 'checking'}
                    style={{
                        padding: '5px 9px',
                        borderRadius: 8,
                        border: '1px solid var(--mera-border-strong)',
                        background: 'var(--mera-surface)',
                        color: 'var(--mera-text-primary)',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: gps.status === 'checking' ? 'wait' : 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                    }}
                >
                    <RefreshCw size={11} />
                    Cek Ulang
                </button>
            )}
        </div>
    )
}

// ── Main Component ────────────────────────────────────────────
export default function AttendanceBoard({
    onLogout,
    onClockIn,
    scope = 'all',
    defaultTeamFilter = 'all',
    isOwnerView = false,
}: {
    onLogout?: () => void
    onClockIn?: (crewId: string) => void
    scope?: 'all' | 'studio' | 'cafe'
    defaultTeamFilter?: 'all' | 'studio' | 'cafe' | 'intern'
    hideTeamControls?: boolean
    isOwnerView?: boolean
} = {}) {
    const [crew, setCrew] = useState<Crew[]>([])
    const [attendance, setAttendance] = useState<Attendance[]>([])
    const [historyAttendance, setHistoryAttendance] = useState<Attendance[]>([])
    const [loading, setLoading] = useState(true)
    const teamFilter = scope === 'cafe' ? 'cafe' : defaultTeamFilter

    // Modal states
    const [clockInTarget, setClockInTarget] = useState<Crew | null>(null)
    const [clockOutTarget, setClockOutTarget] = useState<{ crew: Crew; att: Attendance } | null>(null)

    // Owner-only photo gallery & lightbox state
    const [ownerLightbox, setOwnerLightbox] = useState<{ url: string; title: string; subtitle?: string } | null>(null)
    const [ownerGalleryTab, setOwnerGalleryTab] = useState<'absen' | 'piket'>('absen')
    const [ownerGalleryDate, setOwnerGalleryDate] = useState<string>(() => todayISO())
    const [ownerGalleryAtt, setOwnerGalleryAtt] = useState<Attendance[]>([])
    const [ownerGalleryLoading, setOwnerGalleryLoading] = useState(false)
    const [ownerPiketRecord, setOwnerPiketRecord] = useState<PiketChecklistRecord>({})
    const [ownerPiketLoading, setOwnerPiketLoading] = useState(false)


    // Live clock
    const [now, setNow] = useState(new Date())
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 20_000)
        return () => clearInterval(t)
    }, [])

    const load = useCallback(async (silent = false) => {
        if (!silent) setLoading(true)
        const day = todayISO()
        const isoStart = wibDayToISOStart(day)
        const isoEnd = wibDayToISOEnd(day)
        const historySince = `${addDaysISO(day, -56)}T00:00:00+07:00`
        const [{ data: crewData }, { data: attData }, { data: histData }] = await Promise.all([
            (supabase.from('crew') as any).select('*').eq('is_active', true).order('nama'),
            (supabase.from('attendance') as any)
                .select('*')
                .gte('clock_in', isoStart)
                .lte('clock_in', isoEnd)
                .order('clock_in', { ascending: false }),
            (supabase.from('attendance') as any)
                .select('id,crew_id,clock_in,clock_out,shift_type,status')
                .gte('clock_in', historySince)
                .order('clock_in', { ascending: false })
                .limit(1000),
            fetchCrewRulesFromDb(),
        ])

        // Deduplicate crew by lowercase name to ensure clean UI
        const seenNames = new Set<string>()
        const uniqueCrew: Crew[] = []
        for (const c of (crewData ?? []) as Crew[]) {
            const key = c.nama.trim().toLowerCase()
            if (!seenNames.has(key)) {
                seenNames.add(key)
                uniqueCrew.push(c)
            }
        }

        setCrew(uniqueCrew)
        setAttendance((attData ?? []) as Attendance[])
        setHistoryAttendance((histData ?? []) as Attendance[])
        setLoading(false)
    }, [])

    const loadRef = useRef(load)
    loadRef.current = load

    useEffect(() => {
        let mounted = true
        let lastLoadAt = Date.now()

        void loadRef.current(false)

        // Silent visibility-aware polling instead of postgres_changes Realtime (no loading flicker)
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible' && mounted && Date.now() - lastLoadAt > 20_000) {
                lastLoadAt = Date.now()
                void loadRef.current(true)
            }
        }
        document.addEventListener('visibilitychange', onVisibilityChange)

        const pollId = window.setInterval(() => {
            if (document.visibilityState === 'visible' && mounted) {
                lastLoadAt = Date.now()
                void loadRef.current(true)
            }
        }, 60_000)

        return () => {
            mounted = false
            window.clearInterval(pollId)
            document.removeEventListener('visibilitychange', onVisibilityChange)
        }
    }, [])

    // Scope crew & attendance so Studio never sees Hause crew (and vice versa)
    const scopedCrew = crew.filter(c => {
        const isCafe = isCafeCrew(c)
        if (scope === 'studio') return !isCafe
        if (scope === 'cafe') return isCafe
        return true
    })
    const scopedCrewIds = new Set(scopedCrew.map(c => c.id))
    const scopedAttendance = attendance.filter(a => scopedCrewIds.has(a.crew_id))

    // Derived maps
    const activeAttByCrew = new Map<string, Attendance>()
    const completedAttByCrew = new Map<string, Attendance>()
    scopedAttendance.forEach(a => {
        if (a.status === 'ACTIVE') activeAttByCrew.set(a.crew_id, a)
        else if (a.status === 'COMPLETED') completedAttByCrew.set(a.crew_id, a)
    })

    const filteredCrew = scopedCrew
        .filter(c => {
            const isIntern = (c as any).status_gaji === 'INTERN'
            const isCafe = isCafeCrew(c)
            if (teamFilter === 'cafe') return isCafe
            if (teamFilter === 'intern') return isIntern
            if (teamFilter === 'studio') return !isCafe && !isIntern
            return true
        })
        .sort((a, b) => {
            const rank = (id: string) => (activeAttByCrew.has(id) ? 0 : completedAttByCrew.has(id) ? 2 : 1)
            const diff = rank(a.id) - rank(b.id)
            return diff !== 0 ? diff : a.nama.localeCompare(b.nama)
        })

    const wibClock = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, ':')

    // Load Attendance & Piket Photos for the selected date (visible for both Owner & Crew)
    const loadOwnerPhotosForDate = useCallback(async (dateStr: string) => {
        setOwnerGalleryLoading(true)
        setOwnerPiketLoading(true)
        try {
            const isoStart = wibDayToISOStart(dateStr)
            const isoEnd = wibDayToISOEnd(dateStr)
            const [attRes, piketRec] = await Promise.all([
                (supabase.from('attendance') as any)
                    .select('*')
                    .gte('clock_in', isoStart)
                    .lte('clock_in', isoEnd)
                    .order('clock_in', { ascending: false }),
                fetchPiketChecklistFromDb(dateStr),
            ])
            setOwnerGalleryAtt((attRes.data ?? []) as Attendance[])
            setOwnerPiketRecord(piketRec)
        } catch (err) {
            console.error('[AttendancePhotos] Gagal memuat foto absen/piket:', err)
        } finally {
            setOwnerGalleryLoading(false)
            setOwnerPiketLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadOwnerPhotosForDate(ownerGalleryDate)
    }, [ownerGalleryDate, loadOwnerPhotosForDate])

    const crewNameById = useMemo(() => {
        const m = new Map<string, Crew>()
        crew.forEach(c => m.set(c.id, c))
        return m
    }, [crew])

    // Derive today's planned shift per crew (unified Studio + Hause schedule)
    const todayScheduleByCrew = useMemo(() => {
        const map = new Map<string, ScheduleEntry>()
        if (crew.length === 0) return map
        const today = todayISO()
        const monday = getMondayOfWeekISO(today)
        const saved = loadSavedSchedule(monday)
        const sched =
            saved ??
            generateWeeklyScheduleFromHistory({
                crews: crew,
                history: historyAttendance,
                weekStartISO: monday,
                historyDaysUsed: 56,
            })
        const todayDay = sched.days.find(d => d.dateISO === today)
        todayDay?.entries.forEach(e => map.set(e.crewId, e))
        return map
    }, [crew, historyAttendance])

    if (loading) return (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--mera-text-tertiary)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div>
                <p style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Clock size={26} color="var(--mera-text-tertiary)" /></p>
                <p style={{ fontSize: 13 }}>Memuat absensi kru…</p>
            </div>
        </div>
    )

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* ── Clean Compact Header Bar ───────────────────── */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '2px 2px 6px',
                    borderBottom: '1px solid var(--mera-border)',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span
                        style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: 'var(--mera-text-primary)',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            letterSpacing: '0.02em',
                        }}
                    >
                        {wibClock}
                    </span>
                    <span style={{ fontSize: 12.5, color: 'var(--mera-text-secondary)', fontWeight: 500 }}>
                        {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </span>
                </div>
            </div>

            {/* ── Crew Cards Grid ────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12, paddingBottom: 4 }}>
                {filteredCrew.length === 0 && (
                    <div style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 13, padding: 36, background: 'var(--mera-surface)', borderRadius: 16, border: '1px solid var(--mera-border)' }}>
                        Tidak ada kru pada filter ini.
                    </div>
                )}
                {filteredCrew.map(c => {
                    const isIntern = (c as any).status_gaji === 'INTERN'
                    const isCafe = isCafeCrew(c)
                    const activeAtt = activeAttByCrew.get(c.id)
                    const doneAtt = completedAttByCrew.get(c.id)
                    const isWorking = !!activeAtt
                    const isDone = !!doneAtt
                    const initials = c.nama.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

                    return (
                        <div
                            key={c.id}
                            className="pos-agenda-card"
                            style={{
                                background: isWorking ? 'rgba(16,185,129,0.05)' : 'var(--mera-surface)',
                                border: `1px solid ${isWorking ? 'rgba(16,185,129,0.36)' : 'var(--mera-border)'}`,
                                borderRadius: 16,
                                padding: 14,
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: 12,
                            }}
                        >
                            {/* Top Row: Avatar + Name + Compact Status Badge */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                    <div
                                        style={{
                                            width: 40,
                                            height: 40,
                                            borderRadius: 12,
                                            background: isWorking
                                                ? 'linear-gradient(135deg, #059669 0%, #10B981 100%)'
                                                : 'var(--mera-surface-raised)',
                                            color: isWorking ? '#FFF' : 'var(--mera-text-primary)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontWeight: 800,
                                            fontSize: 13.5,
                                            flexShrink: 0,
                                            border: isWorking ? 'none' : '1px solid var(--mera-border)',
                                        }}
                                    >
                                        {initials}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <span style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {c.nama}
                                            </span>
                                            {isIntern && (
                                                <span style={{ fontSize: 10, fontWeight: 700, color: '#3B82F6', background: 'rgba(59,130,246,0.12)', padding: '1px 6px', borderRadius: 999, flexShrink: 0 }}>
                                                    Magang
                                                </span>
                                            )}
                                            {scope === 'all' && isCafe && (
                                                <span style={{ fontSize: 10, fontWeight: 700, color: '#D97706', background: 'rgba(217,119,6,0.14)', padding: '1px 6px', borderRadius: 999, flexShrink: 0 }}>
                                                    Hause
                                                </span>
                                            )}
                                        </div>
                                        <div
                                            style={{
                                                fontSize: 11.5,
                                                marginTop: 2,
                                                color: isWorking ? '#10B981' : isDone ? '#3B82F6' : 'var(--mera-text-tertiary)',
                                                fontWeight: isWorking || isDone ? 600 : 400,
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {isWorking && activeAtt
                                                ? `In ${fmtTime(activeAtt.clock_in)} · ${activeAtt.shift_type}`
                                                : isDone && doneAtt
                                                ? `${fmtTime(doneAtt.clock_in)}–${fmtTime(doneAtt.clock_out)} · ${doneAtt.shift_type}`
                                                : (() => {
                                                    const sched = todayScheduleByCrew.get(c.id)
                                                    if (!sched) return 'Belum absen · Jadwal Off'
                                                    const m = getShiftMeta(sched.shiftKey)
                                                    return `Jadwal: ${m?.shortLabel ?? sched.shiftKey} (${m?.hours ?? ''})`
                                                })()}
                                        </div>
                                    </div>
                                </div>

                                <span
                                    style={{
                                        fontSize: 10.5,
                                        fontWeight: 700,
                                        padding: '3px 8px',
                                        borderRadius: 999,
                                        flexShrink: 0,
                                        background: isWorking
                                            ? 'rgba(16,185,129,0.14)'
                                            : isDone
                                            ? 'rgba(59,130,246,0.12)'
                                            : 'var(--mera-surface-raised)',
                                        color: isWorking
                                            ? '#10B981'
                                            : isDone
                                            ? '#3B82F6'
                                            : 'var(--mera-text-tertiary)',
                                    }}
                                >
                                    {isWorking ? 'Bertugas' : isDone ? 'Selesai' : 'Off'}
                                </span>
                            </div>

                            {/* Late Highlight (both working & done — no fee/money shown) */}
                            {(() => {
                                const attForLate = activeAtt ?? doneAtt
                                if (!attForLate || attForLate.late_minutes <= 0) return null
                                return (
                                    <div
                                        style={{
                                            fontSize: 11.5,
                                            color: '#D97706',
                                            fontWeight: 700,
                                            background: 'rgba(245,158,11,0.14)',
                                            border: '1px solid rgba(245,158,11,0.32)',
                                            borderRadius: 9,
                                            padding: '6px 10px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                                        <span>Terlambat {attForLate.late_minutes} menit</span>
                                    </div>
                                )
                            })()}

                            {/* Attendance Photo Thumbnails on Crew Card */}
                            {(() => {
                                const attForPhoto = activeAtt ?? doneAtt
                                if (!attForPhoto) return null
                                const hasIn = Boolean(attForPhoto.photo_in_url)
                                const hasOut = Boolean(attForPhoto.photo_out_url)
                                if (!hasIn && !hasOut) return null
                                return (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                        {hasIn ? (
                                            <button
                                                type="button"
                                                onClick={() => setOwnerLightbox({
                                                    url: attForPhoto.photo_in_url!,
                                                    title: `Foto Masuk — ${c.nama}`,
                                                    subtitle: `${fmtTime(attForPhoto.clock_in)} WIB · ${attForPhoto.shift_type}`,
                                                })}
                                                style={{
                                                    position: 'relative',
                                                    padding: 0,
                                                    border: '1px solid var(--mera-border-strong)',
                                                    borderRadius: 10,
                                                    overflow: 'hidden',
                                                    aspectRatio: '4/3',
                                                    cursor: 'pointer',
                                                    background: '#000',
                                                }}
                                                title="Perbesar foto masuk"
                                            >
                                                <img
                                                    src={attForPhoto.photo_in_url!}
                                                    alt={`Masuk ${c.nama}`}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                />
                                                <span
                                                    style={{
                                                        position: 'absolute',
                                                        left: 5,
                                                        bottom: 5,
                                                        fontSize: 9.5,
                                                        fontWeight: 700,
                                                        padding: '2px 6px',
                                                        borderRadius: 6,
                                                        background: 'rgba(0,0,0,0.72)',
                                                        color: '#FFF',
                                                    }}
                                                >
                                                    In · {fmtTime(attForPhoto.clock_in)}
                                                </span>
                                            </button>
                                        ) : (
                                            <div
                                                style={{
                                                    border: '1px dashed var(--mera-border)',
                                                    borderRadius: 10,
                                                    aspectRatio: '4/3',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: 10,
                                                    color: 'var(--mera-text-tertiary)',
                                                }}
                                            >
                                                No Foto In
                                            </div>
                                        )}

                                        {hasOut ? (
                                            <button
                                                type="button"
                                                onClick={() => setOwnerLightbox({
                                                    url: attForPhoto.photo_out_url!,
                                                    title: `Foto Pulang — ${c.nama}`,
                                                    subtitle: `${fmtTime(attForPhoto.clock_out)} WIB · ${attForPhoto.shift_type}`,
                                                })}
                                                style={{
                                                    position: 'relative',
                                                    padding: 0,
                                                    border: '1px solid var(--mera-border-strong)',
                                                    borderRadius: 10,
                                                    overflow: 'hidden',
                                                    aspectRatio: '4/3',
                                                    cursor: 'pointer',
                                                    background: '#000',
                                                }}
                                                title="Perbesar foto pulang"
                                            >
                                                <img
                                                    src={attForPhoto.photo_out_url!}
                                                    alt={`Pulang ${c.nama}`}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                />
                                                <span
                                                    style={{
                                                        position: 'absolute',
                                                        left: 5,
                                                        bottom: 5,
                                                        fontSize: 9.5,
                                                        fontWeight: 700,
                                                        padding: '2px 6px',
                                                        borderRadius: 6,
                                                        background: 'rgba(0,0,0,0.72)',
                                                        color: '#FFF',
                                                    }}
                                                >
                                                    Out · {fmtTime(attForPhoto.clock_out)}
                                                </span>
                                            </button>
                                        ) : (
                                            <div
                                                style={{
                                                    border: '1px dashed var(--mera-border)',
                                                    borderRadius: 10,
                                                    aspectRatio: '4/3',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: 10,
                                                    color: 'var(--mera-text-tertiary)',
                                                }}
                                            >
                                                {attForPhoto.clock_out ? 'No Foto Out' : 'Belum Pulang'}
                                            </div>
                                        )}
                                    </div>
                                )
                            })()}

                            {/* Action Buttons */}
                            {isWorking && activeAtt ? (
                                <div style={{ display: 'flex', gap: 7 }}>
                                    {onClockIn && (
                                        <button
                                            type="button"
                                            onClick={() => onClockIn(c.id)}
                                            style={{
                                                flex: 1,
                                                padding: '8px 10px',
                                                fontSize: 12,
                                                fontWeight: 700,
                                                background: 'var(--mera-accent)',
                                                color: '#FFF',
                                                border: 'none',
                                                borderRadius: 10,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 5,
                                            }}
                                        >
                                            <LogIn size={13} /> Masuk POS
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setClockOutTarget({ crew: c, att: activeAtt })}
                                        style={{
                                            flex: onClockIn ? 0 : 1,
                                            padding: '8px 11px',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            background: 'var(--mera-surface-raised)',
                                            color: 'var(--mera-text-primary)',
                                            border: '1px solid var(--mera-border-strong)',
                                            borderRadius: 10,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 5,
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        <Camera size={13} /> Clock Out
                                    </button>
                                </div>
                            ) : !isDone ? (
                                <button
                                    type="button"
                                    onClick={() => setClockInTarget(c)}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        background: 'var(--mera-accent)',
                                        color: '#FFF',
                                        border: 'none',
                                        borderRadius: 10,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 6,
                                    }}
                                >
                                    <Camera size={13} /> {onClockIn ? 'Clock In & Masuk' : 'Clock In'}
                                </button>
                            ) : null}
                        </div>
                    )
                })}
            </div>

            {/* ── Galeri Foto Absen & Foto Piket ── */}
            {(() => {
                const absenPhotos = ownerGalleryAtt
                    .filter(a => !(a.shift_type || '').trim().toLowerCase().startsWith('fee '))
                    .flatMap(a => {
                        const c = crewNameById.get(a.crew_id)
                        const crewName = c?.nama || 'Kru'
                        const items: Array<{ key: string; url: string; crewName: string; kind: 'Masuk' | 'Pulang'; time: string; shift: string; lateMin: number }> = []
                        if (a.photo_in_url) {
                            items.push({
                                key: `${a.id}-in`,
                                url: a.photo_in_url,
                                crewName,
                                kind: 'Masuk',
                                time: fmtTime(a.clock_in),
                                shift: a.shift_type,
                                lateMin: a.late_minutes || 0,
                            })
                        }
                        if (a.photo_out_url) {
                            items.push({
                                key: `${a.id}-out`,
                                url: a.photo_out_url,
                                crewName,
                                kind: 'Pulang',
                                time: fmtTime(a.clock_out),
                                shift: a.shift_type,
                                lateMin: 0,
                            })
                        }
                        return items
                    })

                const piketDoneCount = PIKET_CHECKLIST_ITEMS.filter(i => ownerPiketRecord[i.id]?.checked).length
                const piketPhotoTotal = PIKET_CHECKLIST_ITEMS.reduce(
                    (sum, i) => sum + getItemPhotos(ownerPiketRecord[i.id]).length,
                    0
                )

                return (
                    <div
                        style={{
                            background: 'var(--mera-surface)',
                            border: '1px solid var(--mera-border)',
                            borderRadius: 16,
                            padding: 16,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 14,
                        }}
                    >
                        {/* Header & Date Controls */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div
                                    style={{
                                        width: 32,
                                        height: 32,
                                        borderRadius: 9,
                                        background: 'var(--mera-accent-light)',
                                        color: 'var(--mera-accent-bright)',
                                        display: 'grid',
                                        placeItems: 'center',
                                    }}
                                >
                                    <ImageIcon size={16} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
                                        Dokumentasi Absen &amp; Piket
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                        {absenPhotos.length} foto absen · {piketPhotoTotal} foto piket ({piketDoneCount}/{PIKET_CHECKLIST_ITEMS.length} area)
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    onClick={() => setOwnerGalleryDate(d => addDaysISO(d, -1))}
                                    title="Hari sebelumnya"
                                    style={{
                                        width: 30,
                                        height: 30,
                                        borderRadius: 8,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-primary)',
                                        display: 'grid',
                                        placeItems: 'center',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <ChevronLeft size={14} />
                                </button>
                                <input
                                    type="date"
                                    value={ownerGalleryDate}
                                    onChange={(e) => { if (e.target.value) setOwnerGalleryDate(e.target.value) }}
                                    style={{
                                        height: 30,
                                        padding: '0 8px',
                                        borderRadius: 8,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-primary)',
                                        fontSize: 12,
                                        fontWeight: 600,
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setOwnerGalleryDate(d => addDaysISO(d, 1))}
                                    title="Hari berikutnya"
                                    style={{
                                        width: 30,
                                        height: 30,
                                        borderRadius: 8,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-primary)',
                                        display: 'grid',
                                        placeItems: 'center',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <ChevronRight size={14} />
                                </button>
                                {ownerGalleryDate !== todayISO() && (
                                    <button
                                        type="button"
                                        onClick={() => setOwnerGalleryDate(todayISO())}
                                        style={{
                                            height: 30,
                                            padding: '0 9px',
                                            borderRadius: 8,
                                            border: '1px solid var(--mera-border)',
                                            background: 'var(--mera-surface-raised)',
                                            color: 'var(--mera-text-primary)',
                                            fontSize: 11,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Hari Ini
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => void loadOwnerPhotosForDate(ownerGalleryDate)}
                                    title="Refresh foto"
                                    style={{
                                        width: 30,
                                        height: 30,
                                        borderRadius: 8,
                                        border: '1px solid var(--mera-border)',
                                        background: 'var(--mera-surface-raised)',
                                        color: 'var(--mera-text-secondary)',
                                        display: 'grid',
                                        placeItems: 'center',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <RefreshCw size={13} />
                                </button>
                            </div>
                        </div>

                        {/* Sub-tab Switcher: Foto Absen vs Foto Piket */}
                        <div style={{ display: 'inline-flex', padding: 3, borderRadius: 10, background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', alignSelf: 'flex-start', gap: 4 }}>
                            <button
                                type="button"
                                onClick={() => setOwnerGalleryTab('absen')}
                                style={{
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '6px 12px',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    background: ownerGalleryTab === 'absen' ? 'var(--mera-accent)' : 'transparent',
                                    color: ownerGalleryTab === 'absen' ? '#FFF' : 'var(--mera-text-secondary)',
                                }}
                            >
                                <Camera size={13} />
                                Foto Absen ({absenPhotos.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setOwnerGalleryTab('piket')}
                                style={{
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '6px 12px',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    background: ownerGalleryTab === 'piket' ? 'var(--mera-accent)' : 'transparent',
                                    color: ownerGalleryTab === 'piket' ? '#FFF' : 'var(--mera-text-secondary)',
                                }}
                            >
                                <ClipboardCheck size={13} />
                                Foto Piket ({piketPhotoTotal})
                            </button>
                        </div>

                        {/* Tab 1: Foto Absen */}
                        {ownerGalleryTab === 'absen' && (
                            ownerGalleryLoading ? (
                                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 12.5 }}>
                                    Memuat foto absensi…
                                </div>
                            ) : absenPhotos.length === 0 ? (
                                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 12.5, background: 'var(--mera-surface-raised)', borderRadius: 12, border: '1px dashed var(--mera-border)' }}>
                                    Belum ada foto absensi pada tanggal {ownerGalleryDate}.
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
                                    {absenPhotos.map(item => (
                                        <button
                                            key={item.key}
                                            type="button"
                                            onClick={() => setOwnerLightbox({
                                                url: item.url,
                                                title: `Foto ${item.kind} — ${item.crewName}`,
                                                subtitle: `${ownerGalleryDate} · ${item.time} WIB · ${item.shift}`,
                                            })}
                                            style={{
                                                padding: 0,
                                                textAlign: 'left',
                                                background: 'var(--mera-surface-raised)',
                                                border: '1px solid var(--mera-border)',
                                                borderRadius: 12,
                                                overflow: 'hidden',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <div style={{ position: 'relative', aspectRatio: '4/3', background: '#000' }}>
                                                <img
                                                    src={item.url}
                                                    alt={`${item.crewName} ${item.kind}`}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                    loading="lazy"
                                                />
                                                <span
                                                    style={{
                                                        position: 'absolute',
                                                        top: 6,
                                                        left: 6,
                                                        fontSize: 10,
                                                        fontWeight: 700,
                                                        padding: '2px 7px',
                                                        borderRadius: 999,
                                                        background: item.kind === 'Masuk' ? 'rgba(16,185,129,0.9)' : 'rgba(59,130,246,0.9)',
                                                        color: '#FFF',
                                                    }}
                                                >
                                                    {item.kind} · {item.time}
                                                </span>
                                                <span
                                                    style={{
                                                        position: 'absolute',
                                                        right: 6,
                                                        bottom: 6,
                                                        width: 24,
                                                        height: 24,
                                                        borderRadius: '50%',
                                                        background: 'rgba(0,0,0,0.6)',
                                                        color: '#FFF',
                                                        display: 'grid',
                                                        placeItems: 'center',
                                                    }}
                                                >
                                                    <ZoomIn size={12} />
                                                </span>
                                            </div>
                                            <div style={{ padding: '8px 10px' }}>
                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {item.crewName}
                                                </div>
                                                <div style={{ fontSize: 10.5, color: 'var(--mera-text-secondary)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {item.shift}
                                                    {item.lateMin > 0 ? ` · Telat ${item.lateMin}m` : ''}
                                                </div>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )
                        )}

                        {/* Tab 2: Foto Piket (Khusus Owner Dashboard) */}
                        {ownerGalleryTab === 'piket' && (
                            ownerPiketLoading ? (
                                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 12.5 }}>
                                    Memuat foto piket…
                                </div>
                            ) : piketPhotoTotal === 0 ? (
                                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 12.5, background: 'var(--mera-surface-raised)', borderRadius: 12, border: '1px dashed var(--mera-border)' }}>
                                    Belum ada foto piket yang diunggah pada tanggal {ownerGalleryDate}.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {PIKET_CHECKLIST_ITEMS.map((item, idx) => {
                                        const st = ownerPiketRecord[item.id]
                                        const photos = getItemPhotos(st)
                                        const isDone = Boolean(st?.checked)
                                        return (
                                            <div
                                                key={item.id}
                                                style={{
                                                    padding: '10px 12px',
                                                    borderRadius: 12,
                                                    background: isDone ? 'rgba(16,185,129,0.05)' : 'var(--mera-surface-raised)',
                                                    border: `1px solid ${isDone ? 'rgba(16,185,129,0.3)' : 'var(--mera-border)'}`,
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: 8,
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                                                        {isDone ? <CheckCircle2 size={15} color="#10B981" /> : <Circle size={15} color="var(--mera-text-tertiary)" />}
                                                        <span>{idx + 1}. {item.label}</span>
                                                    </div>
                                                    <span style={{ fontSize: 11, fontWeight: 600, color: photos.length > 0 ? '#10B981' : 'var(--mera-text-tertiary)' }}>
                                                        {photos.length > 0 ? `${photos.length} foto` : 'Belum ada foto'}
                                                    </span>
                                                </div>

                                                {photos.length > 0 && (
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                                        {photos.map((url, pIdx) => (
                                                            <button
                                                                key={`${item.id}-${pIdx}`}
                                                                type="button"
                                                                onClick={() => setOwnerLightbox({
                                                                    url,
                                                                    title: `Foto Piket — ${item.label}`,
                                                                    subtitle: `${ownerGalleryDate} · Foto ${pIdx + 1}/${photos.length}`,
                                                                })}
                                                                style={{
                                                                    position: 'relative',
                                                                    width: 84,
                                                                    height: 84,
                                                                    padding: 0,
                                                                    borderRadius: 10,
                                                                    overflow: 'hidden',
                                                                    border: '1px solid var(--mera-border-strong)',
                                                                    background: '#000',
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                <img
                                                                    src={url}
                                                                    alt={`${item.label} ${pIdx + 1}`}
                                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                                    loading="lazy"
                                                                />
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            )
                        )}
                    </div>
                )
            })()}

            {/* ── Jadwal Mingguan & Piket (Langsung di Bawah Crew Card) ── */}
            <div style={{ paddingBottom: 18 }}>
                <WeeklySchedulePanel
                    crews={crew}
                    externalHistory={historyAttendance}
                />
            </div>

            {/* ── Clock-In Modal ─────────────────────────── */}
            {clockInTarget && (
                <ClockInModal
                    crew={clockInTarget}
                    attendance={attendance}
                    suggestedShift={todayScheduleByCrew.get(clockInTarget.id)?.shiftKey ?? null}
                    bypassGps={isOwnerView}
                    onClose={() => setClockInTarget(null)}
                    onDone={() => {
                        const targetId = clockInTarget.id
                        setClockInTarget(null)
                        load(true)
                        void loadOwnerPhotosForDate(ownerGalleryDate)
                        // Studio crew enters POS Dashboard; Cafe crew enters Méra Member Card management
                        if (onClockIn) onClockIn(targetId)
                    }}
                />
            )}

            {/* ── Clock-Out Modal ─────────────────────────── */}
            {clockOutTarget && (
                <ClockOutModal
                    crew={clockOutTarget.crew}
                    att={clockOutTarget.att}
                    attendance={attendance}
                    crew_list={crew}
                    bypassGps={isOwnerView}
                    onClose={() => setClockOutTarget(null)}
                    onDone={(shouldLogout) => {
                        setClockOutTarget(null)
                        load(true)
                        void loadOwnerPhotosForDate(ownerGalleryDate)
                        if (shouldLogout && onLogout) onLogout()
                    }}
                />
            )}

            {/* ── Photo Lightbox ────────────────────── */}
            {ownerLightbox && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 2500,
                        background: 'rgba(0,0,0,0.88)',
                        backdropFilter: 'blur(8px)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                    }}
                    onClick={() => setOwnerLightbox(null)}
                >
                    <div
                        style={{
                            maxWidth: 560,
                            width: '100%',
                            background: '#18181A',
                            borderRadius: 14,
                            overflow: 'hidden',
                            border: '1px solid rgba(255,255,255,0.16)',
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                            <div>
                                <div style={{ fontSize: 14.5, fontWeight: 700, color: '#FFF' }}>{ownerLightbox.title}</div>
                                {ownerLightbox.subtitle && (
                                    <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)', marginTop: 2 }}>{ownerLightbox.subtitle}</div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setOwnerLightbox(null)}
                                style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: '50%',
                                    border: 'none',
                                    background: 'rgba(255,255,255,0.1)',
                                    color: '#FFF',
                                    display: 'grid',
                                    placeItems: 'center',
                                    cursor: 'pointer',
                                }}
                            >
                                <X size={15} />
                            </button>
                        </div>
                        <div style={{ background: '#000', display: 'flex', justifyContent: 'center' }}>
                            <img
                                src={ownerLightbox.url}
                                alt={ownerLightbox.title}
                                style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain', display: 'block' }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}



// ─────────────────────────────────────────────────────────────
// Clock-In Modal
// ─────────────────────────────────────────────────────────────
function ClockInModal({ crew, attendance, suggestedShift = null, bypassGps = false, onClose, onDone }: {
    crew: Crew
    attendance: Attendance[]
    suggestedShift?: ShiftKey | null
    bypassGps?: boolean
    onClose: () => void
    onDone: () => void
}) {
    const isIntern = (crew as any).status_gaji === 'INTERN'
    const isCafe = isCafeCrew(crew)
    const nowDay = new Date().getDay()
    const shiftPool = isCafe ? CAFE_SHIFTS : STUDIO_SHIFTS
    const availableShifts = shiftPool.filter(s => s.days.includes(nowDay))
    const initialShift =
        suggestedShift && availableShifts.some(s => s.key === suggestedShift)
            ? suggestedShift
            : null

    const [selectedShift, setSelectedShift] = useState<ShiftKey | null>(initialShift)
    const [photoData, setPhotoData] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const cam = useCamera()
    const gps = useAttendanceGps(bypassGps)

    const shift = ALL_SHIFTS.find(s => s.key === selectedShift)

    const lateMin = shift ? calcLateMinutes(new Date().toISOString(), shift) : 0
    const penalty = shift ? calcPenalty(lateMin, isIntern) : 0

    useEffect(() => { cam.start() }, [])
    // cleanup cam on unmount
    useEffect(() => () => cam.stop(), [])

    const handleCapture = () => {
        const data = cam.capture({
            crewName: crew.nama,
            type: 'CLOCK IN',
            shift: shift?.label || selectedShift || undefined,
            gpsLabel: gps.distanceMeters !== null ? formatDistanceLabel(gps.distanceMeters) : undefined,
        })
        if (data) setPhotoData(data)
    }

    const handleConfirm = async () => {
        if (!selectedShift || !shift) return
        if (!gps.canAttend) {
            setSaveError(gps.errorMsg || `Harus berada dalam radius ${formatDistanceLabel(gps.maxRadiusMeters)} dari lokasi untuk bisa absen.`)
            return
        }
        setSaving(true)
        setSaveError(null)

        const clockInISO = new Date().toISOString()
        const lateMinutes = calcLateMinutes(clockInISO, shift)
        const penaltyAmt = calcPenalty(lateMinutes, isIntern)

        // Upload photo
        let photoUrl: string | null = null
        if (photoData) {
            const fname = `${todayISO()}_${crew.nama.replace(/\s+/g, '_')}_IN_${Date.now()}.jpg`
            const uploadRes = await uploadPhoto(photoData, fname, {
                crewName: crew.nama,
                type: 'IN',
                shift: shift.key,
                time: clockInISO,
                isIntern
            })
            photoUrl = uploadRes.url
            if (uploadRes.error) {
                console.error('[Attendance Clock-In] Foto gagal diunggah:', uploadRes.error)
                const proceed = window.confirm(
                    `⚠️ PERINGATAN UPLOAD FOTO:\nFoto absensi gagal disimpan ke Storage:\n"${uploadRes.error}"\n\nTetap simpan absensi Clock-In tanpa foto?`
                )
                if (!proceed) {
                    setSaving(false)
                    setSaveError(`Upload foto gagal: ${uploadRes.error}. Pastikan policy storage aktif atau hubungi admin.`)
                    return
                }
            }
        }

        const { error } = await (supabase.from('attendance') as any).insert({
            crew_id: crew.id,
            clock_in: clockInISO,
            shift_type: shift.key,
            base_rate: isIntern ? 0 : (getShiftBaseRate(shift.key) || shift.rate),
            late_minutes: lateMinutes,
            penalty_amount: penaltyAmt,
            bonus_amount: 0,
            photo_in_url: photoUrl,
            status: 'ACTIVE',
        })
        setSaving(false)
        if (error) { setSaveError(error.message) } else { onDone() }
    }

    return (
        <Modal onClose={onClose}>
            <ModalHeader title={`Clock In — ${crew.nama}`} subtitle={new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} onClose={onClose} />

            {/* Webcam */}
            <div style={{ marginBottom: 16 }}>
                <div style={{ position: 'relative', borderRadius: 'var(--mera-radius-md)', overflow: 'hidden', background: '#000', aspectRatio: '4/3' }}>
                    <video ref={cam.videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover', display: photoData ? 'none' : 'block' }} muted playsInline />
                    {photoData && <img src={photoData} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} alt="Preview" />}
                    {cam.error && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.8)', padding: 16 }}><p style={{ fontSize: 12, color: 'var(--mera-error)', textAlign: 'center' }}>{cam.error}</p></div>}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {!photoData ? (
                        <button onClick={handleCapture} disabled={!cam.ready} style={{ flex: 1, padding: '9px', fontSize: 12, fontWeight: 700, background: cam.ready ? 'var(--mera-surface-raised)' : 'transparent', color: cam.ready ? 'var(--mera-text-primary)' : 'var(--mera-text-tertiary)', border: '1px solid var(--mera-border)', borderRadius: 'var(--mera-radius-md)', cursor: cam.ready ? 'pointer' : 'not-allowed' }}>
                            📸 Ambil Foto
                        </button>
                    ) : (
                        <button onClick={() => setPhotoData(null)} style={{ flex: 1, padding: '9px', fontSize: 12, fontWeight: 600, background: 'transparent', color: 'var(--mera-text-secondary)', border: '1px solid var(--mera-border)', borderRadius: 'var(--mera-radius-md)', cursor: 'pointer' }}>
                            🔄 Retake
                        </button>
                    )}
                </div>
            </div>

            {/* Shift selector */}
            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--mera-text-tertiary)', marginBottom: 8 }}>Pilih Shift</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                {availableShifts.length === 0 && (
                    <p style={{ fontSize: 12, color: 'var(--mera-error)', padding: 8 }}>Tidak ada shift tersedia untuk hari ini.</p>
                )}
                {availableShifts.map(s => (
                    <button key={s.key} onClick={() => setSelectedShift(s.key)} style={{
                        padding: '10px 12px', borderRadius: 'var(--mera-radius-md)', textAlign: 'left', cursor: 'pointer',
                        border: `1.5px solid ${selectedShift === s.key ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                        background: selectedShift === s.key ? 'var(--mera-accent-light)' : 'var(--mera-surface-raised)',
                        transition: 'all 0.15s',
                    }}>
                        <p style={{ fontWeight: 700, fontSize: 12, color: 'var(--mera-text-primary)', marginBottom: 1 }}>{s.label}</p>
                        <p style={{ fontSize: 11, color: 'var(--mera-text-tertiary)' }}>
                            {s.desc}
                        </p>
                    </button>
                ))}
            </div>

            {/* Lateness highlight (no fee/money displayed) */}
            {shift && (
                <div style={{
                    padding: '9px 12px',
                    borderRadius: 'var(--mera-radius-md)',
                    marginBottom: 14,
                    background: lateMin > 0 ? 'var(--mera-warning-bg)' : 'var(--mera-success-bg)',
                    border: lateMin > 0 ? '1px solid rgba(245, 158, 11, 0.34)' : '1px solid rgba(16, 185, 129, 0.28)',
                }}>
                    {lateMin > 0 ? (
                        <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--mera-warning)' }}>
                            <AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 5 }} />
                            Terlambat {lateMin} menit
                        </p>
                    ) : (
                        <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-success)' }}>
                            <CheckCircle2 size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 5 }} />
                            Tepat waktu
                        </p>
                    )}
                </div>
            )}

            <GpsStatusBanner gps={gps} />

            {saveError && <p style={{ fontSize: 12, color: 'var(--mera-error)', marginBottom: 10 }}><AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> {saveError}</p>}

            <button
                onClick={handleConfirm}
                disabled={!selectedShift || !photoData || saving || !gps.canAttend}
                style={{
                    width: '100%', padding: '13px', fontSize: 14, fontWeight: 700,
                    background: selectedShift && photoData && !saving && gps.canAttend ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                    color: selectedShift && photoData && !saving && gps.canAttend ? '#fff' : 'var(--mera-text-tertiary)',
                    border: 'none', borderRadius: 'var(--mera-radius-md)', cursor: selectedShift && photoData && !saving && gps.canAttend ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                }}
            >
                {saving
                    ? 'Menyimpan...'
                    : gps.status === 'checking'
                    ? (<><Loader2 size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Memeriksa lokasi GPS…</>)
                    : !gps.canAttend
                    ? (<><MapPin size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> {gps.status === 'too_far' ? `Di luar radius ${formatDistanceLabel(gps.maxRadiusMeters)}` : 'Aktifkan GPS dulu'}</>)
                    : !photoData
                    ? (<><Camera size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Ambil foto dulu</>)
                    : !selectedShift
                    ? 'Pilih shift dulu'
                    : (<><CheckCircle2 size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Konfirmasi Clock In</>)}
            </button>
        </Modal>
    )
}

// ─────────────────────────────────────────────────────────────
// Clock-Out Modal
// ─────────────────────────────────────────────────────────────
function ClockOutModal({ crew, att, attendance, crew_list, bypassGps = false, onClose, onDone }: {
    crew: Crew
    att: Attendance
    attendance: Attendance[]
    crew_list: Crew[]
    bypassGps?: boolean
    onClose: () => void
    onDone: (shouldLogout: boolean) => void
}) {
    const [photoData, setPhotoData] = useState<string | null>(null)
    const [omset, setOmset] = useState<{ cash: number; qris: number; total: number } | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const cam = useCamera()
    const gps = useAttendanceGps(bypassGps)

    const isIntern = (crew as any).status_gaji === 'INTERN'
    const isCafe = isCafeCrew(crew)

    // Fetch today's omset (Studio from transactions, Méra Hause from cafe_orders)
    useEffect(() => {
        const fetchOmset = async () => {
            const day = todayISO()
            const isoStart = wibDayToISOStart(day)
            const isoEnd = wibDayToISOEnd(day)
            const table = isCafe ? 'cafe_orders' : 'transactions'
            const { data } = await (supabase.from(table) as any)
                .select('total_amount,payment_method')
                .eq('status', 'PAID')
                .gte('created_at', isoStart)
                .lte('created_at', isoEnd)
            const rows = (data ?? []) as { total_amount: number; payment_method: string | null }[]
            const cash = rows.filter(r => r.payment_method === 'CASH').reduce((s, r) => s + Number(r.total_amount || 0), 0)
            const qris = rows.filter(r => ['QRIS', 'ONLINE_QRIS', 'TRANSFER'].includes(r.payment_method ?? '')).reduce((s, r) => s + Number(r.total_amount || 0), 0)
            setOmset({ cash, qris, total: cash + qris })
        }
        fetchOmset()
    }, [isCafe])

    useEffect(() => { cam.start() }, [])
    useEffect(() => () => cam.stop(), [])

    // Cafe attendance today
    const cafeAttToday = attendance.filter(a => {
        const c = crew_list.find(cr => cr.id === a.crew_id)
        return isCafeCrew(c)
    })
    const uniqueCafeCrewsToday = new Set(cafeAttToday.map(a => a.crew_id)).size
    // Rule: jika 1 hari yang absen hanya 1 orang, crew yang bertugas mendapat 75.000/hari
    const isSoloCafe = isCafe && uniqueCafeCrewsToday <= 1

    // Studio PRO attendance today (matches Spreadsheet Calc_Data!P2:S2)
    const studioProAttToday = attendance.filter(a => {
        const c = crew_list.find(cr => cr.id === a.crew_id)
        return (c as any)?.status_gaji !== 'INTERN' && !isCafeCrew(c)
    })
    const studioProCountToday = new Set(studioProAttToday.map(a => a.crew_id)).size
    const isWeekendShift = isWeekendDay(new Date(att.clock_in))
    // Spreadsheet rule: Weekend (Fri-Sun) 1 crew -> Rp 100.000, 2 crew -> Rp 35.000; Weekday (Mon-Thu) -> Rp 75.000
    const rules = loadCrewRules()
    const isSoloWeekendStudio = !isCafe && !isIntern && isWeekendShift && studioProCountToday === 1
    const effectiveBaseRate = isSoloCafe && att.base_rate < rules.hauseFullTime
        ? rules.hauseFullTime
        : isSoloWeekendStudio && att.base_rate < rules.studioWeekendFull
        ? rules.studioWeekendFull
        : att.base_rate

    const bonus = omset && !isIntern
        ? isCafe
            ? calcHauseFlatBonus(omset.total, todayISO(), rules)
            : calcDailyBonus(omset.total, studioProCountToday)
        : 0
    const target = isCafe
        ? (new Date(`${todayISO()}T12:00:00Z`).getUTCDay() === 0 || new Date(`${todayISO()}T12:00:00Z`).getUTCDay() === 6
            ? rules.hauseBonusWeekendTarget
            : rules.hauseBonusWeekdayTarget)
        : rules.bonusTargetOmset

    const handleCapture = () => {
        const data = cam.capture({
            crewName: crew.nama,
            type: 'CLOCK OUT',
            shift: att.shift_type,
            gpsLabel: gps.distanceMeters !== null ? formatDistanceLabel(gps.distanceMeters) : undefined,
        })
        if (data) setPhotoData(data)
    }

    const handleConfirm = async () => {
        if (!gps.canAttend) {
            setSaveError(gps.errorMsg || `Harus berada dalam radius ${formatDistanceLabel(gps.maxRadiusMeters)} dari lokasi untuk bisa absen pulang.`)
            return
        }
        setSaving(true)
        setSaveError(null)

        let photoUrl: string | null = null
        if (photoData) {
            const fname = `${todayISO()}_${crew.nama.replace(/\s+/g, '_')}_OUT_${Date.now()}.jpg`
            const clockOutISO = new Date().toISOString()
            const uploadRes = await uploadPhoto(photoData, fname, {
                crewName: crew.nama,
                type: 'OUT',
                shift: att.shift_type,
                time: clockOutISO,
                isIntern
            })
            photoUrl = uploadRes.url
            if (uploadRes.error) {
                console.error('[Attendance Clock-Out] Foto gagal diunggah:', uploadRes.error)
                const proceed = window.confirm(
                    `⚠️ PERINGATAN UPLOAD FOTO:\nFoto absensi clock-out gagal disimpan ke Storage:\n"${uploadRes.error}"\n\nTetap simpan Clock-Out tanpa foto?`
                )
                if (!proceed) {
                    setSaving(false)
                    setSaveError(`Upload foto gagal: ${uploadRes.error}. Pastikan policy storage aktif atau hubungi admin.`)
                    return
                }
            }
        }

        const updatePayload: any = {
            clock_out: new Date().toISOString(),
            status: 'COMPLETED',
            bonus_amount: isIntern ? 0 : bonus,
            photo_out_url: photoUrl,
        }
        if (isSoloCafe && att.base_rate < rules.hauseFullTime) {
            updatePayload.base_rate = rules.hauseFullTime
        } else if (isSoloWeekendStudio && att.base_rate < rules.studioWeekendFull) {
            updatePayload.base_rate = rules.studioWeekendFull
        }

        const { error } = await (supabase.from('attendance') as any)
            .update(updatePayload)
            .eq('id', att.id)

        // Sync fair daily bonus to all other PRO crew who worked today (Studio or Méra Hause)
        const sameTeamProToday = isCafe
            ? cafeAttToday.filter(a => {
                const c = crew_list.find(cr => cr.id === a.crew_id)
                return (c as any)?.status_gaji !== 'INTERN'
            })
            : studioProAttToday

        if (!error && !isIntern && sameTeamProToday.length > 1) {
            const otherIds = sameTeamProToday
                .filter(a => a.id !== att.id)
                .map(a => a.id)
            if (otherIds.length > 0) {
                await (supabase.from('attendance') as any)
                    .update({ bonus_amount: bonus })
                    .in('id', otherIds)
            }
        }

        setSaving(false)
        if (error) { setSaveError(error.message) } else { onDone(!isIntern) }
    }

    return (
        <Modal onClose={onClose}>
            <ModalHeader title={`Clock Out — ${crew.nama}`} subtitle={`Masuk: ${fmtTime(att.clock_in)} · Shift: ${att.shift_type}`} onClose={onClose} />

            {/* ── Lateness Highlight (no fee/money displayed) ── */}
            <div style={{
                background: att.late_minutes > 0 ? 'var(--mera-warning-bg)' : 'var(--mera-success-bg)',
                border: att.late_minutes > 0 ? '1px solid rgba(245, 158, 11, 0.34)' : '1px solid rgba(16, 185, 129, 0.28)',
                borderRadius: 'var(--mera-radius-md)',
                padding: '10px 14px',
                marginBottom: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
            }}>
                <span style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: att.late_minutes > 0 ? 'var(--mera-warning)' : 'var(--mera-success)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                }}>
                    {att.late_minutes > 0 ? (
                        <>
                            <AlertTriangle size={14} />
                            Terlambat {att.late_minutes} menit
                        </>
                    ) : (
                        <>
                            <CheckCircle2 size={14} />
                            Hadir tepat waktu
                        </>
                    )}
                </span>
                <span style={{ fontSize: 11, color: 'var(--mera-text-secondary)', fontWeight: 600 }}>
                    {att.shift_type}
                </span>
            </div>

            {/* ── Webcam ─────────────────── */}
            <div style={{ marginBottom: 14 }}>
                <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--mera-text-tertiary)', marginBottom: 8 }}>
                    Foto Pulang
                </p>
                <div style={{ position: 'relative', borderRadius: 'var(--mera-radius-md)', overflow: 'hidden', background: '#000', aspectRatio: '4/3' }}>
                    <video ref={cam.videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover', display: photoData ? 'none' : 'block' }} muted playsInline />
                    {photoData && <img src={photoData} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} alt="Preview" />}
                    {cam.error && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.8)', padding: 16 }}><p style={{ fontSize: 12, color: 'var(--mera-error)', textAlign: 'center' }}>{cam.error}</p></div>}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {!photoData ? (
                        <button onClick={handleCapture} disabled={!cam.ready} style={{ flex: 1, padding: '8px', fontSize: 12, fontWeight: 700, background: cam.ready ? 'var(--mera-surface-raised)' : 'transparent', color: cam.ready ? 'var(--mera-text-primary)' : 'var(--mera-text-tertiary)', border: '1px solid var(--mera-border)', borderRadius: 'var(--mera-radius-md)', cursor: cam.ready ? 'pointer' : 'not-allowed' }}>
                            <><Camera size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Ambil Foto Pulang</>
                        </button>
                    ) : (
                        <button onClick={() => setPhotoData(null)} style={{ flex: 1, padding: '8px', fontSize: 12, background: 'transparent', color: 'var(--mera-text-secondary)', border: '1px solid var(--mera-border)', borderRadius: 'var(--mera-radius-md)', cursor: 'pointer' }}>
                            <><RefreshCw size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Retake</>
                        </button>
                    )}
                </div>
            </div>

            <GpsStatusBanner gps={gps} />

            {saveError && <p style={{ fontSize: 12, color: 'var(--mera-error)', marginBottom: 10 }}><AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> {saveError}</p>}

            <button
                onClick={handleConfirm}
                disabled={!photoData || saving || !gps.canAttend}
                style={{
                    width: '100%', padding: '13px', fontSize: 14, fontWeight: 700,
                    background: photoData && !saving && gps.canAttend ? 'var(--mera-success)' : 'var(--mera-surface-raised)',
                    color: photoData && !saving && gps.canAttend ? '#000' : 'var(--mera-text-tertiary)',
                    border: 'none', borderRadius: 'var(--mera-radius-md)', cursor: photoData && !saving && gps.canAttend ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                }}
            >
                {saving
                    ? 'Menyimpan...'
                    : gps.status === 'checking'
                    ? (<><Loader2 size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Memeriksa lokasi GPS…</>)
                    : !gps.canAttend
                    ? (<><MapPin size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> {gps.status === 'too_far' ? `Di luar radius ${formatDistanceLabel(gps.maxRadiusMeters)}` : 'Aktifkan GPS dulu'}</>)
                    : !photoData
                    ? (<><Camera size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Ambil foto dulu</>)
                    : (<><CheckCircle2 size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Konfirmasi Pulang & Simpan</>)}
            </button>
        </Modal>
    )
}

// ─────────────────────────────────────────────────────────────
// Shared Modal wrapper
// ─────────────────────────────────────────────────────────────
function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
    return (
        <div
            style={{ position: 'fixed', inset: 0, zIndex: 999, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => { if (e.target === e.currentTarget) onClose() }}
        >
            <div style={{ background: 'var(--mera-surface)', borderRadius: 'var(--mera-radius-xl)', border: '1px solid var(--mera-border)', padding: 22, width: '100%', maxWidth: 420, maxHeight: '92vh', overflowY: 'auto', boxShadow: 'var(--mera-shadow-xl)' }}>
                {children}
            </div>
        </div>
    )
}

function ModalHeader({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 2 }}>{title}</h3>
                <p style={{ fontSize: 11, color: 'var(--mera-text-tertiary)' }}>{subtitle}</p>
            </div>
            <button onClick={onClose} style={{ width: 28, height: 28, borderRadius: '50%', border: 'none', background: 'var(--mera-surface-raised)', color: 'var(--mera-text-primary)', cursor: 'pointer', fontSize: 16, flexShrink: 0, marginLeft: 8 }}>×</button>
        </div>
    )
}
