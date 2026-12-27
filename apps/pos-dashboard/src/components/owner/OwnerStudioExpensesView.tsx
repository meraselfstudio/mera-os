import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import { scanReceiptImage, type OcrReceiptResult } from '../cafe/receiptOcr'
import { isCafeExpenseRow } from './ownerUtils'
import '../cafe/cafePos.css'

const supabase = createPOSClient()

const STUDIO_EXPENSE_CATEGORIES = [
  'Operasional',
  'Perlengkapan',
  'Maintenance',
  'Marketing',
  'Lainnya',
] as const

type StudioExpenseCategory = (typeof STUDIO_EXPENSE_CATEGORIES)[number]

interface ExpenseRow {
  id: string
  tanggal: string
  kategori: string
  keterangan: string
  jumlah: number
  metode_bayar?: 'CASH' | 'QRIS' | string
  created_at?: string
}

interface StudioOcrItem {
  id: string
  name: string
  amount: number
  category: StudioExpenseCategory
  selected: boolean
}

function getWibToday(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

function mapToStudioCategory(name: string, rawCat?: string): StudioExpenseCategory {
  const s = `${name} ${rawCat || ''}`.toLowerCase()
  if (/kertas|tinta|frame|bingkai|tripod|lampu|backdrop|properti|baterai|sd\s*card|kabel|adapter|kamera|lensa|equipment|perlengkapan/.test(s)) {
    return 'Perlengkapan'
  }
  if (/service|servis|perbaikan|tukang|ac\b|cat\b|bohlam|maintenance|renovasi|bersih/.test(s)) {
    return 'Maintenance'
  }
  if (/iklan|ads|meta|instagram|tiktok|endorse|brosur|banner|spanduk|stiker|promo|marketing/.test(s)) {
    return 'Marketing'
  }
  if (/listrik|pln|air|pdam|wifi|internet|sewa|parkir|bensin|galon|tisu|sabun|operasional|token|plastik|lakban/.test(s)) {
    return 'Operasional'
  }
  return 'Operasional'
}

export const OwnerStudioExpensesView: React.FC = () => {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Manual form state
  const [tanggal, setTanggal] = useState(() => getWibToday())
  const [kategori, setKategori] = useState<StudioExpenseCategory>('Operasional')
  const [keterangan, setKeterangan] = useState('')
  const [jumlahInput, setJumlahInput] = useState('')
  const [metode, setMetode] = useState<'CASH' | 'QRIS'>('CASH')

  // OCR state
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const [ocrScanning, setOcrScanning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null)
  const [ocrResult, setOcrResult] = useState<OcrReceiptResult | null>(null)
  const [ocrItems, setOcrItems] = useState<StudioOcrItem[]>([])
  const [ocrMode, setOcrMode] = useState<'items' | 'total'>('items')

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2800)
  }

  const loadExpenses = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await (supabase.from('expenses') as any)
        .select('*')
        .order('tanggal', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(120)
      if (error) throw error
      const studioOnly = ((data || []) as ExpenseRow[]).filter((e) => !isCafeExpenseRow(e)).slice(0, 80)
      setExpenses(studioOnly)
    } catch (e: any) {
      showToast(`Gagal memuat: ${e?.message || 'error'}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadExpenses()
  }, [loadExpenses])

  const todayKey = getWibToday()
  const todayTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.tanggal === todayKey)
        .reduce((s, e) => s + (Number(e.jumlah) || 0), 0),
    [expenses, todayKey]
  )

  const handleReceiptFile = async (file?: File | null) => {
    if (!file) return
    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl)
    const preview = URL.createObjectURL(file)
    setOcrPreviewUrl(preview)
    setOcrScanning(true)
    setOcrProgress(5)
    setOcrResult(null)
    setOcrItems([])

    try {
      const res = await scanReceiptImage(file, (pct) => setOcrProgress(pct))
      setOcrResult(res)
      const mappedItems: StudioOcrItem[] = res.items.map((it) => ({
        id: it.id,
        name: it.name,
        amount: it.amount,
        category: mapToStudioCategory(it.name, it.category),
        selected: it.selected,
      }))
      setOcrItems(mappedItems)
      if (res.date) setTanggal(res.date)
      if (res.paymentMethod) setMetode(res.paymentMethod)
      if (mappedItems.length > 0) {
        setOcrMode('items')
      } else {
        setOcrMode('total')
        if (res.merchant) setKeterangan(res.merchant)
        if (res.total > 0) setJumlahInput(String(res.total))
      }
    } catch (err: any) {
      showToast(`Gagal scan struk: ${err?.message || 'coba foto ulang lebih jelas'}`)
    } finally {
      setOcrScanning(false)
    }
  }

  const clearOcr = () => {
    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl)
    setOcrPreviewUrl(null)
    setOcrResult(null)
    setOcrItems([])
    setOcrProgress(0)
    if (cameraInputRef.current) cameraInputRef.current.value = ''
    if (galleryInputRef.current) galleryInputRef.current.value = ''
  }

  const handleSaveOcrItems = async () => {
    const chosen = ocrItems.filter((i) => i.selected && i.name.trim() && i.amount > 0)
    if (chosen.length === 0) {
      showToast('Pilih minimal 1 item struk')
      return
    }
    setSaving(true)
    try {
      const payloads = chosen.map((it) => ({
        tanggal,
        kategori: it.category,
        keterangan: it.name.trim(),
        jumlah: it.amount,
        metode_bayar: metode,
      }))
      const { data, error } = await (supabase.from('expenses') as any)
        .insert(payloads)
        .select()
      if (error) throw error

      setExpenses((prev) => [...((data || []) as ExpenseRow[]), ...prev])
      const sum = chosen.reduce((s, i) => s + i.amount, 0)
      clearOcr()
      showToast(`${chosen.length} item struk (${fmtRp(sum)}) tersimpan`)
    } catch (err: any) {
      showToast(`Gagal menyimpan: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = parseInt(jumlahInput.replace(/\D/g, ''), 10) || 0
    if (!keterangan.trim() || amount <= 0) {
      showToast('Isi keterangan dan nominal > 0')
      return
    }

    setSaving(true)
    try {
      const payload = {
        tanggal,
        kategori,
        keterangan: keterangan.trim(),
        jumlah: amount,
        metode_bayar: metode,
      }
      const { data, error } = await (supabase.from('expenses') as any)
        .insert(payload)
        .select()
        .single()
      if (error) throw error

      setExpenses((prev) => [data as ExpenseRow, ...prev])
      setKeterangan('')
      setJumlahInput('')
      clearOcr()
      showToast(`Expenses Studio ${fmtRp(amount)} tersimpan`)
    } catch (err: any) {
      showToast(`Gagal menyimpan: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Hapus catatan expenses studio ini?')) return
    try {
      const { error } = await (supabase.from('expenses') as any).delete().eq('id', id)
      if (error) throw error
      setExpenses((prev) => prev.filter((x) => x.id !== id))
      showToast('Expenses dihapus')
    } catch (err: any) {
      showToast(`Gagal menghapus: ${err?.message || 'error'}`)
    }
  }

  const selectedOcrCount = ocrItems.filter((i) => i.selected && i.amount > 0).length
  const selectedOcrSum = ocrItems
    .filter((i) => i.selected && i.amount > 0)
    .reduce((s, i) => s + i.amount, 0)

  return (
    <div style={{ padding: '14px 12px 104px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '680px', margin: '0 auto', width: '100%' }}>
      {toast && (
        <div
          style={{
            position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
            background: '#261815', color: '#FAF6F0', border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, zIndex: 9999,
          }}
        >
          {toast}
        </div>
      )}

      {/* Hidden File Inputs for Camera & Gallery OCR */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => handleReceiptFile(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => handleReceiptFile(e.target.files?.[0])}
      />

      {/* Quick OCR Scan Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
        <button
          type="button"
          disabled={ocrScanning}
          onClick={() => cameraInputRef.current?.click()}
          className="hause-btn-primary"
          style={{ padding: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
        >
          {ocrScanning ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
          <span>{ocrScanning ? `Scan ${ocrProgress}%...` : 'Foto Struk (OCR)'}</span>
        </button>

        <button
          type="button"
          disabled={ocrScanning}
          onClick={() => galleryInputRef.current?.click()}
          className="hause-btn-secondary"
          style={{ padding: '12px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          <ImageIcon size={15} />
          <span>Dari Galeri</span>
        </button>
      </div>

      {/* OCR Scanning Progress / Review Card */}
      {(ocrScanning || ocrResult) && (
        <div className="hause-card" style={{ padding: '13px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'var(--hause-maroon)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
              {ocrScanning ? `Membaca struk (${ocrProgress}%)...` : `Hasil Scan: ${ocrResult?.merchant || 'Struk'}`}
            </span>
            <button
              type="button"
              onClick={clearOcr}
              style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer', padding: '2px' }}
            >
              <X size={16} />
            </button>
          </div>

          {ocrScanning && (
            <div style={{ height: '6px', borderRadius: '999px', background: 'var(--hause-surface-soft)', overflow: 'hidden' }}>
              <div style={{ width: `${ocrProgress}%`, height: '100%', background: 'var(--hause-maroon)', transition: 'width 0.2s ease' }} />
            </div>
          )}

          {ocrPreviewUrl && (
            <img
              src={ocrPreviewUrl}
              alt="Struk"
              style={{ width: '100%', maxHeight: '150px', objectFit: 'contain', borderRadius: '10px', background: 'var(--hause-surface-soft)' }}
            />
          )}

          {!ocrScanning && ocrResult && (
            <>
              {ocrItems.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
                  <button
                    type="button"
                    onClick={() => setOcrMode('items')}
                    style={{
                      padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                      background: ocrMode === 'items' ? 'var(--hause-maroon)' : 'transparent',
                      color: ocrMode === 'items' ? '#fff' : 'var(--hause-ink-muted)',
                    }}
                  >
                    Per Item ({ocrItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOcrMode('total')
                      setKeterangan(ocrResult.merchant)
                      if (ocrResult.total > 0) setJumlahInput(String(ocrResult.total))
                    }}
                    style={{
                      padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                      background: ocrMode === 'total' ? 'var(--hause-maroon)' : 'transparent',
                      color: ocrMode === 'total' ? '#fff' : 'var(--hause-ink-muted)',
                    }}
                  >
                    Total ({fmtRp(ocrResult.total)})
                  </button>
                </div>
              )}

              {ocrMode === 'items' && ocrItems.length > 0 && (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {ocrItems.map((it) => (
                      <div
                        key={it.id}
                        style={{
                          padding: '8px', borderRadius: '10px',
                          background: 'var(--hause-surface-elevated)', border: '1px solid var(--hause-border)',
                          display: 'flex', flexDirection: 'column', gap: '6px', opacity: it.selected ? 1 : 0.45,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <button
                            type="button"
                            onClick={() =>
                              setOcrItems((prev) =>
                                prev.map((x) => (x.id === it.id ? { ...x, selected: !x.selected } : x))
                              )
                            }
                            style={{
                              width: '20px', height: '20px', borderRadius: '6px', flexShrink: 0, cursor: 'pointer',
                              border: it.selected ? 'none' : '1.5px solid var(--hause-border-strong)',
                              background: it.selected ? 'var(--hause-maroon)' : 'transparent',
                              color: '#fff', display: 'grid', placeItems: 'center',
                            }}
                          >
                            {it.selected && <Check size={12} strokeWidth={3} />}
                          </button>

                          <input
                            value={it.name}
                            onChange={(e) =>
                              setOcrItems((prev) =>
                                prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x))
                              )
                            }
                            className="hause-input"
                            style={{ flex: 1, padding: '6px 8px', fontSize: '12.5px', fontWeight: 700 }}
                          />

                          <input
                            type="number"
                            inputMode="numeric"
                            value={it.amount}
                            onChange={(e) =>
                              setOcrItems((prev) =>
                                prev.map((x) => (x.id === it.id ? { ...x, amount: Number(e.target.value) || 0 } : x))
                              )
                            }
                            className="hause-input"
                            style={{ width: '92px', padding: '6px 8px', fontSize: '12.5px', fontWeight: 800, textAlign: 'right' }}
                          />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: '27px' }}>
                          <select
                            value={it.category}
                            onChange={(e) =>
                              setOcrItems((prev) =>
                                prev.map((x) => (x.id === it.id ? { ...x, category: e.target.value as StudioExpenseCategory } : x))
                              )
                            }
                            className="hause-input"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: '11px', fontWeight: 600 }}
                          >
                            {STUDIO_EXPENSE_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Payment Method for OCR Batch */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setMetode('CASH')}
                      style={{
                        padding: '8px', borderRadius: '9px', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                        border: metode === 'CASH' ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                        background: metode === 'CASH' ? 'var(--hause-maroon)' : 'var(--hause-surface-soft)',
                        color: metode === 'CASH' ? '#fff' : 'var(--hause-ink-muted)',
                      }}
                    >
                      Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetode('QRIS')}
                      style={{
                        padding: '8px', borderRadius: '9px', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                        border: metode === 'QRIS' ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                        background: metode === 'QRIS' ? 'var(--hause-maroon)' : 'var(--hause-surface-soft)',
                        color: metode === 'QRIS' ? '#fff' : 'var(--hause-ink-muted)',
                      }}
                    >
                      TF / QRIS
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={saving || selectedOcrCount === 0}
                    onClick={handleSaveOcrItems}
                    className="hause-btn-primary"
                    style={{ padding: '12px', fontSize: '13.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <CheckCircle2 size={15} />
                    <span>Simpan {selectedOcrCount} Item ({fmtRp(selectedOcrSum)})</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Manual Input Form Card */}
      <form onSubmit={handleSubmit} className="hause-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>Input Expenses Studio</span>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--hause-danger)' }} className="hause-num">
            Hari ini: {fmtRp(todayTotal)}
          </span>
        </div>

        {/* 5 Studio Categories */}
        <div className="hause-cat-strip">
          {STUDIO_EXPENSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setKategori(cat)}
              className={`hause-cat-pill${kategori === cat ? ' is-active' : ''}`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          value={keterangan}
          onChange={(e) => setKeterangan(e.target.value)}
          placeholder="Item / keterangan..."
          className="hause-input"
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '8px' }}>
          <input
            type="number"
            inputMode="numeric"
            value={jumlahInput}
            onChange={(e) => setJumlahInput(e.target.value.replace(/\D/g, ''))}
            placeholder="Nominal (Rp)"
            className="hause-input"
            style={{ fontSize: '16px', fontWeight: 800 }}
          />
          <input
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className="hause-input"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setMetode('CASH')}
            style={{
              padding: '9px', borderRadius: '10px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              border: metode === 'CASH' ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
              background: metode === 'CASH' ? 'var(--hause-maroon)' : 'var(--hause-surface-soft)',
              color: metode === 'CASH' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <Banknote size={15} /> Cash
          </button>
          <button
            type="button"
            onClick={() => setMetode('QRIS')}
            style={{
              padding: '9px', borderRadius: '10px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              border: metode === 'QRIS' ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
              background: metode === 'QRIS' ? 'var(--hause-maroon)' : 'var(--hause-surface-soft)',
              color: metode === 'QRIS' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <QrCode size={15} /> TF / QRIS
          </button>
        </div>

        <button
          type="submit"
          disabled={saving || !keterangan.trim() || !jumlahInput}
          className="hause-btn-primary"
          style={{ padding: '12px', fontSize: '13.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          {saving ? <CheckCircle2 size={15} /> : <Plus size={15} />}
          <span>{saving ? 'Menyimpan...' : 'Simpan Expenses'}</span>
        </button>
      </form>

      {/* Expense History */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
        <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--hause-ink-muted)' }}>
          Riwayat ({expenses.length})
        </span>
        <button type="button" onClick={loadExpenses} className="hause-icon-pill" title="Refresh">
          <RefreshCw size={13} />
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '32px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
          Memuat...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {expenses.map((exp) => (
            <div key={exp.id} className="hause-menu-row" style={{ cursor: 'default' }}>
              <div className="hause-menu-row-left">
                <div className="hause-menu-name">
                  {exp.keterangan || exp.kategori}
                </div>
                <div className="hause-menu-row-meta">
                  <span className="hause-menu-sku">{exp.kategori || 'Operasional'}</span>
                  <span className="hause-menu-sku">{exp.metode_bayar === 'QRIS' ? 'TF' : exp.metode_bayar || 'Cash'}</span>
                  <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>{exp.tanggal}</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-danger)' }} className="hause-num">
                  -{fmtRp(exp.jumlah)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(exp.id)}
                  style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-soft)', cursor: 'pointer', padding: '4px' }}
                  title="Hapus"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
          {expenses.length === 0 && (
            <div style={{ textAlign: 'center', padding: '36px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
              Belum ada expenses studio.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
