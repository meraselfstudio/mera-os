'use client'

import React, { useEffect, useRef, useState } from 'react'
import { getCardDesignMeta, type MpcCardDesign } from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'

interface AvatarAdjustModalProps {
    photoSrc: string
    cardDesign: MpcCardDesign
    saving: boolean
    onCancel: () => void
    onSave: (croppedBlob: Blob) => Promise<void>
}

const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(98, 33, 40, 0.14)'

// Exact card proportions (1011 × 639)
const CARD_W = 1011
const CARD_H = 639

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        if (crossOrigin) img.crossOrigin = 'anonymous'
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error('Failed to load image.'))
        img.src = src
    })
}

export default function AvatarAdjustModal({
    photoSrc,
    cardDesign,
    saving,
    onCancel,
    onSave,
}: AvatarAdjustModalProps) {
    const { tr } = useLanguage()
    const designMeta = getCardDesignMeta(cardDesign)
    const isRetro = designMeta.isVintage
    const frameW = Math.round(CARD_W * 0.328)
    const frameH = Math.round(CARD_H * 0.674)
    const frameRatio = frameW / frameH

    const [photoDims, setPhotoDims] = useState<{ w: number; h: number } | null>(null)
    const [zoom, setZoom] = useState(1)
    const [offsetX, setOffsetX] = useState(0)
    const [offsetY, setOffsetY] = useState(0)
    const [localError, setLocalError] = useState<string | null>(null)

    const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
        active: false,
        startX: 0,
        startY: 0,
        origX: 0,
        origY: 0,
    })

    useEffect(() => {
        setPhotoDims(null)
        setZoom(1)
        setOffsetX(0)
        setOffsetY(0)
        setLocalError(null)
    }, [photoSrc])

    const imgRatio = photoDims && photoDims.h > 0 ? photoDims.w / photoDims.h : frameRatio
    const isPhotoWiderThanFrame = imgRatio > frameRatio

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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

    const handleConfirmSave = async () => {
        setLocalError(null)
        try {
            let img: HTMLImageElement | null = null
            try {
                img = await loadImage(photoSrc, !photoSrc.startsWith('blob:'))
            } catch {
                const resp = await fetch(photoSrc)
                const blob = await resp.blob()
                const bUrl = URL.createObjectURL(blob)
                try {
                    img = await loadImage(bUrl)
                } finally {
                    URL.revokeObjectURL(bUrl)
                }
            }
            if (!img) throw new Error('Could not load photo.')

            const outW = frameW * 2
            const outH = frameH * 2
            const canvas = document.createElement('canvas')
            canvas.width = outW
            canvas.height = outH
            const ctx = canvas.getContext('2d')
            if (!ctx) throw new Error('Browser does not support canvas.')

            const iw = img.naturalWidth || img.width
            const ih = img.naturalHeight || img.height
            const coverScale = Math.max(outW / iw, outH / ih) * zoom
            const dw = iw * coverScale
            const dh = ih * coverScale
            const dx = (outW - dw) / 2 + (offsetX / 100) * outW
            const dy = (outH - dh) / 2 + (offsetY / 100) * outH

            ctx.fillStyle = '#4E4E4E'
            ctx.fillRect(0, 0, outW, outH)
            ctx.drawImage(img, dx, dy, dw, dh)

            const blob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob(
                    b => (b ? resolve(b) : reject(new Error('Failed to encode photo.'))),
                    'image/jpeg',
                    0.92,
                )
            })

            await onSave(blob)
        } catch (err) {
            setLocalError(err instanceof Error ? err.message : 'Failed to save photo.')
        }
    }

    return (
        <div
            onClick={() => !saving && onCancel()}
            style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100,
                background: 'rgba(20, 14, 12, 0.72)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: 420,
                    maxHeight: '92vh',
                    overflowY: 'auto',
                    background: '#FFFFFF',
                    borderRadius: 24,
                    padding: 20,
                    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    color: WOOD,
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: MAROON }}>{tr('Atur Foto Profil', 'Adjust Profile Photo')}</div>
                        <div style={{ fontSize: 11.5, color: TEXT_MUTED, marginTop: 2 }}>
                            {tr('Geser foto untuk atur posisi atau gunakan zoom & slider di bawah.', 'Drag photo to reposition or use zoom & sliders below.')}
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onCancel}
                        style={{
                            border: `1px solid ${BORDER}`,
                            background: '#FAF8F5',
                            color: TEXT_MUTED,
                            borderRadius: 10,
                            padding: '5px 10px',
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        ✕
                    </button>
                </div>

                {/* Interactive Uncropped Frame matching the member's chosen card */}
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <div
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                            position: 'relative',
                            width: isRetro ? 210 : 220,
                            aspectRatio: `${frameW} / ${frameH}`,
                            borderRadius: isRetro ? 8 : 16,
                            border: isRetro ? '2px solid rgba(98, 33, 40, 0.28)' : '3px solid #111111',
                            overflow: 'hidden',
                            background: '#4E4E4E',
                            cursor: 'grab',
                            touchAction: 'none',
                            boxShadow: '0 10px 26px rgba(44, 24, 16, 0.16)',
                        }}
                    >
                        <div
                            style={{
                                position: 'absolute',
                                inset: 0,
                                transform: `translate(${offsetX}%, ${offsetY}%)`,
                                pointerEvents: 'none',
                            }}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={photoSrc}
                                alt="Adjust preview"
                                draggable={false}
                                onLoad={e => {
                                    const el = e.currentTarget
                                    if (el.naturalWidth && el.naturalHeight) {
                                        setPhotoDims({ w: el.naturalWidth, h: el.naturalHeight })
                                    }
                                }}
                                style={{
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
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* Zoom & Position Sliders */}
                <div style={{ background: '#FAF8F5', borderRadius: 16, padding: 13, border: `1px solid ${BORDER}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                            <span style={{ fontWeight: 700, color: WOOD }}>Zoom</span>
                            <span style={{ fontFamily: 'monospace', color: MAROON, fontWeight: 700 }}>{Math.round(zoom * 100)}%</span>
                        </div>
                        <input
                            type="range"
                            min={0.5}
                            max={3}
                            step={0.05}
                            value={zoom}
                            onChange={e => setZoom(parseFloat(e.target.value))}
                            style={{ width: '100%', accentColor: MAROON }}
                        />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3, color: TEXT_MUTED }}>
                                <span>{tr('Kiri / Kanan', 'Left / Right')}</span>
                                <span style={{ fontFamily: 'monospace' }}>{offsetX}%</span>
                            </div>
                            <input
                                type="range"
                                min={-100}
                                max={100}
                                step={1}
                                value={offsetX}
                                onChange={e => setOffsetX(parseInt(e.target.value, 10))}
                                style={{ width: '100%', accentColor: MAROON }}
                            />
                        </div>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3, color: TEXT_MUTED }}>
                                <span>{tr('Atas / Bawah', 'Up / Down')}</span>
                                <span style={{ fontFamily: 'monospace' }}>{offsetY}%</span>
                            </div>
                            <input
                                type="range"
                                min={-100}
                                max={100}
                                step={1}
                                value={offsetY}
                                onChange={e => setOffsetY(parseInt(e.target.value, 10))}
                                style={{ width: '100%', accentColor: MAROON }}
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setZoom(1)
                            setOffsetX(0)
                            setOffsetY(0)
                        }}
                        style={{
                            alignSelf: 'flex-end',
                            background: 'transparent',
                            border: 'none',
                            color: MAROON,
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: 0,
                        }}
                    >
                        {tr('↺ Reset Posisi', '↺ Reset Position')}
                    </button>
                </div>

                {localError && (
                    <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '9px 12px', borderRadius: 12, fontSize: 12 }}>
                        {localError}
                    </div>
                )}

                <div style={{ display: 'flex', gap: 8 }}>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onCancel}
                        style={{
                            flex: 1,
                            padding: '12px 14px',
                            borderRadius: 24,
                            border: `1px solid ${BORDER}`,
                            background: '#FAF8F5',
                            color: WOOD,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        {tr('Batal', 'Cancel')}
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleConfirmSave()}
                        style={{
                            flex: 1.5,
                            padding: '12px 16px',
                            borderRadius: 24,
                            border: 'none',
                            background: MAROON,
                            color: '#FFFFFF',
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: saving ? 'not-allowed' : 'pointer',
                            opacity: saving ? 0.7 : 1,
                        }}
                    >
                        {saving ? tr('Menyimpan...', 'Saving...') : tr('Simpan Foto Profil', 'Save Profile Photo')}
                    </button>
                </div>
            </div>
        </div>
    )
}
