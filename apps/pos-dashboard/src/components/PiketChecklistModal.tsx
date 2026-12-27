import React, { useEffect, useRef, useState } from 'react'
import { createPOSClient } from '@mera/supabase'
import type { Crew } from '@mera/supabase'
import { Camera, CheckCircle2, Circle, Image as ImageIcon, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { formatShortDateID, isCafeCrewMember, type DaySchedule } from './weeklyScheduleEngine'

const supabase = createPOSClient()

export interface PiketChecklistTemplateItem {
  id: string
  label: string
  desc: string
}

export const PIKET_CHECKLIST_ITEMS: PiketChecklistTemplateItem[] = [
  {
    id: 'lobby_teras',
    label: 'Area Depan, Lobby & Teras',
    desc: 'Sapu & pel lantai, tata meja/kursi, bersihkan kaca pintu & cermin',
  },
  {
    id: 'parkiran',
    label: 'Area Parkiran',
    desc: 'Sapu sampah plastik, daun, dan puntung rokok di area depan',
  },
  {
    id: 'studio_bar',
    label: 'Area Studio / Bar & Indoor',
    desc: 'Sapu ruang studio & rapikan properti / lap counter bar & meja tamu',
  },
  {
    id: 'toilet_wastafel',
    label: 'Toilet & Wastafel',
    desc: 'Cek kebersihan, handwash, tisu toilet, dan trashbag baru',
  },
  {
    id: 'refill',
    label: 'Refill Perlengkapan & Pewangi',
    desc: 'Tisu wajah, glass cleaner, lap micro-fiber, pewangi ruangan aktif',
  },
  {
    id: 'perangkat',
    label: 'Kesiapan Perangkat & Kasir',
    desc: 'Lighting, kamera, printer / mesin kopi & kasir siap operasional',
  },
]

export interface PiketItemState {
  checked: boolean
  photoUrl: string | null
  updatedAt: string | null
}

export type PiketChecklistRecord = Record<string, PiketItemState>

const PIKET_STORAGE_PREFIX = 'mera_piket_checklist_v1'

export function loadPiketChecklist(dateISO: string): PiketChecklistRecord {
  try {
    const raw = localStorage.getItem(`${PIKET_STORAGE_PREFIX}:${dateISO}`)
    if (!raw) return {}
    return JSON.parse(raw) as PiketChecklistRecord
  } catch {
    return {}
  }
}

export function savePiketChecklist(dateISO: string, record: PiketChecklistRecord): void {
  try {
    localStorage.setItem(`${PIKET_STORAGE_PREFIX}:${dateISO}`, JSON.stringify(record))
  } catch {
    // ignore storage quota errors
  }
}

export function getPiketProgress(dateISO: string): { done: number; photos: number; total: number } {
  const rec = loadPiketChecklist(dateISO)
  const total = PIKET_CHECKLIST_ITEMS.length
  let done = 0
  let photos = 0
  for (const item of PIKET_CHECKLIST_ITEMS) {
    const st = rec[item.id]
    if (st?.checked) done++
    if (st?.photoUrl) photos++
  }
  return { done, photos, total }
}

async function compressImageToBlob(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file foto'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format gambar tidak valid'))
      img.onload = () => {
        const maxDim = 1280
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) return reject(new Error('Canvas tidak tersedia'))
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Gagal mengompres foto'))
            resolve({ blob, dataUrl })
          },
          'image/jpeg',
          0.8
        )
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

async function uploadPiketPhoto(dateISO: string, itemId: string, file: File): Promise<string> {
  const { blob, dataUrl } = await compressImageToBlob(file)
  const path = `piket/${dateISO}_${itemId}_${Date.now()}.jpg`
  try {
    const { data, error } = await supabase.storage
      .from('attendance-photos')
      .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
    if (!error && data?.path) {
      const { data: urlData } = supabase.storage.from('attendance-photos').getPublicUrl(data.path)
      if (urlData?.publicUrl) return urlData.publicUrl
    }
  } catch (err) {
    console.warn('[PiketChecklist] Fallback ke preview lokal:', err)
  }
  return dataUrl
}

interface PiketChecklistModalProps {
  day: DaySchedule
  allCrews: Crew[]
  onChangePic: (crewId: string) => void
  onChecklistUpdated: () => void
  onClose: () => void
}

export default function PiketChecklistModal({
  day,
  allCrews,
  onChangePic,
  onChecklistUpdated,
  onClose,
}: PiketChecklistModalProps) {
  const [record, setRecord] = useState<PiketChecklistRecord>(() => loadPiketChecklist(day.dateISO))
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; label: string } | null>(null)
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    setRecord(loadPiketChecklist(day.dateISO))
  }, [day.dateISO])

  const isHauseDay = day.dow === 0 || day.dow === 6
  const eligiblePool = allCrews.filter((c) => (isHauseDay ? isCafeCrewMember(c) : !isCafeCrewMember(c)))
  const currentPic = allCrews.find((c) => c.id === day.piketCrewId) ?? null

  const updateRecord = (next: PiketChecklistRecord) => {
    setRecord(next)
    savePiketChecklist(day.dateISO, next)
    onChecklistUpdated()
  }

  const toggleItem = (itemId: string) => {
    const prev = record[itemId] ?? { checked: false, photoUrl: null, updatedAt: null }
    updateRecord({
      ...record,
      [itemId]: {
        ...prev,
        checked: !prev.checked,
        updatedAt: new Date().toISOString(),
      },
    })
  }

  const handleFileChange = async (itemId: string, file: File | undefined) => {
    if (!file) return
    setUploadingId(itemId)
    try {
      const photoUrl = await uploadPiketPhoto(day.dateISO, itemId, file)
      updateRecord({
        ...record,
        [itemId]: {
          checked: true,
          photoUrl,
          updatedAt: new Date().toISOString(),
        },
      })
    } finally {
      setUploadingId(null)
    }
  }

  const removePhoto = (itemId: string) => {
    const prev = record[itemId]
    if (!prev) return
    updateRecord({
      ...record,
      [itemId]: {
        ...prev,
        photoUrl: null,
        updatedAt: new Date().toISOString(),
      },
    })
  }

  const doneCount = PIKET_CHECKLIST_ITEMS.filter((i) => record[i.id]?.checked).length
  const photoCount = PIKET_CHECKLIST_ITEMS.filter((i) => record[i.id]?.photoUrl).length
  const totalCount = PIKET_CHECKLIST_ITEMS.length
  const pct = Math.round((doneCount / totalCount) * 100)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(0,0,0,0.74)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 520,
          maxHeight: '90vh',
          background: 'var(--mera-surface)',
          border: '1px solid var(--mera-border-strong)',
          borderRadius: 18,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: 'var(--mera-shadow-xl)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 18px',
            borderBottom: '1px solid var(--mera-border)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'rgba(212, 155, 69, 0.18)',
                border: '1px solid rgba(212, 155, 69, 0.36)',
                color: 'var(--mera-gold)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={18} />
            </div>
            <div>
              <h4 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--mera-text-primary)', margin: 0 }}>
                Checklist Piket — {currentPic?.nama ?? 'Belum dipilih'}
              </h4>
              <p style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                {day.dayName}, {formatShortDateID(day.dateISO)} · {doneCount}/{totalCount} selesai · {photoCount} foto
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              border: 'none',
              background: 'var(--mera-surface-raised)',
              color: 'var(--mera-text-primary)',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* PIC Selector + Progress Bar */}
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--mera-surface-raised)',
            borderBottom: '1px solid var(--mera-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mera-text-secondary)' }}>
              PIC Piket Hari Ini
            </span>
            <select
              value={day.piketCrewId ?? ''}
              onChange={(e) => {
                if (e.target.value) onChangePic(e.target.value)
              }}
              style={{
                background: 'var(--mera-surface)',
                color: 'var(--mera-text-primary)',
                border: '1px solid var(--mera-border-strong)',
                borderRadius: 8,
                padding: '5px 10px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {eligiblePool.map((c) => {
                const isWorking = day.entries.some((e) => e.crewId === c.id)
                return (
                  <option key={c.id} value={c.id}>
                    {c.nama} {isWorking ? '(Masuk)' : '(Libur)'}
                  </option>
                )
              })}
            </select>
          </div>

          <div>
            <div style={{ height: 6, background: 'var(--mera-border)', borderRadius: 999, overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${pct}%`,
                  background: pct === 100 ? '#10B981' : 'var(--mera-accent)',
                  borderRadius: 999,
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
          </div>
        </div>

        {/* Checklist Items */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {PIKET_CHECKLIST_ITEMS.map((item) => {
            const st = record[item.id] ?? { checked: false, photoUrl: null, updatedAt: null }
            const isUploading = uploadingId === item.id

            return (
              <div
                key={item.id}
                style={{
                  background: st.checked ? 'rgba(16, 185, 129, 0.06)' : 'var(--mera-surface-raised)',
                  border: `1px solid ${st.checked ? 'rgba(16, 185, 129, 0.34)' : 'var(--mera-border)'}`,
                  borderRadius: 12,
                  padding: '11px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 9,
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      flex: 1,
                    }}
                  >
                    <span style={{ marginTop: 1, flexShrink: 0 }}>
                      {st.checked ? (
                        <CheckCircle2 size={18} color="#10B981" />
                      ) : (
                        <Circle size={18} color="var(--mera-text-tertiary)" />
                      )}
                    </span>
                    <div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: 'var(--mera-text-primary)',
                          textDecoration: st.checked ? 'line-through' : 'none',
                          opacity: st.checked ? 0.85 : 1,
                        }}
                      >
                        {item.label}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                        {item.desc}
                      </div>
                    </div>
                  </button>

                  {/* Upload Photo Button */}
                  <input
                    ref={(el) => {
                      fileInputsRef.current[item.id] = el
                    }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleFileChange(item.id, e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputsRef.current[item.id]?.click()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      fontSize: 11,
                      fontWeight: 700,
                      borderRadius: 8,
                      border: '1px solid var(--mera-border-strong)',
                      background: st.photoUrl ? 'var(--mera-surface)' : 'var(--mera-accent)',
                      color: st.photoUrl ? 'var(--mera-text-primary)' : '#FFF',
                      cursor: isUploading ? 'wait' : 'pointer',
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {st.photoUrl ? <Upload size={12} /> : <Camera size={12} />}
                    {isUploading ? 'Upload...' : st.photoUrl ? 'Ganti Foto' : 'Upload Foto'}
                  </button>
                </div>

                {/* Photo Thumbnail Preview */}
                {st.photoUrl && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingTop: 6,
                      borderTop: '1px solid var(--mera-border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto({ url: st.photoUrl!, label: item.label })}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        cursor: 'pointer',
                        color: 'var(--mera-text-secondary)',
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      <img
                        src={st.photoUrl}
                        alt={item.label}
                        style={{
                          width: 44,
                          height: 44,
                          objectFit: 'cover',
                          borderRadius: 8,
                          border: '1px solid var(--mera-border-strong)',
                        }}
                      />
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ImageIcon size={12} /> Lihat foto bukti
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => removePhoto(item.id)}
                      title="Hapus foto"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--mera-text-tertiary)',
                        cursor: 'pointer',
                        padding: 4,
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Fullscreen Photo Preview */}
      {previewPhoto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1300,
            background: 'rgba(0,0,0,0.9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            gap: 12,
          }}
          onClick={() => setPreviewPhoto(null)}
        >
          <div style={{ color: '#FFF', fontSize: 13, fontWeight: 700 }}>{previewPhoto.label}</div>
          <img
            src={previewPhoto.url}
            alt={previewPhoto.label}
            style={{ maxWidth: '92vw', maxHeight: '80vh', borderRadius: 12, objectFit: 'contain' }}
          />
        </div>
      )}
    </div>
  )
}
