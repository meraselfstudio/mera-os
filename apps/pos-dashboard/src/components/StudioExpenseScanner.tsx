import React, { useRef, useState } from 'react'
import { Camera, Check, Image as ImageIcon, Loader2, X } from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Expense } from '@mera/supabase'

const supabase = createPOSClient()

const STUDIO_CATEGORIES = [
  'Operasional',
  'Perlengkapan',
  'Maintenance',
  'Marketing',
  'Lainnya',
] as const

type StudioCategory = (typeof STUDIO_CATEGORIES)[number]

interface ScannedStudioItem {
  id: string
  name: string
  amount: number
  category: StudioCategory
  selected: boolean
}

interface StudioExpenseScannerProps {
  defaultDate: string
  onSaved: (inserted: Expense[]) => void
}

function fmtRp(n: number) {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

async function fileToResizedBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const maxDim = 1400
        let w = img.naturalWidth || img.width
        let h = img.naturalHeight || img.height
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h)
          w = Math.round(w * scale)
          h = Math.round(h * scale)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas unavailable')
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
        URL.revokeObjectURL(url)
        resolve({ base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' })
      } catch (e) {
        URL.revokeObjectURL(url)
        reject(e)
      }
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

export const StudioExpenseScanner: React.FC<StudioExpenseScannerProps> = ({
  defaultDate,
  onSaved,
}) => {
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  const [scanning, setScanning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [merchant, setMerchant] = useState('')
  const [tanggal, setTanggal] = useState(defaultDate)
  const [metode, setMetode] = useState<'CASH' | 'QRIS'>('CASH')
  const [mode, setMode] = useState<'items' | 'total'>('items')
  const [items, setItems] = useState<ScannedStudioItem[]>([])
  const [totalAmount, setTotalAmount] = useState('')
  const [totalCat, setTotalCat] = useState<StudioCategory>('Operasional')

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setMerchant('')
    setItems([])
    setTotalAmount('')
    setErrorMsg(null)
    if (camRef.current) camRef.current.value = ''
    if (galRef.current) galRef.current.value = ''
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(URL.createObjectURL(file))
    setScanning(true)
    setErrorMsg(null)
    setTanggal(defaultDate)

    try {
      const { base64, mimeType } = await fileToResizedBase64(file)
      const res = await fetch('/api/hause-receipt-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          categories: [...STUDIO_CATEGORIES],
          context:
            'studio foto (Méra Self Studio — perlengkapan cetak/kertas foto/tinta/properti/lighting/operasional/maintenance/marketing)',
        }),
      })
      const data = await res.json()
      if (!data?.ok) {
        throw new Error(data?.reason || 'Gagal membaca struk, coba foto ulang lebih jelas')
      }

      setMerchant(data.merchant || 'Struk Belanja')
      if (data.date) setTanggal(data.date)
      setMetode(data.payment_method === 'QRIS' ? 'QRIS' : 'CASH')

      const now = Date.now()
      const parsedItems: ScannedStudioItem[] = (data.items || []).map((it: any, idx: number) => ({
        id: `st-${idx}-${now}`,
        name: String(it.name || '').trim(),
        amount: Math.round(Number(it.amount) || 0),
        category: STUDIO_CATEGORIES.includes(it.category) ? it.category : 'Operasional',
        selected: true,
      }))

      setItems(parsedItems)
      const sum = parsedItems.reduce((s, i) => s + i.amount, 0)
      setTotalAmount(String(data.total || sum || ''))
      setTotalCat(parsedItems[0]?.category || 'Operasional')
      setMode(parsedItems.length > 0 ? 'items' : 'total')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal scan struk')
    } finally {
      setScanning(false)
    }
  }

  const handleSave = async () => {
    const payloads =
      mode === 'items'
        ? items
            .filter((i) => i.selected && i.name.trim() && i.amount > 0)
            .map((i) => ({
              tanggal,
              keterangan: i.name.trim(),
              kategori: i.category,
              metode_bayar: metode,
              jumlah: i.amount,
            }))
        : [
            {
              tanggal,
              keterangan: (merchant || 'Pengeluaran Studio').trim(),
              kategori: totalCat,
              metode_bayar: metode,
              jumlah: parseInt(totalAmount.replace(/\D/g, ''), 10) || 0,
            },
          ].filter((p) => p.jumlah > 0)

    if (payloads.length === 0) {
      setErrorMsg('Pilih minimal 1 item dengan nominal > 0')
      return
    }

    setSaving(true)
    setErrorMsg(null)
    try {
      const { data, error } = await supabase
        .from('expenses')
        .insert(payloads as never)
        .select('*')
      if (error) throw error
      onSaved((data ?? []) as Expense[])
      reset()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan pengeluaran')
    } finally {
      setSaving(false)
    }
  }

  const selectedCount = items.filter((i) => i.selected && i.amount > 0).length
  const selectedSum = items
    .filter((i) => i.selected && i.amount > 0)
    .reduce((s, i) => s + i.amount, 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={galRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
        <button
          type="button"
          disabled={scanning}
          onClick={() => camRef.current?.click()}
          style={{
            border: '1px solid var(--mera-border-strong)',
            borderRadius: 10,
            padding: '8px 12px',
            background: 'var(--mera-surface-raised)',
            color: 'var(--mera-text-primary)',
            fontSize: 12,
            fontWeight: 700,
            cursor: scanning ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {scanning ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
          <span>{scanning ? 'Membaca struk…' : 'Foto Struk / Nota'}</span>
        </button>

        <button
          type="button"
          disabled={scanning}
          onClick={() => galRef.current?.click()}
          style={{
            border: '1px solid var(--mera-border)',
            borderRadius: 10,
            padding: '8px 11px',
            background: 'var(--mera-surface-raised)',
            color: 'var(--mera-text-secondary)',
            fontSize: 12,
            fontWeight: 600,
            cursor: scanning ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <ImageIcon size={13} />
          <span>Galeri</span>
        </button>
      </div>

      {errorMsg && (
        <div
          style={{
            fontSize: 11,
            color: '#ef4444',
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.25)',
            borderRadius: 9,
            padding: '7px 10px',
          }}
        >
          {errorMsg}
        </div>
      )}

      {(previewUrl || items.length > 0) && !scanning && (
        <div
          style={{
            background: 'var(--mera-surface-raised)',
            border: '1px solid var(--mera-border-strong)',
            borderRadius: 12,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
              {merchant || 'Hasil Scan Struk'}
            </span>
            <button
              type="button"
              onClick={reset}
              style={{ border: 'none', background: 'transparent', color: 'var(--mera-text-tertiary)', cursor: 'pointer', padding: 2 }}
            >
              <X size={15} />
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              style={{
                background: 'var(--mera-surface)',
                border: '1px solid var(--mera-border)',
                borderRadius: 8,
                padding: '5px 8px',
                fontSize: 11,
                color: 'var(--mera-text-primary)',
              }}
            />
            <div style={{ display: 'flex', gap: 4 }}>
              {(['CASH', 'QRIS'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetode(m)}
                  style={{
                    border: `1px solid ${metode === m ? (m === 'CASH' ? '#10B981' : '#3B82F6') : 'var(--mera-border)'}`,
                    borderRadius: 8,
                    padding: '5px 9px',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background:
                      metode === m
                        ? m === 'CASH'
                          ? 'rgba(16,185,129,0.16)'
                          : 'rgba(59,130,246,0.16)'
                        : 'var(--mera-surface)',
                    color:
                      metode === m
                        ? m === 'CASH'
                          ? '#10B981'
                          : '#3B82F6'
                        : 'var(--mera-text-secondary)',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            {items.length > 0 && (
              <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
                {(
                  [
                    { id: 'items', label: `Per Item (${items.length})` },
                    { id: 'total', label: 'Total' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMode(t.id)}
                    style={{
                      border: '1px solid var(--mera-border)',
                      borderRadius: 8,
                      padding: '4px 8px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: mode === t.id ? 'var(--mera-accent)' : 'var(--mera-surface)',
                      color: mode === t.id ? '#fff' : 'var(--mera-text-secondary)',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {mode === 'items' && items.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {items.map((it) => (
                <div
                  key={it.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '7px 8px',
                    borderRadius: 9,
                    background: 'var(--mera-surface)',
                    border: '1px solid var(--mera-border)',
                    opacity: it.selected ? 1 : 0.45,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={it.selected}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === it.id ? { ...x, selected: e.target.checked } : x))
                        )
                      }
                    />
                    <input
                      type="text"
                      value={it.name}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--mera-text-primary)',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    />
                    <input
                      type="number"
                      value={it.amount}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) =>
                            x.id === it.id ? { ...x, amount: parseInt(e.target.value, 10) || 0 } : x
                          )
                        )
                      }
                      style={{
                        width: 84,
                        textAlign: 'right',
                        background: 'var(--mera-surface-raised)',
                        border: '1px solid var(--mera-border)',
                        borderRadius: 6,
                        padding: '3px 6px',
                        color: '#D97706',
                        fontSize: 11.5,
                        fontWeight: 800,
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <select
                      value={it.category}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) =>
                            x.id === it.id ? { ...x, category: e.target.value as StudioCategory } : x
                          )
                        )
                      }
                      style={{
                        background: 'var(--mera-surface-raised)',
                        border: '1px solid var(--mera-border)',
                        borderRadius: 6,
                        padding: '2px 6px',
                        fontSize: 10.5,
                        color: 'var(--mera-text-secondary)',
                      }}
                    >
                      {STUDIO_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Keterangan"
                style={{
                  flex: 2,
                  minWidth: 120,
                  background: 'var(--mera-surface)',
                  border: '1px solid var(--mera-border)',
                  borderRadius: 8,
                  padding: '6px 8px',
                  fontSize: 12,
                  color: 'var(--mera-text-primary)',
                }}
              />
              <input
                type="number"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="Nominal"
                style={{
                  flex: 1,
                  minWidth: 86,
                  background: 'var(--mera-surface)',
                  border: '1px solid var(--mera-border)',
                  borderRadius: 8,
                  padding: '6px 8px',
                  fontSize: 12,
                  color: 'var(--mera-text-primary)',
                }}
              />
              <select
                value={totalCat}
                onChange={(e) => setTotalCat(e.target.value as StudioCategory)}
                style={{
                  background: 'var(--mera-surface)',
                  border: '1px solid var(--mera-border)',
                  borderRadius: 8,
                  padding: '6px 8px',
                  fontSize: 11.5,
                  color: 'var(--mera-text-primary)',
                }}
              >
                {STUDIO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            style={{
              border: 'none',
              borderRadius: 9,
              padding: '9px 12px',
              background: 'var(--mera-accent)',
              color: '#fff',
              fontSize: 12,
              fontWeight: 700,
              cursor: saving ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Check size={14} />
            <span>
              {saving
                ? 'Menyimpan…'
                : mode === 'items'
                ? `Simpan ${selectedCount} Item (${fmtRp(selectedSum)})`
                : `Simpan (${fmtRp(parseInt(totalAmount.replace(/\D/g, ''), 10) || 0)})`}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
