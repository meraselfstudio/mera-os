import React, { useEffect, useRef, useState, useCallback } from 'react'
import jsQR from 'jsqr'
import {
  Camera,
  X,
  Search,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Copy,
  RefreshCw,
  Edit3,
  Plus,
  Receipt,
  Play,
  QrCode,
} from 'lucide-react'
import { createPOSClient, calcBookingLineItems } from '@mera/supabase'
import type { Registration, Product, Transaction, BookingAddons } from '@mera/supabase'

const supabase = createPOSClient()

// ── Helpers ────────────────────────────────────────────────────────────────────

function sanitizeSessionId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toUpperCase()
}

function isUUID(str: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str.trim())
}

/**
 * Extract a lookup identifier from raw QR payload or manual input.
 * Supports:
 * - https://meraselfstudio.com/checkin?sid=10-AYU-MR
 * - https://meraselfstudio.com/tiket/10-AYU-MR (or UUID)
 * - Direct session_id (10-AYU-MR) or UUID
 */
function extractTicketToken(raw: string): { kind: 'uuid' | 'sid'; value: string } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Try parsing as URL
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    try {
      const url = new URL(trimmed, 'https://meraselfstudio.com')
      const sidParam = url.searchParams.get('sid')
      if (sidParam) {
        if (isUUID(sidParam)) return { kind: 'uuid', value: sidParam.trim() }
        const clean = sanitizeSessionId(sidParam)
        if (clean) return { kind: 'sid', value: clean }
      }
      const ticketMatch = url.pathname.match(/\/tiket\/([^/?#]+)/i)
      if (ticketMatch?.[1]) {
        const decoded = decodeURIComponent(ticketMatch[1]).trim()
        if (isUUID(decoded)) return { kind: 'uuid', value: decoded }
        const clean = sanitizeSessionId(decoded)
        if (clean) return { kind: 'sid', value: clean }
      }
    } catch {
      // fall through
    }
  }

  if (isUUID(trimmed)) return { kind: 'uuid', value: trimmed }
  const clean = sanitizeSessionId(trimmed)
  return clean ? { kind: 'sid', value: clean } : null
}

const fmtRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

const fmtTimeWIB = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })

const fmtDateWIB = (dateStr: string) => {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr
  return new Date(safe).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

// ── Types ──────────────────────────────────────────────────────────────────────

type ValidationState =
  | { type: 'expired'; reason: string }
  | { type: 'double_scan_active'; tx: Transaction }
  | { type: 'double_scan_paid'; tx: Transaction | null }
  | { type: 'processed_no_tx' }
  | { type: 'valid' }

interface ScanResult {
  reg: Registration
  products: Product[]
  existingTx: Transaction | null
  validation: ValidationState
}

export interface TicketQrScannerModalProps {
  onClose: () => void
  onConfirmAndPay: (reg: Registration) => Promise<void>
  onConfirmInStudio: (reg: Registration) => Promise<void>
  onOpenPayModal: (tx: Transaction, reg: Registration) => void
  onOpenDetail: (reg: Registration) => void
  onOpenReceipt: (tx: Transaction) => void
  onOpenManualWalkIn: () => void
  actionLoading?: boolean
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function TicketQrScannerModal({
  onClose,
  onConfirmAndPay,
  onConfirmInStudio,
  onOpenPayModal,
  onOpenDetail,
  onOpenReceipt,
  onOpenManualWalkIn,
  actionLoading = false,
}: TicketQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanningLockRef = useRef(false)

  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('')

  const [manualQuery, setManualQuery] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [nameMatches, setNameMatches] = useState<Registration[]>([])
  const [result, setResult] = useState<ScanResult | null>(null)
  const [copiedSid, setCopiedSid] = useState(false)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    setCameraReady(false)
  }, [])

  // Fetch latest registration, fresh products, and any linked transaction from Supabase
  const inspectRegistration = useCallback(async (reg: Registration) => {
    setLookupLoading(true)
    setLookupError(null)
    setNameMatches([])

    try {
      const [{ data: prodData }, { data: txByReg }, { data: txBySid }] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('id'),
        supabase.from('transactions').select('*').eq('registration_id', reg.id).order('created_at', { ascending: false }).limit(5),
        reg.session_id
          ? supabase.from('transactions').select('*').eq('session_id', reg.session_id).order('created_at', { ascending: false }).limit(5)
          : Promise.resolve({ data: [] as Transaction[] }),
      ])

      const freshProducts = (prodData ?? []) as Product[]
      const mergedTx = [...((txByReg ?? []) as Transaction[]), ...((txBySid ?? []) as Transaction[])]
      const existingPaidTx = mergedTx.find(t => t.status === 'PAID') ?? null
      const existingActiveTx = mergedTx.find(t => t.status === 'ACTIVE') ?? null
      const existingTx = existingPaidTx ?? existingActiveTx ?? null

      // Determine validation status
      const isKeepSlotExpired =
        reg.booking_type === 'ONLINE_KEEPSLOT' &&
        reg.status === 'PENDING' &&
        !reg.checked_in_at &&
        !!reg.expires_at &&
        new Date(reg.expires_at).getTime() < Date.now()

      let validation: ValidationState
      if (reg.status === 'EXPIRED' || isKeepSlotExpired) {
        validation = {
          type: 'expired',
          reason: isKeepSlotExpired
            ? 'Booking ONLINE_KEEPSLOT telah melewati batas 6 jam sejak dibuat.'
            : 'Status tiket sudah EXPIRED.',
        }
      } else if (existingPaidTx || reg.status === 'COMPLETED') {
        validation = { type: 'double_scan_paid', tx: existingPaidTx }
      } else if (existingActiveTx) {
        validation = { type: 'double_scan_active', tx: existingActiveTx }
      } else if (reg.status === 'PROCESSED') {
        validation = { type: 'processed_no_tx' }
      } else {
        validation = { type: 'valid' }
      }

      stopCamera()
      setResult({ reg, products: freshProducts, existingTx, validation })
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Gagal memuat data tiket dari Supabase.')
      scanningLockRef.current = false
    } finally {
      setLookupLoading(false)
    }
  }, [stopCamera])

  // Lookup by raw QR string OR manual input (session_id, URL, UUID, or customer name)
  const lookupByInput = useCallback(async (rawInput: string, isFromQr = false) => {
    const trimmed = rawInput.trim()
    if (!trimmed) return
    setLookupLoading(true)
    setLookupError(null)
    setNameMatches([])

    try {
      const token = extractTicketToken(trimmed)
      let found: Registration | null = null

      if (token?.kind === 'uuid') {
        const { data } = await supabase.from('registrations').select('*').eq('id', token.value).maybeSingle()
        if (data) found = data as Registration
      }

      if (!found && token?.value) {
        const { data } = await supabase.from('registrations').select('*').eq('session_id', token.value).maybeSingle()
        if (data) found = data as Registration
      }

      // Fallback: if manual input (not QR URL), search by customer_name or partial session_id
      if (!found && !isFromQr) {
        const safeLike = trimmed.replace(/[%_,()]/g, '')
        if (safeLike.length >= 2) {
          const { data } = await supabase
            .from('registrations')
            .select('*')
            .or(`customer_name.ilike.%${safeLike}%,session_id.ilike.%${safeLike}%`)
            .order('created_at', { ascending: false })
            .limit(8)

          const list = (data ?? []) as Registration[]
          if (list.length === 1) {
            found = list[0]
          } else if (list.length > 1) {
            setNameMatches(list)
            setLookupLoading(false)
            return
          }
        }
      }

      if (!found) {
        setLookupError(
          isFromQr
            ? `QR terbaca ("${trimmed.slice(0, 48)}"), namun tiket tidak ditemukan di database.`
            : `Tiket "${trimmed}" tidak ditemukan. Cek Session ID atau nama pelanggan.`,
        )
        setLookupLoading(false)
        scanningLockRef.current = false
        return
      }

      await inspectRegistration(found)
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Terjadi kesalahan saat mencari tiket.')
      setLookupLoading(false)
      scanningLockRef.current = false
    }
  }, [inspectRegistration])

  // Start webcam stream
  const startCamera = useCallback(async (deviceId?: string) => {
    stopCamera()
    setCameraError(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera. Gunakan pencarian manual di bawah.')
      return
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      }
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCameraReady(true)
      }

      // Enumerate available cameras for iMac / multi-webcam setups
      const allDevices = await navigator.mediaDevices.enumerateDevices()
      const videoInputs = allDevices.filter(d => d.kind === 'videoinput')
      setDevices(videoInputs)
      if (!deviceId && videoInputs.length > 0) {
        const activeTrack = stream.getVideoTracks()[0]
        const activeId = activeTrack?.getSettings()?.deviceId
        if (activeId) setSelectedDeviceId(activeId)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Izin kamera ditolak atau webcam tidak tersedia.'
      setCameraError(`Kamera tidak aktif: ${msg}. Gunakan input manual Session ID di bawah.`)
    }
  }, [stopCamera])

  // Initialize camera when modal opens or when user clicks "Scan Ulang"
  useEffect(() => {
    if (result) return
    scanningLockRef.current = false
    startCamera(selectedDeviceId || undefined)
    return () => {
      stopCamera()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, selectedDeviceId])

  // QR decode loop (BarcodeDetector if supported, fallback to jsQR)
  useEffect(() => {
    if (!cameraReady || result) return

    let active = true
    let timerId: number | null = null

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const BarcodeDetectorCtor = (window as any).BarcodeDetector
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const detector: any = BarcodeDetectorCtor ? new BarcodeDetectorCtor({ formats: ['qr_code'] }) : null

    const tick = async () => {
      if (!active || scanningLockRef.current) return
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
        timerId = window.setTimeout(tick, 200)
        return
      }

      try {
        let decodedText: string | null = null

        if (detector) {
          const codes = await detector.detect(video)
          if (codes && codes.length > 0 && codes[0].rawValue) {
            decodedText = String(codes[0].rawValue)
          }
        }

        if (!decodedText) {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (ctx) {
            const targetW = Math.min(video.videoWidth, 720)
            const scale = targetW / video.videoWidth
            const targetH = Math.round(video.videoHeight * scale)
            canvas.width = targetW
            canvas.height = targetH
            ctx.drawImage(video, 0, 0, targetW, targetH)
            const imgData = ctx.getImageData(0, 0, targetW, targetH)
            const qr = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' })
            if (qr?.data) decodedText = qr.data
          }
        }

        if (decodedText && active && !scanningLockRef.current) {
          scanningLockRef.current = true
          await lookupByInput(decodedText, true)
          return
        }
      } catch {
        // ignore transient frame read errors
      }

      if (active) {
        timerId = window.setTimeout(tick, 180)
      }
    }

    timerId = window.setTimeout(tick, 250)
    return () => {
      active = false
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [cameraReady, result, lookupByInput])

  const handleResetScan = () => {
    setResult(null)
    setLookupError(null)
    setNameMatches([])
    setManualQuery('')
    scanningLockRef.current = false
  }

  const copySessionId = (sid: string) => {
    navigator.clipboard.writeText(sid).then(() => {
      setCopiedSid(true)
      setTimeout(() => setCopiedSid(false), 2000)
    })
  }

  // Canonical line items when a registration is loaded
  const lineItems = result
    ? calcBookingLineItems(result.products, result.reg.addons as BookingAddons | null)
    : []
  const computedTotal = lineItems.length > 0
    ? lineItems.reduce((s, item) => s + item.price, 0)
    : ((result?.reg.addons as BookingAddons | null)?.computed_price ?? 0)

  const addonsObj = (result?.reg.addons as BookingAddons | null) ?? null
  const isQris = result?.reg.booking_type === 'ONLINE_QRIS'

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 950,
      background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <div style={{
        width: '100%', maxWidth: 520, maxHeight: '92dvh', overflowY: 'auto',
        background: '#1C1C1E', borderRadius: 20, border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)', color: '#fff',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10, background: 'rgba(98,33,40,0.35)',
              border: '1px solid rgba(98,33,40,0.6)', display: 'grid', placeItems: 'center', color: '#E0B88A',
            }}>
              <QrCode size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Scan QR Tiket Pelanggan</h3>
              <p style={{ margin: '2px 0 0', fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>
                Arahkan QR tiket di HP pelanggan ke webcam iMac, atau cari manual
              </p>
            </div>
          </div>
          <button
            onClick={() => { stopCamera(); onClose() }}
            style={{
              border: 'none', background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.65)',
              width: 32, height: 32, borderRadius: 16, display: 'grid', placeItems: 'center', cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 20 }}>

          {/* ── MODE A: SCANNER + MANUAL FALLBACK ── */}
          {!result && (
            <>
              {/* Camera Viewport */}
              <div style={{
                position: 'relative', borderRadius: 16, overflow: 'hidden',
                background: '#0D0D0F', border: '1px solid rgba(255,255,255,0.1)',
                aspectRatio: '16 / 10', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{
                    width: '100%', height: '100%', objectFit: 'cover',
                    display: cameraError ? 'none' : 'block',
                  }}
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />

                {/* Viewfinder frame */}
                {cameraReady && !cameraError && (
                  <div style={{
                    position: 'absolute', inset: 0, pointerEvents: 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <div style={{
                      width: 190, height: 190, borderRadius: 18,
                      border: '2px solid rgba(127,194,155,0.85)',
                      boxShadow: '0 0 0 9999px rgba(0,0,0,0.35)',
                    }} />
                    <span style={{
                      position: 'absolute', bottom: 10, padding: '4px 10px', borderRadius: 999,
                      background: 'rgba(0,0,0,0.65)', color: '#7FC29B', fontSize: 11, fontWeight: 600,
                    }}>
                      {lookupLoading ? 'Memverifikasi tiket...' : '📷 Webcam aktif — siap memindai QR'}
                    </span>
                  </div>
                )}

                {!cameraReady && !cameraError && (
                  <div style={{ position: 'absolute', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>
                    <Camera size={24} style={{ marginBottom: 6, opacity: 0.6 }} />
                    <div>Menyalakan webcam...</div>
                  </div>
                )}

                {cameraError && (
                  <div style={{ padding: 20, textAlign: 'center', color: '#E0B88A', fontSize: 12, lineHeight: 1.5 }}>
                    <AlertTriangle size={22} style={{ marginBottom: 8 }} />
                    <div>{cameraError}</div>
                  </div>
                )}
              </div>

              {/* Camera selector if multiple cameras */}
              {devices.length > 1 && (
                <div style={{ marginBottom: 14 }}>
                  <select
                    value={selectedDeviceId}
                    onChange={e => setSelectedDeviceId(e.target.value)}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: 10,
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                      color: '#fff', fontSize: 12, outline: 'none',
                    }}
                  >
                    {devices.map((d, idx) => (
                      <option key={d.deviceId} value={d.deviceId} style={{ background: '#1C1C1E' }}>
                        {d.label || `Kamera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Manual Fallback Search */}
              <form
                onSubmit={e => {
                  e.preventDefault()
                  lookupByInput(manualQuery, false)
                }}
                style={{
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: 14, padding: 14,
                }}
              >
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.5)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 8 }}>
                  Fallback Input Manual (Session ID / Nama)
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={e => setManualQuery(e.target.value)}
                    placeholder="Contoh: 10-AYU-MR atau nama tamu..."
                    style={{
                      flex: 1, padding: '10px 12px', borderRadius: 10,
                      background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.12)',
                      color: '#fff', fontSize: 13, outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!manualQuery.trim() || lookupLoading}
                    style={{
                      padding: '10px 16px', borderRadius: 10, border: 'none',
                      background: '#622128', color: '#fff', fontWeight: 700, fontSize: 12,
                      cursor: manualQuery.trim() && !lookupLoading ? 'pointer' : 'not-allowed',
                      opacity: manualQuery.trim() && !lookupLoading ? 1 : 0.5,
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                    }}
                  >
                    <Search size={14} /> Cari
                  </button>
                </div>
              </form>

              {lookupError && (
                <div style={{
                  marginTop: 12, padding: '10px 14px', borderRadius: 12,
                  background: 'rgba(200,150,150,0.12)', border: '1px solid rgba(200,150,150,0.3)',
                  color: '#E8A5A5', fontSize: 12, fontWeight: 600,
                }}>
                  ⚠️ {lookupError}
                </div>
              )}

              {/* Multiple Name Search Matches */}
              {nameMatches.length > 0 && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <p style={{ margin: '0 0 4px', fontSize: 11, color: 'rgba(255,255,255,0.45)', fontWeight: 600 }}>
                    Ditemukan {nameMatches.length} booking — pilih salah satu:
                  </p>
                  {nameMatches.map(m => (
                    <button
                      key={m.id}
                      onClick={() => inspectRegistration(m)}
                      style={{
                        width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 12,
                        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                        color: '#fff', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{m.customer_name}</div>
                        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', fontFamily: 'monospace' }}>
                          {m.session_id ?? 'NO-SID'} · {(m.addons as BookingAddons | null)?.room ?? '—'} · {m.preferred_date ?? '—'} {m.preferred_time ?? ''}
                        </div>
                      </div>
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 999,
                        background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)',
                      }}>
                        {m.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ── MODE B: VERIFICATION RESULT ── */}
          {result && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Validation Banner */}
              {result.validation.type === 'expired' && (
                <div style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(200,70,70,0.16)', border: '1px solid rgba(220,90,90,0.4)',
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                }}>
                  <AlertTriangle size={18} color="#FF7A7A" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#FF7A7A' }}>Tiket Kedaluwarsa (EXPIRED)</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2, lineHeight: 1.4 }}>
                      {result.validation.reason} Arahkan tamu untuk buat booking baru atau gunakan input manual (walk-in).
                    </div>
                  </div>
                </div>
              )}

              {result.validation.type === 'double_scan_active' && (
                <div style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(224,184,138,0.14)', border: '1px solid rgba(224,184,138,0.4)',
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                }}>
                  <AlertTriangle size={18} color="#E0B88A" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#E0B88A' }}>Tiket Sudah Diproses (Double-Scan Dicegah)</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2, lineHeight: 1.4 }}>
                      Transaksi <strong>ACTIVE</strong> sudah ada untuk sesi ini. Tidak ada sesi ganda yang dibuat — langsung lanjut ke pembayaran atau detail.
                    </div>
                  </div>
                </div>
              )}

              {result.validation.type === 'double_scan_paid' && (
                <div style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(127,194,155,0.14)', border: '1px solid rgba(127,194,155,0.4)',
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                }}>
                  <CheckCircle2 size={18} color="#7FC29B" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#7FC29B' }}>Tiket Sudah Lunas / Selesai (PAID)</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2, lineHeight: 1.4 }}>
                      Sesi ini sudah memiliki transaksi lunas (<strong>PAID</strong>). Double-scan ditahan otomatis.
                    </div>
                  </div>
                </div>
              )}

              {result.validation.type === 'processed_no_tx' && (
                <div style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(224,184,138,0.14)', border: '1px solid rgba(224,184,138,0.4)',
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                }}>
                  <AlertTriangle size={18} color="#E0B88A" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#E0B88A' }}>Status Sudah In Studio (PROCESSED)</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2, lineHeight: 1.4 }}>
                      Booking sudah berstatus PROCESSED namun belum ditemukan transaksi aktif. Kamu bisa buka detail booking atau buat transaksi POS.
                    </div>
                  </div>
                </div>
              )}

              {result.validation.type === 'valid' && (
                <div style={{
                  padding: '12px 14px', borderRadius: 14,
                  background: 'rgba(127,194,155,0.14)', border: '1px solid rgba(127,194,155,0.35)',
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                }}>
                  <CheckCircle2 size={18} color="#7FC29B" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#7FC29B' }}>Tiket Valid — Siap Diproses</div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                      {isQris
                        ? 'Tipe ONLINE_QRIS: konfirmasi bukti bayar & mulai sesi.'
                        : 'Tipe ONLINE_KEEPSLOT: belum lunas — lanjutkan ke Modal POS untuk pelunasan.'}
                    </div>
                  </div>
                </div>
              )}

              {/* Ticket Summary Card */}
              <div style={{
                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 16, padding: 16,
              }}>
                {/* Session ID + Copy for Capture One Mac Mini */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 700 }}>
                      Session ID (Folder Capture One)
                    </div>
                    <div style={{ fontSize: 20, fontFamily: 'monospace', fontWeight: 800, color: '#fff', letterSpacing: '0.04em', marginTop: 2 }}>
                      {result.reg.session_id ?? '—'}
                    </div>
                  </div>
                  {result.reg.session_id && (
                    <button
                      onClick={() => copySessionId(result.reg.session_id!)}
                      style={{
                        border: '1px solid rgba(255,255,255,0.15)', background: copiedSid ? 'rgba(127,194,155,0.2)' : 'rgba(255,255,255,0.06)',
                        color: copiedSid ? '#7FC29B' : '#fff', borderRadius: 10, padding: '6px 10px',
                        fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                      }}
                    >
                      <Copy size={12} /> {copiedSid ? 'Copied!' : 'Copy ID'}
                    </button>
                  )}
                </div>

                {/* Metadata Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px', fontSize: 12 }}>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.4)', display: 'block', fontSize: 10, textTransform: 'uppercase' }}>Pelanggan</span>
                    <strong>{result.reg.customer_name}</strong>
                    <span style={{ color: 'rgba(255,255,255,0.55)', marginLeft: 5 }}>{result.reg.instagram_handle}</span>
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.4)', display: 'block', fontSize: 10, textTransform: 'uppercase' }}>Studio / Pax</span>
                    <strong>{addonsObj?.room ?? '—'}</strong> ({addonsObj?.pax ?? 1} org)
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.4)', display: 'block', fontSize: 10, textTransform: 'uppercase' }}>Jadwal (WIB)</span>
                    <strong>
                      {result.reg.preferred_date ? fmtDateWIB(result.reg.preferred_date) : 'Walk-in'}
                      {result.reg.preferred_time ? ` · ${result.reg.preferred_time}` : ''}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.4)', display: 'block', fontSize: 10, textTransform: 'uppercase' }}>Pembayaran Awal</span>
                    <span style={{
                      display: 'inline-block', marginTop: 2, padding: '2px 8px', borderRadius: 999, fontSize: 10, fontWeight: 700,
                      background: isQris ? 'rgba(155,184,208,0.2)' : 'rgba(224,184,138,0.2)',
                      color: isQris ? '#9BB8D0' : '#E0B88A',
                    }}>
                      {isQris ? 'ONLINE QRIS' : 'KEEP SLOT (6J)'}
                    </span>
                    {result.reg.checked_in_at && (
                      <span style={{ marginLeft: 6, fontSize: 10, color: '#7FC29B', fontWeight: 700 }}>
                        ✓ Check-in {fmtTimeWIB(result.reg.checked_in_at)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Canonical Itemized Breakdown */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed rgba(255,255,255,0.12)' }}>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700, marginBottom: 6 }}>
                    Rincian Biaya (calcBookingLineItems)
                  </div>
                  {lineItems.map((item, idx) => (
                    <div key={`${item.label}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0', color: 'rgba(255,255,255,0.8)' }}>
                      <span>{item.label}</span>
                      <span style={{ fontWeight: 600 }}>{fmtRp(item.price)}</span>
                    </div>
                  ))}
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)',
                  }}>
                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', fontWeight: 600 }}>Total</span>
                    <span style={{ fontSize: 17, fontWeight: 800, color: '#fff' }}>{fmtRp(computedTotal)}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {result.validation.type === 'valid' && (
                  <>
                    <button
                      disabled={actionLoading}
                      onClick={() => onConfirmAndPay(result.reg)}
                      style={{
                        width: '100%', padding: '12px 16px', borderRadius: 12, border: 'none',
                        background: '#622128', color: '#fff', fontWeight: 800, fontSize: 13,
                        cursor: actionLoading ? 'wait' : 'pointer', opacity: actionLoading ? 0.6 : 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      }}
                    >
                      <CreditCard size={15} />
                      {isQris ? 'Konfirmasi Lunas & Masuk Studio (POS)' : 'Konfirmasi & Bayar di POS'}
                    </button>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        disabled={actionLoading}
                        onClick={() => onConfirmInStudio(result.reg)}
                        style={{
                          flex: 1, padding: '10px 12px', borderRadius: 12,
                          border: '1px solid rgba(168,197,160,0.35)', background: 'rgba(168,197,160,0.14)',
                          color: '#A8C5A0', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        }}
                      >
                        <Play size={13} /> Masuk Studio Dulu
                      </button>
                      <button
                        onClick={() => onOpenDetail(result.reg)}
                        style={{
                          flex: 1, padding: '10px 12px', borderRadius: 12,
                          border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)',
                          color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        }}
                      >
                        <Edit3 size={13} /> Edit Paket / Detail
                      </button>
                    </div>
                  </>
                )}

                {result.validation.type === 'double_scan_active' && (
                  <>
                    <button
                      onClick={() => onOpenPayModal(result.validation.type === 'double_scan_active' ? result.validation.tx : result.existingTx!, result.reg)}
                      style={{
                        width: '100%', padding: '12px 16px', borderRadius: 12, border: 'none',
                        background: '#2E7D32', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      }}
                    >
                      <CreditCard size={15} /> Buka Pembayaran Transaksi Aktif
                    </button>
                    <button
                      onClick={() => onOpenDetail(result.reg)}
                      style={{
                        width: '100%', padding: '10px 12px', borderRadius: 12,
                        border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)',
                        color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      }}
                    >
                      <Edit3 size={13} /> Lihat Detail / Edit Paket
                    </button>
                  </>
                )}

                {result.validation.type === 'double_scan_paid' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {result.validation.tx && (
                      <button
                        onClick={() => onOpenReceipt(result.validation.type === 'double_scan_paid' && result.validation.tx ? result.validation.tx : result.existingTx!)}
                        style={{
                          flex: 1, padding: '11px 14px', borderRadius: 12, border: 'none',
                          background: 'rgba(127,194,155,0.2)', color: '#7FC29B', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        }}
                      >
                        <Receipt size={14} /> Lihat Struk
                      </button>
                    )}
                    <button
                      onClick={() => onOpenDetail(result.reg)}
                      style={{
                        flex: 1, padding: '11px 14px', borderRadius: 12,
                        border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)',
                        color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      }}
                    >
                      <Edit3 size={13} /> Detail Booking
                    </button>
                  </div>
                )}

                {result.validation.type === 'processed_no_tx' && (
                  <button
                    onClick={() => onConfirmAndPay(result.reg)}
                    disabled={actionLoading}
                    style={{
                      width: '100%', padding: '12px 16px', borderRadius: 12, border: 'none',
                      background: '#622128', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    <CreditCard size={15} /> Buat Transaksi &amp; Buka POS
                  </button>
                )}

                {result.validation.type === 'expired' && (
                  <button
                    onClick={onOpenManualWalkIn}
                    style={{
                      width: '100%', padding: '12px 16px', borderRadius: 12, border: 'none',
                      background: '#622128', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    <Plus size={15} /> Input Manual (Walk-In)
                  </button>
                )}

                {/* Scan Another */}
                <button
                  onClick={handleResetScan}
                  style={{
                    width: '100%', padding: '10px 14px', borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.12)', background: 'transparent',
                    color: 'rgba(255,255,255,0.7)', fontWeight: 600, fontSize: 12, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  }}
                >
                  <RefreshCw size={13} /> Scan Tiket Lain
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
