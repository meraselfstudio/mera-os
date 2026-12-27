import React, { useEffect, useRef, useState } from 'react'
import QRCode from 'react-qr-code'
import {
    formatMpcDateSlash,
    getCardDesignMeta,
    getEffectiveMemberStatus,
    MPC_CARD_DESIGNS,
    normalizeCardDesign,
    type MpcCardDesign,
    type MpcMember,
} from '@mera/supabase'
import { Check, Download, Move, Printer, RotateCcw, Upload, X, ZoomIn, ZoomOut } from 'lucide-react'

interface CardPrint4RModalProps {
    member: MpcMember
    portalOrigin: string
    onClose: () => void
    onUploadOfficialPhoto?: (file: File) => Promise<void>
    onChangeCardDesign?: (design: MpcCardDesign) => Promise<void>
}

// 4R Portrait at 300 DPI: 4 in × 6 in = 1200 × 1800 px
const SHEET_W = 1200
const SHEET_H = 1800
// Standard CR80 ID Card at 300 DPI (exact template aspect ratio 1011 × 639)
const CARD_W = 1011
const CARD_H = 639
const CARD_X = Math.round((SHEET_W - CARD_W) / 2) // 95px
const CARD_Y_1 = 175
const CARD_Y_2 = CARD_Y_1 + CARD_H + 172 // 986px

function formatDobSlash(birthDate: string | null | undefined): string {
    if (!birthDate) return '--/--/----'
    if (/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
        const [y, m, d] = birthDate.split('-')
        return `${d}/${m}/${y}`
    }
    return formatMpcDateSlash(birthDate)
}

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        if (crossOrigin) img.crossOrigin = 'anonymous'
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`))
        img.src = src
    })
}

function drawRoundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
) {
    const radius = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
}

export default function CardPrint4RModal({
    member,
    portalOrigin,
    onClose,
    onUploadOfficialPhoto,
    onChangeCardDesign,
}: CardPrint4RModalProps) {
    const [design, setDesign] = useState<MpcCardDesign>(normalizeCardDesign(member.card_design))
    const [photoSrc, setPhotoSrc] = useState<string | null>(member.avatar_url ?? null)
    const [photoDims, setPhotoDims] = useState<{ w: number; h: number } | null>(null)
    const [localObjectUrl, setLocalObjectUrl] = useState<string | null>(null)
    const [zoom, setZoom] = useState<number>(1)
    const [offsetX, setOffsetX] = useState<number>(0) // -100 .. +100 (% of frame)
    const [offsetY, setOffsetY] = useState<number>(0) // -100 .. +100 (% of frame)
    const [showCropMarks, setShowCropMarks] = useState<boolean>(true)
    const [autoSaveAvatar, setAutoSaveAvatar] = useState<boolean>(true)
    const [savedAvatarNotice, setSavedAvatarNotice] = useState<boolean>(false)
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const qrRef = useRef<HTMLDivElement | null>(null)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
        active: false,
        startX: 0,
        startY: 0,
        origX: 0,
        origY: 0,
    })

    useEffect(() => {
        return () => {
            if (localObjectUrl) URL.revokeObjectURL(localObjectUrl)
        }
    }, [localObjectUrl])

    const designMeta = getCardDesignMeta(design)
    const isVintage = designMeta.isVintage
    const isDark = designMeta.isDark
    const inkColor = isDark ? '#FAF8F5' : isVintage ? '#272320' : '#111111'
    const qrFgColor = isDark ? '#FAF8F5' : isVintage ? '#1B1917' : '#111111'
    const st = getEffectiveMemberStatus(member)
    const isCrewActivated = st === 'active'
    const templateSrc = isCrewActivated
        ? designMeta.templatePath
        : designMeta.templatePath.replace(/\.png$/, '-pending.png')
    const dobFormatted = formatDobSlash(member.birth_date)
    const validFormatted =
        member.valid_until && st !== 'pending_payment' ? formatMpcDateSlash(member.valid_until) : 'PENDING'
    const cardUrl = `${portalOrigin}/member/card/${member.member_code}`

    const handlePickLocalPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return

        const url = URL.createObjectURL(file)
        if (localObjectUrl) URL.revokeObjectURL(localObjectUrl)
        setLocalObjectUrl(url)
        setPhotoSrc(url)
        setPhotoDims(null)
        setZoom(1)
        setOffsetX(0)
        setOffsetY(0)
        setSavedAvatarNotice(false)
    }

    /** Renders the exact zoomed & panned avatar frame as a crisp JPEG File and uploads it as member.avatar_url */
    const saveAdjustedAvatarToMember = async (): Promise<void> => {
        if (!photoSrc || !onUploadOfficialPhoto) return
        let avatarImg: HTMLImageElement | null = null
        try {
            avatarImg = await loadImage(photoSrc, !photoSrc.startsWith('blob:'))
        } catch {
            const resp = await fetch(photoSrc)
            const blob = await resp.blob()
            const bUrl = URL.createObjectURL(blob)
            try {
                avatarImg = await loadImage(bUrl)
            } finally {
                URL.revokeObjectURL(bUrl)
            }
        }
        if (!avatarImg) throw new Error('Gagal memuat foto untuk disimpan.')

        const avW = Math.round(CARD_W * 0.328)
        const avH = Math.round(CARD_H * 0.674)
        // Export at 2x crisp resolution (e.g. ~670×874 or ~552×620)
        const outW = avW * 2
        const outH = avH * 2

        const canvas = document.createElement('canvas')
        canvas.width = outW
        canvas.height = outH
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas tidak didukung.')

        const iw = avatarImg.naturalWidth || avatarImg.width
        const ih = avatarImg.naturalHeight || avatarImg.height
        const coverScale = Math.max(outW / iw, outH / ih) * zoom
        const dw = iw * coverScale
        const dh = ih * coverScale
        const dx = (outW - dw) / 2 + (offsetX / 100) * outW
        const dy = (outH - dh) / 2 + (offsetY / 100) * outH

        ctx.fillStyle = '#4E4E4E'
        ctx.fillRect(0, 0, outW, outH)
        ctx.drawImage(avatarImg, dx, dy, dw, dh)

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                b => (b ? resolve(b) : reject(new Error('Gagal menyimpan foto avatar.'))),
                'image/jpeg',
                0.92,
            )
        })

        const file = new File([blob], `avatar-${member.member_code}.jpg`, { type: 'image/jpeg' })
        await onUploadOfficialPhoto(file)
        setSavedAvatarNotice(true)
        window.setTimeout(() => setSavedAvatarNotice(false), 3000)
    }

    const handleSaveAvatarClick = async () => {
        setError(null)
        setBusy('save-avatar')
        try {
            await saveAdjustedAvatarToMember()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyimpan avatar.')
        } finally {
            setBusy(null)
        }
    }

    const handleResetAdjust = () => {
        setZoom(1)
        setOffsetX(0)
        setOffsetY(0)
    }

    // Pointer drag directly on the avatar area in the preview card
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!photoSrc) return
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: offsetX,
            origY: offsetY,
        }
    }

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return
        const rect = e.currentTarget.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) return
        const dxPct = ((e.clientX - dragRef.current.startX) / rect.width) * 100
        const dyPct = ((e.clientY - dragRef.current.startY) / rect.height) * 100
        setOffsetX(Math.max(-100, Math.min(100, Math.round(dragRef.current.origX + dxPct))))
        setOffsetY(Math.max(-100, Math.min(100, Math.round(dragRef.current.origY + dyPct))))
    }

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (dragRef.current.active) {
            dragRef.current.active = false
            try {
                e.currentTarget.releasePointerCapture(e.pointerId)
            } catch {
                // ignore
            }
        }
    }

    /** Renders the full 300 DPI 4R sheet (1200 × 1800 px) with 2 identical cards + crop marks */
    const render4RCanvasDataUrl = async (): Promise<string> => {
        const canvas = document.createElement('canvas')
        canvas.width = SHEET_W
        canvas.height = SHEET_H
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas tidak didukung browser.')

        // White 4R paper
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, SHEET_W, SHEET_H)

        // Load template PNG (shows APPROVED stamp only when member is activated)
        const templateImg = await loadImage(templateSrc)

        // Load QR SVG as Image
        const svgEl = qrRef.current?.querySelector('svg')
        let qrImg: HTMLImageElement | null = null
        if (svgEl) {
            const svgStr = new XMLSerializer().serializeToString(svgEl)
            const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' })
            const svgUrl = URL.createObjectURL(svgBlob)
            try {
                qrImg = await loadImage(svgUrl)
            } finally {
                URL.revokeObjectURL(svgUrl)
            }
        }

        // Load member avatar photo (with CORS / blob fallback)
        let avatarImg: HTMLImageElement | null = null
        if (photoSrc) {
            try {
                avatarImg = await loadImage(photoSrc, !photoSrc.startsWith('blob:'))
            } catch {
                try {
                    const resp = await fetch(photoSrc)
                    const blob = await resp.blob()
                    const bUrl = URL.createObjectURL(blob)
                    try {
                        avatarImg = await loadImage(bUrl)
                    } finally {
                        URL.revokeObjectURL(bUrl)
                    }
                } catch {
                    avatarImg = null
                }
            }
        }

        // Wait briefly for web fonts if available
        if (document.fonts && document.fonts.ready) {
            await document.fonts.ready
        }

        const drawSingleCard = (ox: number, oy: number) => {
            ctx.save()
            ctx.translate(ox, oy)

            // 1. Base template artwork (1011 × 639)
            ctx.drawImage(templateImg, 0, 0, CARD_W, CARD_H)

            // 2. Avatar box — only draw when member has a photo; otherwise preserve PDF template's built-in person icon
            if (avatarImg) {
                const avBox = { x: CARD_W * 0.045, y: CARD_H * 0.210, w: CARD_W * 0.328, h: CARD_H * 0.674, r: 22 }
                ctx.save()
                drawRoundedRectPath(ctx, avBox.x, avBox.y, avBox.w, avBox.h, avBox.r)
                ctx.clip()

                const iw = avatarImg.naturalWidth || avatarImg.width
                const ih = avatarImg.naturalHeight || avatarImg.height
                const coverScale = Math.max(avBox.w / iw, avBox.h / ih) * zoom
                const dw = iw * coverScale
                const dh = ih * coverScale
                const dx = avBox.x + (avBox.w - dw) / 2 + (offsetX / 100) * avBox.w
                const dy = avBox.y + (avBox.h - dh) / 2 + (offsetY / 100) * avBox.h
                ctx.fillStyle = '#4E4E4E'
                ctx.fillRect(avBox.x, avBox.y, avBox.w, avBox.h)
                ctx.drawImage(avatarImg, dx, dy, dw, dh)
                ctx.restore()
            }

            // 3. Dynamic Text & QR Code (aligned with MeraDigitalMemberCard)
            if (isVintage) {
                ctx.fillStyle = inkColor
                ctx.textAlign = 'left'
                ctx.textBaseline = 'top'

                ctx.font = `700 ${Math.round(CARD_W * 0.029)}px "Space Mono", ui-monospace, monospace`
                ctx.fillText(member.full_name.toUpperCase(), CARD_W * 0.4515, CARD_H * 0.273, CARD_W * 0.49)

                ctx.font = `700 ${Math.round(CARD_W * 0.028)}px "Space Mono", ui-monospace, monospace`
                ctx.fillText(`@${member.instagram_handle.toUpperCase()}`, CARD_W * 0.4515, CARD_H * 0.3715, CARD_W * 0.49)
                ctx.fillText(dobFormatted, CARD_W * 0.4515, CARD_H * 0.470, CARD_W * 0.36)

                ctx.textBaseline = 'middle'
                ctx.font = `700 ${Math.round(CARD_W * 0.0215)}px "Space Mono", ui-monospace, monospace`
                ctx.fillStyle = st === 'pending_payment' ? '#F59E0B' : inkColor
                ctx.fillText(validFormatted, CARD_W * 0.198, CARD_H * 0.935, CARD_W * 0.28)

                if (qrImg) {
                    const qrSize = CARD_W * 0.106
                    ctx.drawImage(qrImg, CARD_W * 0.826, CARD_H * 0.722, qrSize, qrSize)
                }
            } else {
                ctx.fillStyle = inkColor
                ctx.textAlign = 'left'
                ctx.textBaseline = 'middle'
                ctx.font = `700 ${Math.round(CARD_W * 0.024)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`

                ctx.fillText(member.full_name, CARD_W * 0.485, CARD_H * 0.2385, CARD_W * 0.46)
                ctx.fillText(`@${member.instagram_handle}`, CARD_W * 0.528, CARD_H * 0.3045, CARD_W * 0.42)
                ctx.fillText(dobFormatted, CARD_W * 0.548, CARD_H * 0.3665, CARD_W * 0.40)

                ctx.font = `700 ${Math.round(CARD_W * 0.0225)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
                ctx.fillStyle = st === 'pending_payment' ? '#F59E0B' : inkColor
                ctx.fillText(validFormatted, CARD_W * 0.525, CARD_H * 0.562, CARD_W * 0.24)

                if (qrImg) {
                    const qrSize = CARD_W * 0.112
                    ctx.drawImage(qrImg, CARD_W * 0.845, CARD_H * 0.686, qrSize, qrSize)
                }
            }

            // Subtle hairline border around card edge so it's easy to cut
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)'
            ctx.lineWidth = 1.5
            ctx.strokeRect(0, 0, CARD_W, CARD_H)

            ctx.restore()

            // Optional corner crop marks outside card
            if (showCropMarks) {
                ctx.save()
                ctx.strokeStyle = '#666666'
                ctx.lineWidth = 2
                const m = 22
                const gap = 8
                const corners = [
                    [ox, oy, -1, -1],
                    [ox + CARD_W, oy, 1, -1],
                    [ox, oy + CARD_H, -1, 1],
                    [ox + CARD_W, oy + CARD_H, 1, 1],
                ]
                for (const [cx, cy, dx, dy] of corners) {
                    ctx.beginPath()
                    ctx.moveTo(cx + dx * gap, cy)
                    ctx.lineTo(cx + dx * (gap + m), cy)
                    ctx.moveTo(cx, cy + dy * gap)
                    ctx.lineTo(cx, cy + dy * (gap + m))
                    ctx.stroke()
                }
                ctx.restore()
            }
        }

        // Draw 2 identical cards stacked on 4R sheet
        drawSingleCard(CARD_X, CARD_Y_1)
        drawSingleCard(CARD_X, CARD_Y_2)

        // Tiny subtle footer note on 4R margin
        ctx.fillStyle = '#999999'
        ctx.font = '600 18px ui-monospace, monospace'
        ctx.textAlign = 'center'
        ctx.fillText(
            `MÉRA MEMBER CARD • ${member.member_code} • @${member.instagram_handle} • 4R (2x CR80)`,
            SHEET_W / 2,
            SHEET_H - 42,
        )

        return canvas.toDataURL('image/png', 1.0)
    }

    const handlePrintDnp4R = async () => {
        setError(null)
        setBusy('print')
        try {
            if (autoSaveAvatar && photoSrc && onUploadOfficialPhoto) {
                await saveAdjustedAvatarToMember()
            }
            const dataUrl = await render4RCanvasDataUrl()
            const win = window.open('', '_blank', 'width=520,height=760')
            if (!win) {
                setError('Pop-up print diblokir browser. Izinkan pop-up atau gunakan tombol Download PNG 4R.')
                return
            }
            win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Print 4R DNP - ${member.member_code}</title>
<style>
  @page { size: 4in 6in; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 4in; height: 6in; overflow: hidden; background: #fff; }
  img { width: 4in; height: 6in; display: block; object-fit: contain; }
</style>
</head>
<body>
  <img src="${dataUrl}" alt="4R Sheet" />
  <script>
    window.onload = function () {
      setTimeout(function () {
        window.print();
        window.onafterprint = function () { window.close(); };
      }, 150);
    };
  </script>
</body>
</html>`)
            win.document.close()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyiapkan cetak 4R.')
        } finally {
            setBusy(null)
        }
    }

    const handleDownloadPng4R = async () => {
        setError(null)
        setBusy('download')
        try {
            if (autoSaveAvatar && photoSrc && onUploadOfficialPhoto) {
                await saveAdjustedAvatarToMember()
            }
            const dataUrl = await render4RCanvasDataUrl()
            const a = document.createElement('a')
            a.href = dataUrl
            a.download = `Mera-Member-4R-${member.member_code}.png`
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membuat file PNG 4R.')
        } finally {
            setBusy(null)
        }
    }

    // Compute exact uncropped image geometry inside the avatar frame (100% identical to canvas math!)
    const frameW = CARD_W * 0.328
    const frameH = CARD_H * 0.674
    const frameRatio = frameW / frameH
    const imgRatio = photoDims && photoDims.h > 0 ? photoDims.w / photoDims.h : frameRatio
    // Match cover scaling without pre-cropping so dragging reveals the full original photo
    const isPhotoWiderThanFrame = imgRatio > frameRatio
    const previewImgStyle: React.CSSProperties = {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: isPhotoWiderThanFrame ? `${(imgRatio / frameRatio) * 100}%` : '100%',
        height: isPhotoWiderThanFrame ? '100%' : `${(frameRatio / imgRatio) * 100}%`,
        maxWidth: 'none',
        maxHeight: 'none',
        transform: `translate(-50%, -50%) scale(${zoom})`,
        transformOrigin: 'center center',
        display: 'block',
        pointerEvents: 'none',
    }

    // Helper to render one interactive preview card inside the 4R sheet
    const renderPreviewCard = (interactive: boolean) => (
        <div
            style={{
                position: 'relative',
                width: '84.25%', // 1011 / 1200
                aspectRatio: '1011 / 639',
                containerType: 'inline-size',
                overflow: 'hidden',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.16)',
                background: isDark ? '#1A1818' : isVintage ? '#F4EFE5' : '#F0EFEA',
            }}
        >
            <img
                src={templateSrc}
                alt="Template"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
            />

            {/* Avatar box (only overlaid when photoSrc exists; otherwise shows PDF template's built-in person icon) */}
            {photoSrc && (
                <div
                    onPointerDown={interactive ? handlePointerDown : undefined}
                    onPointerMove={interactive ? handlePointerMove : undefined}
                    onPointerUp={interactive ? handlePointerUp : undefined}
                    onPointerCancel={interactive ? handlePointerUp : undefined}
                    style={{
                        position: 'absolute',
                        left: '4.5%',
                        top: '21.0%',
                        width: '32.8%',
                        height: '67.4%',
                        borderRadius: '2.2cqw',
                        overflow: 'hidden',
                        cursor: interactive ? 'grab' : 'default',
                        touchAction: 'none',
                        outline: interactive ? '1.5px dashed rgba(245, 208, 138, 0.85)' : 'none',
                    }}
                    title={interactive ? 'Geser foto langsung di sini' : undefined}
                >
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            transform: `translate(${offsetX}%, ${offsetY}%)`,
                            pointerEvents: 'none',
                        }}
                    >
                        <img
                            src={photoSrc}
                            alt={member.full_name}
                            draggable={false}
                            onLoad={e => {
                                const el = e.currentTarget
                                if (el.naturalWidth && el.naturalHeight) {
                                    setPhotoDims(prev =>
                                        prev && prev.w === el.naturalWidth && prev.h === el.naturalHeight
                                            ? prev
                                            : { w: el.naturalWidth, h: el.naturalHeight },
                                    )
                                }
                            }}
                            style={previewImgStyle}
                        />
                    </div>
                </div>
            )}

            {isVintage ? (
                <>
                    <div style={{ position: 'absolute', left: '45.15%', top: '27.3%', width: '49%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.9cqw', fontWeight: 700, color: inkColor, textTransform: 'uppercase', lineHeight: 1.05, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {member.full_name}
                    </div>
                    <div style={{ position: 'absolute', left: '45.15%', top: '37.15%', width: '49%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.8cqw', fontWeight: 700, color: inkColor, textTransform: 'uppercase', lineHeight: 1.05, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        @{member.instagram_handle}
                    </div>
                    <div style={{ position: 'absolute', left: '45.15%', top: '47.0%', width: '36%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.8cqw', fontWeight: 700, color: inkColor, lineHeight: 1.05, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {dobFormatted}
                    </div>
                    <div style={{ position: 'absolute', left: '19.8%', top: '93.5%', transform: 'translateY(-50%)', width: '28%', fontFamily: "'Space Mono', ui-monospace, monospace", fontSize: '2.15cqw', fontWeight: 700, color: st === 'pending_payment' ? '#F59E0B' : inkColor, lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {validFormatted}
                    </div>
                    <div style={{ position: 'absolute', left: '82.6%', top: '72.2%', width: '10.6%', aspectRatio: '1 / 1', pointerEvents: 'none' }}>
                        <QRCode value={cardUrl} size={128} style={{ width: '100%', height: '100%', display: 'block' }} bgColor="transparent" fgColor={qrFgColor} />
                    </div>
                </>
            ) : (
                <>
                    <div style={{ position: 'absolute', left: '48.5%', top: '23.85%', transform: 'translateY(-50%)', width: '46%', fontSize: '2.4cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {member.full_name}
                    </div>
                    <div style={{ position: 'absolute', left: '52.8%', top: '30.45%', transform: 'translateY(-50%)', width: '42%', fontSize: '2.4cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        @{member.instagram_handle}
                    </div>
                    <div style={{ position: 'absolute', left: '54.8%', top: '36.65%', transform: 'translateY(-50%)', width: '40%', fontSize: '2.4cqw', fontWeight: 700, color: inkColor, textAlign: 'left', lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {dobFormatted}
                    </div>
                    <div style={{ position: 'absolute', left: '52.5%', top: '56.2%', transform: 'translateY(-50%)', width: '24%', fontSize: '2.25cqw', fontWeight: 700, color: st === 'pending_payment' ? '#F59E0B' : inkColor, textAlign: 'left', lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                        {validFormatted}
                    </div>
                    <div style={{ position: 'absolute', left: '84.5%', top: '68.6%', width: '11.2%', aspectRatio: '1 / 1', pointerEvents: 'none' }}>
                        <QRCode value={cardUrl} size={128} style={{ width: '100%', height: '100%', display: 'block' }} bgColor="transparent" fgColor={qrFgColor} />
                    </div>
                </>
            )}
        </div>
    )

    return (
        <div
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                zIndex: 1700,
                background: 'rgba(0,0,0,0.82)',
                backdropFilter: 'blur(5px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
            }}
        >
            {/* Hidden vector QR used for 300 DPI canvas export */}
            <div ref={qrRef} style={{ position: 'fixed', left: -9999, top: -9999, pointerEvents: 'none' }}>
                <QRCode value={cardUrl} size={256} bgColor="transparent" fgColor={qrFgColor} />
            </div>

            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: 780,
                    maxHeight: '92vh',
                    overflowY: 'auto',
                    background: 'var(--mera-surface)',
                    border: '1px solid var(--mera-border)',
                    borderRadius: 22,
                    padding: 20,
                    color: 'var(--mera-text-primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 16,
                    boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
                }}
            >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Printer size={18} color="#F5D08A" />
                            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                                Cetak Kartu Fisik 4R (DNP · 2x Kartu)
                            </h3>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                            {member.full_name} (@{member.instagram_handle}) · <strong>{member.member_code}</strong> · 300 DPI (4×6 in)
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ background: 'var(--mera-surface-raised)', border: 'none', color: 'var(--mera-text-secondary)', borderRadius: 10, padding: 7, cursor: 'pointer' }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* 2-Column Body: Left = Live 4R Sheet Preview (2x Cards), Right = Photo & Design Controls */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 18, alignItems: 'start' }}>
                    {/* Left: Live 4R Paper Preview */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                        <div
                            style={{
                                width: '100%',
                                maxWidth: 320,
                                aspectRatio: '4 / 6',
                                background: '#FFFFFF',
                                borderRadius: 10,
                                boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'space-evenly',
                                padding: '6% 0',
                                position: 'relative',
                                overflow: 'hidden',
                            }}
                        >
                            {renderPreviewCard(true)}
                            {renderPreviewCard(false)}
                            <div style={{ position: 'absolute', bottom: 5, fontSize: 7.5, fontFamily: 'monospace', color: '#888' }}>
                                4R DNP · 2x CR80 ({member.member_code})
                            </div>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', textAlign: 'center' }}>
                            {photoSrc
                                ? 'Tip: Geser foto langsung di kartu atas atau pakai slider di kanan.'
                                : 'Upload foto member dulu agar bisa di-zoom & digeser.'}
                        </div>
                    </div>

                    {/* Right: Controls */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                        {/* Design switcher */}
                        <div style={{ background: 'var(--mera-surface-raised)', borderRadius: 14, padding: 13, border: '1px solid var(--mera-border)' }}>
                            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--mera-text-secondary)', letterSpacing: '0.06em', marginBottom: 8 }}>
                                1. DESAIN KARTU
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                {MPC_CARD_DESIGNS.map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            setDesign(opt.id)
                                            if (onChangeCardDesign) void onChangeCardDesign(opt.id)
                                        }}
                                        style={{
                                            padding: '9px 10px',
                                            borderRadius: 10,
                                            border: design === opt.id ? '1.5px solid var(--mera-accent-bright)' : '1px solid var(--mera-border)',
                                            background: design === opt.id ? 'var(--mera-accent)' : 'var(--mera-surface)',
                                            color: design === opt.id ? '#FFF' : 'var(--mera-text-secondary)',
                                            fontSize: 11.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                        }}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Photo Upload + Adjust (Zoom & Pan X/Y) */}
                        <div style={{ background: 'var(--mera-surface-raised)', borderRadius: 14, padding: 13, border: '1px solid var(--mera-border)', display: 'flex', flexDirection: 'column', gap: 11 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--mera-text-secondary)', letterSpacing: '0.06em' }}>
                                    2. FOTO &amp; ADJUST (ZOOM / GESER)
                                </div>
                                <button
                                    type="button"
                                    onClick={handleResetAdjust}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'var(--mera-gold)',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 4,
                                    }}
                                >
                                    <RotateCcw size={11} /> Reset
                                </button>
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handlePickLocalPhoto}
                                style={{ display: 'none' }}
                            />
                            <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    width: '100%',
                                    padding: '9px 12px',
                                    borderRadius: 10,
                                    border: '1px dashed var(--mera-border-strong)',
                                    background: 'var(--mera-surface)',
                                    color: 'var(--mera-text-primary)',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                }}
                            >
                                <Upload size={13} />
                                {photoSrc
                                    ? 'Ganti Foto dari Komputer / Studio'
                                    : 'Upload Foto Member'}
                            </button>

                            {/* Zoom slider */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mera-text-secondary)' }}>
                                        <ZoomIn size={12} /> Zoom
                                    </span>
                                    <strong style={{ fontFamily: 'monospace' }}>{Math.round(zoom * 100)}%</strong>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <ZoomOut size={13} color="var(--mera-text-secondary)" />
                                    <input
                                        type="range"
                                        min={0.5}
                                        max={3}
                                        step={0.05}
                                        disabled={!photoSrc}
                                        value={zoom}
                                        onChange={e => setZoom(parseFloat(e.target.value))}
                                        style={{ flex: 1, accentColor: 'var(--mera-accent-bright)' }}
                                    />
                                    <ZoomIn size={13} color="var(--mera-text-secondary)" />
                                </div>
                            </div>

                            {/* Pan X & Pan Y sliders */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4, color: 'var(--mera-text-secondary)' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                            <Move size={11} /> Kiri / Kanan
                                        </span>
                                        <span style={{ fontFamily: 'monospace' }}>{offsetX}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={-100}
                                        max={100}
                                        step={1}
                                        disabled={!photoSrc}
                                        value={offsetX}
                                        onChange={e => setOffsetX(parseInt(e.target.value, 10))}
                                        style={{ width: '100%', accentColor: 'var(--mera-accent-bright)' }}
                                    />
                                </div>

                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4, color: 'var(--mera-text-secondary)' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                            <Move size={11} /> Atas / Bawah
                                        </span>
                                        <span style={{ fontFamily: 'monospace' }}>{offsetY}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={-100}
                                        max={100}
                                        step={1}
                                        disabled={!photoSrc}
                                        value={offsetY}
                                        onChange={e => setOffsetY(parseInt(e.target.value, 10))}
                                        style={{ width: '100%', accentColor: 'var(--mera-accent-bright)' }}
                                    />
                                </div>
                            </div>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--mera-text-secondary)', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={showCropMarks}
                                    onChange={e => setShowCropMarks(e.target.checked)}
                                    style={{ accentColor: 'var(--mera-accent-bright)' }}
                                />
                                Tampilkan garis potong sudut (crop marks)
                            </label>

                            {onUploadOfficialPhoto && photoSrc && (
                                <>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--mera-text-secondary)', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={autoSaveAvatar}
                                            onChange={e => setAutoSaveAvatar(e.target.checked)}
                                            style={{ accentColor: '#10B981' }}
                                        />
                                        Otomatis simpan hasil adjust sebagai avatar member
                                    </label>
                                    <button
                                        type="button"
                                        disabled={busy !== null}
                                        onClick={() => void handleSaveAvatarClick()}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 10,
                                            border: '1px solid rgba(52,211,153,0.45)',
                                            background: savedAvatarNotice ? '#065F46' : 'rgba(16,185,129,0.14)',
                                            color: savedAvatarNotice ? '#FFF' : '#6EE7B7',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: busy !== null ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <Check size={13} />
                                        {busy === 'save-avatar'
                                            ? 'Menyimpan Avatar...'
                                            : savedAvatarNotice
                                            ? '✓ Avatar Member Berhasil Diperbarui!'
                                            : 'Simpan Hasil Adjust Jadi Avatar Member'}
                                    </button>
                                </>
                            )}
                        </div>

                        {error && (
                            <div style={{ background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.4)', color: '#FCA5A5', padding: '9px 12px', borderRadius: 10, fontSize: 12 }}>
                                {error}
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handlePrintDnp4R()}
                                style={{
                                    width: '100%',
                                    padding: '12px 16px',
                                    borderRadius: 12,
                                    border: 'none',
                                    background: 'var(--mera-accent)',
                                    color: '#FFF',
                                    fontSize: 13.5,
                                    fontWeight: 800,
                                    cursor: busy !== null ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 7,
                                }}
                            >
                                <Printer size={15} />
                                {busy === 'print' ? 'Menyiapkan Kertas 4R...' : 'Print 4R DNP Sekarang (2x Kartu)'}
                            </button>

                            <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handleDownloadPng4R()}
                                style={{
                                    width: '100%',
                                    padding: '10px 16px',
                                    borderRadius: 12,
                                    border: '1px solid var(--mera-border-strong)',
                                    background: 'var(--mera-surface-raised)',
                                    color: '#F5D08A',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: busy !== null ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 7,
                                }}
                            >
                                <Download size={14} />
                                {busy === 'download' ? 'Merender PNG 300 DPI...' : 'Download PNG 4R (300 DPI — Siap Print)'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
