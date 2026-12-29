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
    id: 'kamar_mandi',
    label: 'Kamar Mandi',
    desc: 'Bersihkan lantai & kloset, pastikan bersih dan tidak bau, cek tisu roll, sabun, serta trashbag',
  },
  {
    id: 'westafel',
    label: 'Westafel',
    desc: 'Bersihkan area wastafel & cermin dari bekas air/sabun, pastikan handwash tersedia dan kering rapi',
  },
  {
    id: 'tanaman',
    label: 'Merawat Tanaman (Indoor dan Outdoor)',
    desc: 'Siram tanaman indoor & outdoor secukupnya, ganti air dalam vas, buang daun kering/layu, dan rapikan posisi pot',
  },
  {
    id: 'kaca_all_area',
    label: 'Kaca All Area (Pintu, Jendela, Glassblock)',
    desc: 'Bersihkan kaca pintu masuk, jendela, dan glassblock dari sidik jari & debu menggunakan glass cleaner',
  },
  {
    id: 'teras_parkir',
    label: 'Teras dan Area Parkir',
    desc: 'Sapu dan bersihkan teras & parkiran dari sampah, daun, dan puntung rokok; rapikan meja/kursi teras',
  },
  {
    id: 'rak_tangga_bar',
    label: 'Rak (Tangga, Bar)',
    desc: 'Lap debu dan tata rapi seluruh display, properti, serta perlengkapan di rak area tangga dan bar',
  },
  {
    id: 'refill_pewangi',
    label: 'Refill Perlengkapan dan Pewangi',
    desc: 'Isi ulang tisu, sabun handwash, trashbag baru, cairan pembersih kaca, dan pastikan pewangi ruangan aktif',
  },
]

export interface PiketItemState {
  checked: boolean
  /** Multiple evidence photos per checklist item */
  photos?: string[]
  /** Legacy single-photo field for backwards compatibility */
  photoUrl?: string | null
  updatedAt: string | null
}

export function getItemPhotos(st?: PiketItemState): string[] {
  if (!st) return []
  if (Array.isArray(st.photos)) return st.photos
  return st.photoUrl ? [st.photoUrl] : []
}

export type PiketChecklistRecord = Record<string, PiketItemState>

const PIKET_STORAGE_PREFIX = 'mera_piket_checklist_v1'
const PIKET_DB_KEY_PREFIX = 'piket_checklist:'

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
  void syncPiketChecklistToDb(dateISO, record)
}

export async function syncPiketChecklistToDb(
  dateISO: string,
  record: PiketChecklistRecord
): Promise<void> {
  try {
    await (supabase.from('app_settings') as any).upsert(
      {
        key: `${PIKET_DB_KEY_PREFIX}${dateISO}`,
        value: record,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )
  } catch (err) {
    console.warn('[PiketChecklist] Gagal sinkron checklist ke Supabase:', err)
  }
}

/**
 * Fetches piket checklist & photos for a given WIB date from Supabase `app_settings`
 * AND discovers any photos uploaded in `attendance-photos/piket/` storage folder
 * so Owner Dashboard on any device always sees all crew piket photos.
 */
export async function fetchPiketChecklistFromDb(dateISO: string): Promise<PiketChecklistRecord> {
  const local = loadPiketChecklist(dateISO)
  let remote: PiketChecklistRecord = {}

  try {
    const { data, error } = await (supabase.from('app_settings') as any)
      .select('value')
      .eq('key', `${PIKET_DB_KEY_PREFIX}${dateISO}`)
      .maybeSingle()
    if (!error && data?.value && typeof data.value === 'object') {
      remote = data.value as PiketChecklistRecord
    }
  } catch (err) {
    console.warn('[PiketChecklist] Gagal membaca checklist dari Supabase:', err)
  }

  // Merge remote + local (remote takes precedence, combine unique photo URLs)
  const merged: PiketChecklistRecord = {}
  const allItemIds = new Set([
    ...PIKET_CHECKLIST_ITEMS.map((i) => i.id),
    ...Object.keys(local),
    ...Object.keys(remote),
  ])

  for (const id of allItemIds) {
    const l = local[id]
    const r = remote[id]
    if (!l && !r) continue
    const urls = Array.from(new Set([...getItemPhotos(r), ...getItemPhotos(l)]))
    merged[id] = {
      checked: Boolean(r?.checked ?? l?.checked ?? urls.length > 0),
      photos: urls,
      updatedAt: r?.updatedAt || l?.updatedAt || null,
    }
  }

  // Also scan Supabase Storage folder `piket/` for files matching `${dateISO}_`
  try {
    const { data: files, error: listErr } = await supabase.storage
      .from('attendance-photos')
      .list('piket', { search: dateISO, limit: 100, sortBy: { column: 'created_at', order: 'asc' } })

    if (!listErr && Array.isArray(files) && files.length > 0) {
      for (const f of files) {
        if (!f.name || !f.name.startsWith(`${dateISO}_`)) continue
        const matchedItem = PIKET_CHECKLIST_ITEMS.find((item) =>
          f.name.startsWith(`${dateISO}_${item.id}_`)
        )
        if (!matchedItem) continue
        const { data: urlData } = supabase.storage
          .from('attendance-photos')
          .getPublicUrl(`piket/${f.name}`)
        const pubUrl = urlData?.publicUrl
        if (!pubUrl) continue

        const existing = merged[matchedItem.id]
        const existingPhotos = getItemPhotos(existing)
        if (!existingPhotos.includes(pubUrl)) {
          merged[matchedItem.id] = {
            checked: existing?.checked ?? true,
            photos: [...existingPhotos, pubUrl],
            updatedAt: existing?.updatedAt || (f as any).created_at || null,
          }
        }
      }
    }
  } catch (err) {
    console.warn('[PiketChecklist] Gagal scan folder storage piket:', err)
  }

  try {
    localStorage.setItem(`${PIKET_STORAGE_PREFIX}:${dateISO}`, JSON.stringify(merged))
  } catch {
    // ignore storage quota errors
  }
  return merged
}

export function getPiketProgress(dateISO: string): { done: number; photos: number; total: number } {
  const rec = loadPiketChecklist(dateISO)
  const total = PIKET_CHECKLIST_ITEMS.length
  let done = 0
  let photos = 0
  for (const item of PIKET_CHECKLIST_ITEMS) {
    const st = rec[item.id]
    if (st?.checked) done++
    photos += getItemPhotos(st).length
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
  const cameraInputsRef = useRef<Record<string, HTMLInputElement | null>>({})
  const galleryInputsRef = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    let active = true
    setRecord(loadPiketChecklist(day.dateISO))
    void fetchPiketChecklistFromDb(day.dateISO).then((synced) => {
      if (active) {
        setRecord(synced)
        onChecklistUpdated()
      }
    })
    return () => {
      active = false
    }
  }, [day.dateISO])

  const isHauseDay = day.dow === 0 || day.dow === 6
  const unitPool = allCrews.filter((c) => (isHauseDay ? isCafeCrewMember(c) : !isCafeCrewMember(c)))
  const shiftByCrew = new Map(day.entries.map((e) => [e.crewId, e.shiftKey]))
  // PIC Piket wajib Shift 1 / Opening (bukan Shift 2)
  const shift1Only = unitPool.filter((c) => {
    const sk = shiftByCrew.get(c.id)
    if (!sk) return false
    if (isHauseDay) return sk === 'Cafe Shift 1' || sk === 'Méra Hause Full Time'
    if (day.dow === 5) return sk === 'Weekend Shift 1' || sk === 'Weekend Full Time'
    return sk === 'Weekday Full Time'
  })
  const eligiblePool = shift1Only.length > 0 ? shift1Only : unitPool
  const currentPic = allCrews.find((c) => c.id === day.piketCrewId) ?? null

  const updateRecord = (next: PiketChecklistRecord) => {
    setRecord(next)
    savePiketChecklist(day.dateISO, next)
    onChecklistUpdated()
  }

  const toggleItem = (itemId: string) => {
    const prev = record[itemId]
    const existingPhotos = getItemPhotos(prev)
    updateRecord({
      ...record,
      [itemId]: {
        checked: !(prev?.checked ?? false),
        photos: existingPhotos,
        updatedAt: new Date().toISOString(),
      },
    })
  }

  const handleFilesChange = async (itemId: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const files = Array.from(fileList)
    setUploadingId(itemId)
    try {
      const uploadedUrls: string[] = []
      for (const file of files) {
        const url = await uploadPiketPhoto(day.dateISO, itemId, file)
        uploadedUrls.push(url)
      }
      const prevPhotos = getItemPhotos(record[itemId])
      updateRecord({
        ...record,
        [itemId]: {
          checked: true,
          photos: [...prevPhotos, ...uploadedUrls],
          updatedAt: new Date().toISOString(),
        },
      })
    } finally {
      setUploadingId(null)
    }
  }

  const removePhotoAt = (itemId: string, photoIdx: number) => {
    const prev = record[itemId]
    if (!prev) return
    const nextPhotos = getItemPhotos(prev).filter((_, idx) => idx !== photoIdx)
    updateRecord({
      ...record,
      [itemId]: {
        checked: prev.checked,
        photos: nextPhotos,
        updatedAt: new Date().toISOString(),
      },
    })
  }

  const doneCount = PIKET_CHECKLIST_ITEMS.filter((i) => record[i.id]?.checked).length
  const photoCount = PIKET_CHECKLIST_ITEMS.reduce((sum, i) => sum + getItemPhotos(record[i.id]).length, 0)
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
          {PIKET_CHECKLIST_ITEMS.map((item, idx) => {
            const st = record[item.id]
            const isChecked = st?.checked ?? false
            const photos = getItemPhotos(st)
            const isUploading = uploadingId === item.id

            return (
              <div
                key={item.id}
                style={{
                  background: isChecked ? 'rgba(16, 185, 129, 0.06)' : 'var(--mera-surface-raised)',
                  border: `1px solid ${isChecked ? 'rgba(16, 185, 129, 0.34)' : 'var(--mera-border)'}`,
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
                      {isChecked ? (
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
                          textDecoration: isChecked ? 'line-through' : 'none',
                          opacity: isChecked ? 0.85 : 1,
                        }}
                      >
                        {idx + 1}. {item.label}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                        {item.desc}
                      </div>
                    </div>
                  </button>

                  {/* Hidden File Inputs: Direct Camera + Multi-select Gallery */}
                  <input
                    ref={(el) => {
                      cameraInputsRef.current[item.id] = el
                    }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleFilesChange(item.id, e.target.files)
                      e.target.value = ''
                    }}
                  />
                  <input
                    ref={(el) => {
                      galleryInputsRef.current[item.id] = el
                    }}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleFilesChange(item.id, e.target.files)
                      e.target.value = ''
                    }}
                  />
                </div>

                {/* Action Row: Foto Langsung (Kamera) or Pilih dari Galeri (multi-photo) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, paddingLeft: 27, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => cameraInputsRef.current[item.id]?.click()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      borderRadius: 8,
                      border: 'none',
                      background: photos.length > 0 ? 'var(--mera-surface)' : 'var(--mera-accent)',
                      color: photos.length > 0 ? 'var(--mera-text-primary)' : '#FFF',
                      cursor: isUploading ? 'wait' : 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Camera size={12.5} />
                    {isUploading ? 'Mengunggah...' : photos.length > 0 ? '+ Foto Langsung' : 'Foto Langsung'}
                  </button>

                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => galleryInputsRef.current[item.id]?.click()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 600,
                      borderRadius: 8,
                      border: '1px solid var(--mera-border-strong)',
                      background: 'var(--mera-surface)',
                      color: 'var(--mera-text-primary)',
                      cursor: isUploading ? 'wait' : 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Upload size={12.5} />
                    {photos.length > 0 ? '+ Galeri' : 'Galeri'}
                  </button>

                  {photos.length > 0 && (
                    <span style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <ImageIcon size={12} /> {photos.length} foto
                    </span>
                  )}
                </div>

                {/* Multi-Photo Thumbnail Grid */}
                {photos.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      paddingTop: 8,
                      paddingLeft: 27,
                      borderTop: '1px solid var(--mera-border)',
                    }}
                  >
                    {photos.map((url, pIdx) => (
                      <div key={`${item.id}-${pIdx}`} style={{ position: 'relative', width: 56, height: 56 }}>
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ url, label: `${item.label} (${pIdx + 1}/${photos.length})` })}
                          style={{
                            width: '100%',
                            height: '100%',
                            padding: 0,
                            border: '1px solid var(--mera-border-strong)',
                            borderRadius: 9,
                            overflow: 'hidden',
                            background: 'transparent',
                            cursor: 'pointer',
                            display: 'block',
                          }}
                        >
                          <img
                            src={url}
                            alt={`${item.label} ${pIdx + 1}`}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhotoAt(item.id, pIdx)}
                          title="Hapus foto ini"
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -6,
                            width: 19,
                            height: 19,
                            borderRadius: '50%',
                            border: '1px solid var(--mera-border-strong)',
                            background: 'var(--mera-surface)',
                            color: 'var(--mera-text-primary)',
                            display: 'grid',
                            placeItems: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    ))}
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
