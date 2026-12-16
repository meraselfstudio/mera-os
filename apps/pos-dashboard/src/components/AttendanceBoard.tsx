import React, { useState, useEffect, useRef, useCallback } from 'react'
import { createPOSClient } from '@mera/supabase'
const supabase = createPOSClient()
import { Clock, RefreshCw, CheckCircle2, Circle, AlertTriangle, Camera, XCircle, ArrowLeft, Download, LogIn } from 'lucide-react'
import type { Crew, Attendance } from '@mera/supabase'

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

// Méra Hause Cafe Shifts (Operasional 12.00–23.00, Base Rp 50.000, Full Time / Solo Rp 75.000)
const CAFE_SHIFTS = [
    {
        key: 'Cafe Shift 1',
        label: 'Shift 1 (Méra Hause)',
        desc: 'Shift 1 · 11.00–20.00',
        rate: 50_000,
        startH: 11, startM: 0,
        days: [0, 1, 2, 3, 4, 5, 6] as number[],
    },
    {
        key: 'Cafe Shift 2',
        label: 'Shift 2 (Méra Hause)',
        desc: 'Shift 2 · 15.00–23.00',
        rate: 50_000,
        startH: 15, startM: 0,
        days: [0, 1, 2, 3, 4, 5, 6] as number[],
    },
    {
        key: 'Méra Hause Full Time',
        label: 'Full Time (Méra Hause)',
        desc: 'Full Time · 11.00–23.00',
        rate: 75_000,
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

// ── Bonus Parameters ──────────────────────────────────────────
const TARGET_WEEKDAY = 1_000_000
const TARGET_WEEKEND = 1_500_000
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
    if (isIntern || lateMin <= GRACE_MINUTES) return 0
    const overGrace = lateMin - GRACE_MINUTES
    return Math.ceil(overGrace / 10) * PENALTY_PER_10MIN
}

function calcDailyBonus(omset: number, crewCount: number): number {
    if (crewCount === 0) return 0
    const target = isWeekendDay(new Date()) ? TARGET_WEEKEND : TARGET_WEEKDAY
    if (omset < target) return 0
    const over = omset - target
    const total = 20_000 + Math.floor(over / 50_000) * 5_000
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

    const capture = useCallback((meta?: { crewName?: string; type?: string; shift?: string }): string | null => {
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
            ctx.fillText(`👤 ${meta?.crewName || 'Kru'} [${actionLabel}]${shiftLabel} • Méra OS`, leftMargin, h - bottomMargin)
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

// ── Export Intern PDF ─────────────────────────────────────────

function exportInternPdf(attendance: Attendance[], crewList: Crew[]) {
    const jsPDF = (window as any).jspdf.jsPDF
    const doc = new jsPDF()
    const interns = crewList.filter((c: any) => c.status_gaji === 'INTERN')
    const internIds = new Set(interns.map(c => c.id))

    // Filter attendance for interns only
    const internAtt = attendance.filter(a => internIds.has(a.crew_id))

    // Prepare table data
    const tableData = internAtt.map(a => {
        const crewName = crewList.find(c => c.id === a.crew_id)?.nama || 'Unknown'
        const inTime = new Date(a.clock_in).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        const outTime = a.clock_out ? new Date(a.clock_out).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'
        const date = new Date(a.clock_in).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
        return [
            date,
            crewName,
            a.shift_type,
            inTime,
            outTime,
            a.status === 'COMPLETED' ? 'Selesai' : 'Hadir'
        ]
    })

    doc.setFontSize(16)
    doc.text('Rekap Absen Magang', 14, 20)
    doc.setFontSize(10)
    doc.text(`Tanggal Cetak: ${new Date().toLocaleString('id-ID')}`, 14, 26)

        ; (doc as any).autoTable({
            startY: 32,
            head: [['Tanggal', 'Nama', 'Shift', 'Clock In', 'Clock Out', 'Status']],
            body: tableData,
            theme: 'striped',
            headStyles: { fillColor: [41, 128, 185] }
        })

    doc.save(`Rekap_Absen_Magang_${new Date().getTime()}.pdf`)
}

// ── Main Component ────────────────────────────────────────────
export default function AttendanceBoard({ onLogout, onClockIn }: { onLogout?: () => void; onClockIn?: (crewId: string) => void } = {}) {
    const [crew, setCrew] = useState<Crew[]>([])
    const [attendance, setAttendance] = useState<Attendance[]>([])
    const [loading, setLoading] = useState(true)
    const [teamFilter, setTeamFilter] = useState<'all' | 'studio' | 'cafe' | 'intern'>('all')

    // Modal states
    const [clockInTarget, setClockInTarget] = useState<Crew | null>(null)
    const [clockOutTarget, setClockOutTarget] = useState<{ crew: Crew; att: Attendance } | null>(null)


    // Live clock
    const [now, setNow] = useState(new Date())
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 20_000)
        return () => clearInterval(t)
    }, [])

    const load = useCallback(async () => {
        setLoading(true)
        const day = todayISO()
        const isoStart = wibDayToISOStart(day)
        const isoEnd = wibDayToISOEnd(day)
        const [{ data: crewData }, { data: attData }] = await Promise.all([
            (supabase.from('crew') as any).select('*').eq('is_active', true).order('nama'),
            (supabase.from('attendance') as any)
                .select('*')
                .gte('clock_in', isoStart)
                .lte('clock_in', isoEnd)
                .order('clock_in', { ascending: false }),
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
        setLoading(false)
    }, [])

    useEffect(() => {
        load()
        const ch = supabase
            .channel('attendance-v3')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => load())
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [load])

    // Derived maps
    const activeAttByCrew = new Map<string, Attendance>()
    const completedAttByCrew = new Map<string, Attendance>()
    attendance.forEach(a => {
        if (a.status === 'ACTIVE') activeAttByCrew.set(a.crew_id, a)
        else if (a.status === 'COMPLETED') completedAttByCrew.set(a.crew_id, a)
    })
    const crewMap = new Map(crew.map(c => [c.id, c]))

    const activeCount = attendance.filter(a => a.status === 'ACTIVE').length
    const completedCount = attendance.filter(a => a.status === 'COMPLETED').length
    const offCount = Math.max(0, crew.length - new Set(attendance.map(a => a.crew_id)).size)

    const filteredCrew = crew.filter(c => {
        const isIntern = (c as any).status_gaji === 'INTERN'
        const isCafe = isCafeCrew(c)
        if (teamFilter === 'cafe') return isCafe
        if (teamFilter === 'intern') return isIntern
        if (teamFilter === 'studio') return !isCafe && !isIntern
        return true
    })

    const wibClock = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, ':')

    if (loading) return (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--mera-text-tertiary)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div>
                <p style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Clock size={28} color="var(--mera-text-tertiary)" /></p>
                <p>Memuat absensi kru…</p>
            </div>
        </div>
    )

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* ── Top Control Bar: Live WIB Clock + Filters + Actions ── */}
            <div
                style={{
                    background: 'var(--mera-surface)',
                    border: '1px solid var(--mera-border)',
                    borderRadius: 20,
                    padding: '14px 18px',
                    boxShadow: 'var(--mera-shadow-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                        style={{
                            padding: '8px 14px',
                            borderRadius: 14,
                            background: 'var(--mera-accent-light)',
                            border: '1px solid var(--mera-border)',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            fontSize: 20,
                            fontWeight: 800,
                            color: 'var(--mera-text-primary)',
                            letterSpacing: '0.04em',
                        }}
                    >
                        {wibClock}
                    </div>
                    <div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
                            Absensi Kru Hari Ini
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
                            {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {/* Team Filter Pills */}
                    <div style={{ display: 'inline-flex', background: 'var(--mera-surface-raised)', border: '1px solid var(--mera-border)', borderRadius: 11, padding: 3, gap: 3 }}>
                        {(
                            [
                                ['all', 'Semua'],
                                ['studio', 'Studio'],
                                ['cafe', 'Méra Hause'],
                                ['intern', 'Magang'],
                            ] as const
                        ).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setTeamFilter(key)}
                                style={{
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '6px 11px',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    background: teamFilter === key ? 'var(--mera-accent)' : 'transparent',
                                    color: teamFilter === key ? '#FFF' : 'var(--mera-text-secondary)',
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => exportInternPdf(attendance, crew)}
                        style={{
                            padding: '8px 13px',
                            fontSize: 12,
                            fontWeight: 700,
                            border: '1px solid var(--mera-border)',
                            borderRadius: 11,
                            background: 'var(--mera-surface-raised)',
                            color: 'var(--mera-text-primary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                        }}
                    >
                        <Download size={13} /> PDF Magang
                    </button>

                    <button
                        type="button"
                        onClick={load}
                        title="Refresh"
                        style={{
                            padding: 8,
                            border: '1px solid var(--mera-border)',
                            borderRadius: 11,
                            background: 'var(--mera-surface-raised)',
                            color: 'var(--mera-text-secondary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                        }}
                    >
                        <RefreshCw size={14} />
                    </button>
                </div>
            </div>

            {/* ── 4 KPI Metric Cards ─────────────────────── */}
            <div className="gc-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
                {[
                    { label: 'Sedang Bertugas', val: activeCount, color: '#10B981', highlight: activeCount > 0 },
                    { label: 'Shift Selesai', val: completedCount, color: '#3B82F6', highlight: false },
                    { label: 'Belum Hadir / Off', val: offCount, color: 'var(--mera-text-secondary)', highlight: false },
                    { label: 'Total Log Hari Ini', val: attendance.length, color: 'var(--mera-gold)', highlight: false },
                ].map(s => (
                    <div
                        key={s.label}
                        style={{
                            background: s.highlight ? 'rgba(16,185,129,0.1)' : 'var(--mera-surface)',
                            border: `1px solid ${s.highlight ? 'rgba(16,185,129,0.35)' : 'var(--mera-border)'}`,
                            borderRadius: 18,
                            padding: '14px 16px',
                            boxShadow: 'var(--mera-shadow-sm)',
                        }}
                    >
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>{s.label}</div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: s.color, marginTop: 4 }}>{s.val}</div>
                    </div>
                ))}
            </div>

            {/* ── Crew Cards Grid ────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14, paddingBottom: 16 }}>
                {filteredCrew.length === 0 && (
                    <div style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--mera-text-tertiary)', fontSize: 13, padding: 36, background: 'var(--mera-surface)', borderRadius: 18, border: '1px solid var(--mera-border)' }}>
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
                                background: isWorking ? 'rgba(16,185,129,0.06)' : 'var(--mera-surface)',
                                border: `1px solid ${isWorking ? 'rgba(16,185,129,0.4)' : 'var(--mera-border)'}`,
                                borderLeft: `4px solid ${isWorking ? '#10B981' : isDone ? '#3B82F6' : 'var(--mera-border-strong)'}`,
                                borderRadius: 18,
                                padding: 16,
                                boxShadow: 'var(--mera-shadow-sm)',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: 12,
                            }}
                        >
                            {/* Top Row: Avatar + Name + Role Pills */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                                    <div
                                        style={{
                                            width: 44,
                                            height: 44,
                                            borderRadius: 14,
                                            background: isWorking
                                                ? 'linear-gradient(135deg, #059669 0%, #10B981 100%)'
                                                : isDone
                                                ? 'var(--mera-surface-raised)'
                                                : 'var(--mera-accent-light)',
                                            color: isWorking ? '#FFF' : 'var(--mera-text-primary)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontWeight: 800,
                                            fontSize: 15,
                                            flexShrink: 0,
                                            border: isWorking ? '2px solid rgba(110,231,183,0.6)' : '1px solid var(--mera-border)',
                                        }}
                                    >
                                        {initials}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--mera-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {c.nama}
                                        </div>
                                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginTop: 3 }}>
                                            <span
                                                style={{
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    padding: '2px 7px',
                                                    borderRadius: 999,
                                                    background: isCafe ? 'rgba(217,119,6,0.16)' : 'var(--mera-surface-raised)',
                                                    color: isCafe ? '#D97706' : 'var(--mera-text-secondary)',
                                                }}
                                            >
                                                {isCafe ? '☕ Méra Hause' : c.role}
                                            </span>
                                            {isIntern && (
                                                <span style={{ fontSize: 10, fontWeight: 800, color: '#3B82F6', background: 'rgba(59,130,246,0.14)', padding: '2px 7px', borderRadius: 999 }}>
                                                    Intern
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {isWorking ? (
                                    <CheckCircle2 size={18} color="#10B981" style={{ flexShrink: 0 }} />
                                ) : isDone ? (
                                    <CheckCircle2 size={18} color="#3B82F6" style={{ flexShrink: 0 }} />
                                ) : (
                                    <Circle size={18} color="var(--mera-border-strong)" style={{ flexShrink: 0 }} />
                                )}
                            </div>

                            {/* Status Info Box */}
                            <div
                                style={{
                                    background: 'var(--mera-surface-raised)',
                                    borderRadius: 12,
                                    padding: '10px 12px',
                                    fontSize: 12,
                                    border: '1px solid var(--mera-border)',
                                }}
                            >
                                {isWorking && activeAtt ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ color: '#10B981', fontWeight: 800 }}>● Bertugas</span>
                                            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                                                In {fmtTime(activeAtt.clock_in)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>{activeAtt.shift_type}</div>
                                        {activeAtt.late_minutes > 0 && (
                                            <div style={{ fontSize: 11, color: '#D97706', fontWeight: 600, marginTop: 2 }}>
                                                <AlertTriangle size={11} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                                                Telat {activeAtt.late_minutes} mnt ({isIntern ? 'Intern Rp 0' : `−${fmtRp(activeAtt.penalty_amount)}`})
                                            </div>
                                        )}
                                    </div>
                                ) : isDone && doneAtt ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ color: '#3B82F6', fontWeight: 800 }}>✓ Shift Selesai</span>
                                            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11, color: 'var(--mera-text-secondary)' }}>
                                                {fmtTime(doneAtt.clock_in)} – {fmtTime(doneAtt.clock_out)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>{doneAtt.shift_type}</div>
                                    </div>
                                ) : (
                                    <div style={{ color: 'var(--mera-text-tertiary)', fontSize: 12 }}>
                                        Belum Clock-In hari ini
                                    </div>
                                )}
                            </div>

                            {/* Action Buttons */}
                            {isWorking && activeAtt ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {onClockIn && (
                                        <button
                                            type="button"
                                            onClick={() => onClockIn(c.id)}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                fontSize: 12,
                                                fontWeight: 800,
                                                background: 'linear-gradient(135deg, var(--mera-accent) 0%, var(--mera-accent-bright) 100%)',
                                                color: '#FFF',
                                                border: 'none',
                                                borderRadius: 11,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 6,
                                            }}
                                        >
                                            <LogIn size={14} /> {isCafe ? 'Masuk Member Management' : 'Masuk POS Dashboard'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setClockOutTarget({ crew: c, att: activeAtt })}
                                        style={{
                                            width: '100%',
                                            padding: '8px 12px',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            background: 'var(--mera-surface-raised)',
                                            color: 'var(--mera-text-primary)',
                                            border: '1px solid var(--mera-border-strong)',
                                            borderRadius: 11,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <Camera size={14} /> Clock Out / Selesai Shift
                                    </button>
                                </div>
                            ) : !isDone ? (
                                <button
                                    type="button"
                                    onClick={() => setClockInTarget(c)}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        fontSize: 12,
                                        fontWeight: 800,
                                        background: 'linear-gradient(135deg, var(--mera-accent) 0%, var(--mera-accent-bright) 100%)',
                                        color: '#FFF',
                                        border: 'none',
                                        borderRadius: 11,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 6,
                                        boxShadow: '0 6px 16px rgba(98,33,40,0.28)',
                                    }}
                                >
                                    <Camera size={14} /> {isCafe ? 'Clock In Absensi' : 'Clock In & Login'}
                                </button>
                            ) : null}
                        </div>
                    )
                })}
            </div>

            {/* ── Clock-In Modal ─────────────────────────── */}
            {clockInTarget && (
                <ClockInModal
                    crew={clockInTarget}
                    attendance={attendance}
                    onClose={() => setClockInTarget(null)}
                    onDone={() => {
                        const targetId = clockInTarget.id
                        setClockInTarget(null)
                        load()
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
                    onClose={() => setClockOutTarget(null)}
                    onDone={(shouldLogout) => { setClockOutTarget(null); load(); if (shouldLogout && onLogout) onLogout() }}
                />
            )}
        </div>
    )
}



// ─────────────────────────────────────────────────────────────
// Clock-In Modal
// ─────────────────────────────────────────────────────────────
function ClockInModal({ crew, attendance, onClose, onDone }: {
    crew: Crew
    attendance: Attendance[]
    onClose: () => void
    onDone: () => void
}) {
    const [selectedShift, setSelectedShift] = useState<ShiftKey | null>(null)
    const [photoData, setPhotoData] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const cam = useCamera()

    const isIntern = (crew as any).status_gaji === 'INTERN'
    const isCafe = isCafeCrew(crew)
    const nowDay = new Date().getDay()
    const shiftPool = isCafe ? CAFE_SHIFTS : STUDIO_SHIFTS
    const availableShifts = shiftPool.filter(s => s.days.includes(nowDay))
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
        })
        if (data) setPhotoData(data)
    }

    const handleConfirm = async () => {
        if (!selectedShift || !shift) return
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
            base_rate: isIntern ? 0 : shift.rate,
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
                            {s.desc}{!isIntern && ` · ${fmtRp(s.rate)}`}
                        </p>
                    </button>
                ))}
            </div>

            {/* Late/penalty preview (PRO only) */}
            {shift && !isIntern && (
                <div style={{ padding: '8px 12px', borderRadius: 'var(--mera-radius-md)', marginBottom: 14, background: lateMin > 0 ? 'var(--mera-warning-bg)' : 'var(--mera-success-bg)' }}>
                    {lateMin > 0 ? (
                        <>
                            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-warning)' }}><AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> Terlambat {lateMin} menit</p>
                            <p style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>Potongan: {fmtRp(penalty)}</p>
                        </>
                    ) : (
                        <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--mera-success)' }}><CheckCircle2 size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> Tepat waktu (dalam grace period 10 menit)</p>
                    )}
                </div>
            )}

            {saveError && <p style={{ fontSize: 12, color: 'var(--mera-error)', marginBottom: 10 }}><AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> {saveError}</p>}

            <button
                onClick={handleConfirm}
                disabled={!selectedShift || !photoData || saving}
                style={{
                    width: '100%', padding: '13px', fontSize: 14, fontWeight: 700,
                    background: selectedShift && photoData && !saving ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                    color: selectedShift && photoData && !saving ? '#fff' : 'var(--mera-text-tertiary)',
                    border: 'none', borderRadius: 'var(--mera-radius-md)', cursor: selectedShift && photoData && !saving ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                }}
            >
                {saving ? 'Menyimpan...' : !photoData ? (<><Camera size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Ambil foto dulu</>) : !selectedShift ? 'Pilih shift dulu' : (<><CheckCircle2 size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Konfirmasi Clock In</>)}
            </button>
        </Modal>
    )
}

// ─────────────────────────────────────────────────────────────
// Clock-Out Modal
// ─────────────────────────────────────────────────────────────
function ClockOutModal({ crew, att, attendance, crew_list, onClose, onDone }: {
    crew: Crew
    att: Attendance
    attendance: Attendance[]
    crew_list: Crew[]
    onClose: () => void
    onDone: (shouldLogout: boolean) => void
}) {
    const [photoData, setPhotoData] = useState<string | null>(null)
    const [omset, setOmset] = useState<{ cash: number; qris: number; total: number } | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const cam = useCamera()

    const isIntern = (crew as any).status_gaji === 'INTERN'
    const isCafe = isCafeCrew(crew)

    // Fetch today's omset
    useEffect(() => {
        if (isCafe) return
        const fetch = async () => {
            const day = todayISO()
            const isoStart = wibDayToISOStart(day)
            const isoEnd = wibDayToISOEnd(day)
            const { data } = await (supabase.from('transactions') as any)
                .select('total_amount,payment_method')
                .eq('status', 'PAID')
                .gte('created_at', isoStart)
                .lte('created_at', isoEnd)
            const rows = (data ?? []) as { total_amount: number; payment_method: string | null }[]
            const cash = rows.filter(r => r.payment_method === 'CASH').reduce((s, r) => s + r.total_amount, 0)
            const qris = rows.filter(r => ['QRIS', 'ONLINE_QRIS', 'TRANSFER'].includes(r.payment_method ?? '')).reduce((s, r) => s + r.total_amount, 0)
            setOmset({ cash, qris, total: cash + qris })
        }
        fetch()
    }, [isCafe])

    useEffect(() => { cam.start() }, [])
    useEffect(() => () => cam.stop(), [])

    // Cafe attendance today
    const cafeAttToday = attendance.filter(a => {
        const c = crew_list.find(cr => cr.id === a.crew_id)
        return isCafeCrew(c)
    })
    // Rule: jika 1 hari yang absen hanya 1 orang, crew yang bertugas mendapat 75.000/hari
    const isSoloCafe = isCafe && (cafeAttToday.length <= 1)
    const effectiveBaseRate = isSoloCafe && att.base_rate < 75_000 ? 75_000 : att.base_rate

    // Calculate bonus for studio crew member only
    const studioNonInternToday = attendance.filter(a => {
        const c = crew_list.find(cr => cr.id === a.crew_id)
        return (c as any)?.status_gaji !== 'INTERN' && !isCafeCrew(c)
    }).length

    const bonus = !isCafe && omset && !isIntern ? calcDailyBonus(omset.total, studioNonInternToday) : 0
    const net = isIntern ? 0 : effectiveBaseRate - att.penalty_amount + bonus
    const target = isWeekendDay(new Date()) ? TARGET_WEEKEND : TARGET_WEEKDAY

    const handleCapture = () => {
        const data = cam.capture({
            crewName: crew.nama,
            type: 'CLOCK OUT',
            shift: att.shift_type,
        })
        if (data) setPhotoData(data)
    }

    const handleConfirm = async () => {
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
            clock_out: photoUrl ? new Date().toISOString() : new Date().toISOString(),
            status: 'COMPLETED',
            bonus_amount: isIntern || isCafe ? 0 : bonus,
            photo_out_url: photoUrl,
        }
        if (isSoloCafe && att.base_rate < 75_000) {
            updatePayload.base_rate = 75_000
        }

        const { error } = await (supabase.from('attendance') as any)
            .update(updatePayload)
            .eq('id', att.id)

        setSaving(false)
        if (error) { setSaveError(error.message) } else { onDone(!isIntern) }
    }

    return (
        <Modal onClose={onClose}>
            <ModalHeader title={`Clock Out — ${crew.nama}`} subtitle={`Masuk: ${fmtTime(att.clock_in)} · Shift: ${att.shift_type}`} onClose={onClose} />

            {/* ── Omset Recap (Studio PRO only) ─────────────── */}
            {!isIntern && !isCafe && (
                <div style={{ background: 'var(--mera-surface-raised)', borderRadius: 'var(--mera-radius-md)', padding: '12px 14px', marginBottom: 14 }}>
                    <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--mera-text-tertiary)', marginBottom: 8 }}>
                        Rekap Omset Hari Ini
                    </p>
                    {omset === null ? (
                        <p style={{ fontSize: 12, color: 'var(--mera-text-tertiary)' }}>Memuat...</p>
                    ) : (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>💵 Tunai</span>
                                <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtRp(omset.cash)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>🔷 QRIS / Transfer</span>
                                <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtRp(omset.qris)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--mera-border)', paddingTop: 8 }}>
                                <span style={{ fontSize: 13, fontWeight: 700 }}>Total</span>
                                <span style={{ fontSize: 14, fontWeight: 800, color: omset.total >= target ? 'var(--mera-success)' : 'var(--mera-text-primary)' }}>{fmtRp(omset.total)}</span>
                            </div>
                            <div style={{ marginTop: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <span style={{ fontSize: 10, color: 'var(--mera-text-tertiary)' }}>Target {isWeekendDay(new Date()) ? 'Weekend' : 'Weekday'}</span>
                                    <span style={{ fontSize: 10, color: 'var(--mera-text-tertiary)' }}>{fmtRp(target)}</span>
                                </div>
                                <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                                    <div style={{ height: '100%', width: `${Math.min(omset.total / target * 100, 100).toFixed(0)}%`, background: omset.total >= target ? 'var(--mera-success)' : 'var(--mera-accent)', borderRadius: 3, transition: 'width 0.5s' }} />
                                </div>
                            </div>
                            {omset.total >= target && (
                                <p style={{ fontSize: 11, marginTop: 8, color: 'var(--mera-success)', fontWeight: 700 }}>
                                    <CheckCircle2 size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> Target tercapai!
                                </p>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* ── Cafe Méra Hause Shift Recap ─────────────── */}
            {isCafe && (
                <div style={{ background: 'var(--mera-surface-raised)', borderRadius: 'var(--mera-radius-md)', padding: '12px 14px', marginBottom: 14 }}>
                    <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--mera-text-tertiary)', marginBottom: 8 }}>
                        Info Shift Méra Hause
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                        <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>☕ Shift</span>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{att.shift_type}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                        <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>👥 Total Kru Hadir Hari Ini</span>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{cafeAttToday.length} orang</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--mera-border)', paddingTop: 8, marginTop: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>Gaji Harian</span>
                        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--mera-success)' }}>{fmtRp(effectiveBaseRate)}</span>
                    </div>
                    {isSoloCafe && (
                        <div style={{
                            marginTop: 10, padding: '8px 10px', borderRadius: 'var(--mera-radius-sm)',
                            background: 'rgba(98, 33, 40, 0.2)', border: '1px solid rgba(139, 26, 26, 0.35)',
                            color: '#E0B88A', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6
                        }}>
                            <span>⭐</span>
                            <span>Solo Shift: Hanya 1 kru yang hadir hari ini, rate disesuaikan menjadi Rp 75.000/hari.</span>
                        </div>
                    )}
                </div>
            )}

            {/* ── Pay Breakdown ─────────────── */}
            {!isIntern ? (
                <div style={{ background: 'var(--mera-error-bg)', border: '1px solid var(--mera-error-border)', borderRadius: 'var(--mera-radius-md)', padding: '12px 14px', marginBottom: 14 }}>
                    <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--mera-text-tertiary)', marginBottom: 8 }}>
                        Info Kedisiplinan
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                        <span style={{ fontSize: 11, color: 'var(--mera-text-secondary)' }}>Potongan Telat ({att.late_minutes}m)</span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: att.penalty_amount > 0 ? 'var(--mera-error)' : 'var(--mera-text-tertiary)' }}>
                            {att.penalty_amount > 0 ? `−${fmtRp(att.penalty_amount)}` : '–'}
                        </span>
                    </div>
                </div>
            ) : null}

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

            {saveError && <p style={{ fontSize: 12, color: 'var(--mera-error)', marginBottom: 10 }}><AlertTriangle size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} /> {saveError}</p>}

            <button
                onClick={handleConfirm}
                disabled={!photoData || saving}
                style={{
                    width: '100%', padding: '13px', fontSize: 14, fontWeight: 700,
                    background: photoData && !saving ? 'var(--mera-success)' : 'var(--mera-surface-raised)',
                    color: photoData && !saving ? '#000' : 'var(--mera-text-tertiary)',
                    border: 'none', borderRadius: 'var(--mera-radius-md)', cursor: photoData && !saving ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                }}
            >
                {saving ? 'Menyimpan...' : !photoData ? (<><Camera size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Ambil foto dulu</>) : (<><CheckCircle2 size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} /> Konfirmasi Pulang & Simpan</>)}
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
