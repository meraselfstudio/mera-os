import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  Image as ImageIcon,
  Loader2,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import { HAUSE_MASTER_INGREDIENTS } from './hauseRecipesData'
import { analyzeStockPhoto, type AiDetectedStockItem } from './stockPhotoAi'
import './cafePos.css'

const supabase = createPOSClient()

interface CafeIngredientRow {
  id: string
  code: string | null
  name: string
  category: string
  unit: string
  current_stock: number
  minimum_stock: number
  cost_per_unit: number
  is_active: boolean
  updated_at?: string
}

interface CafeStockMutationRow {
  id: string
  ingredient_id: string
  ingredient_name: string | null
  type: 'SALE' | 'RESTOCK' | 'OPNAME' | 'WASTE' | 'CANCEL_RESTORE' | string
  quantity: number
  previous_stock: number
  final_stock: number
  reference_id: string | null
  notes: string | null
  created_by: string | null
  created_at: string
}

interface CafeStockOpnameViewProps {
  staffName?: string
  role?: 'owner' | 'crew' | null
}

type OpnameTab = 'stock' | 'history' | 'po'
type StationFilter = 'ALL' | 'LOW' | 'BAR' | 'KITCHEN' | 'CAKE'
type ActionMode = 'OPNAME' | 'RESTOCK' | 'WASTE'

const masterById = new Map(HAUSE_MASTER_INGREDIENTS.map((m) => [m.id, m]))

function getStation(ing: CafeIngredientRow): 'BAR' | 'KITCHEN' | 'CAKE' {
  const cat = (ing.category || '').toUpperCase()
  const code = (ing.code || '').toUpperCase()
  if (cat.includes('KITCHEN') || code.startsWith('KIT-')) return 'KITCHEN'
  if (cat.includes('CAKE') || code.startsWith('CAK-')) return 'CAKE'
  return 'BAR'
}

function fmtNum(n: number): string {
  const r = Math.round((Number(n) || 0) * 100) / 100
  return r.toLocaleString('id-ID')
}

function fmtWibDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export const CafeStockOpnameView: React.FC<CafeStockOpnameViewProps> = ({
  staffName = 'Kru Méra Hause',
}) => {
  const [tab, setTab] = useState<OpnameTab>('stock')
  const [ingredients, setIngredients] = useState<CafeIngredientRow[]>([])
  const [mutations, setMutations] = useState<CafeStockMutationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [stationFilter, setStationFilter] = useState<StationFilter>('ALL')
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({})
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('ALL')

  const [bulkMode, setBulkMode] = useState(false)
  const [bulkInputs, setBulkInputs] = useState<Record<string, string>>({})

  // AI Photo Stock Input state
  const aiCameraRef = useRef<HTMLInputElement>(null)
  const aiGalleryRef = useRef<HTMLInputElement>(null)
  const [aiScanning, setAiScanning] = useState(false)
  const [aiProgress, setAiProgress] = useState(0)
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null)
  const [aiEngine, setAiEngine] = useState<'gemini' | 'ocr' | null>(null)
  const [aiSummary, setAiSummary] = useState<string | null>(null)
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null)
  const [aiItems, setAiItems] = useState<AiDetectedStockItem[]>([])
  const [aiApplyMode, setAiApplyMode] = useState<'RESTOCK' | 'OPNAME'>('RESTOCK')

  // PO (Purchase Order) state
  const [poStationFilter, setPoStationFilter] = useState<'ALL' | 'SELECTED' | 'BAR' | 'KITCHEN' | 'CAKE'>('ALL')
  const [poSelected, setPoSelected] = useState<Record<string, boolean>>({})
  const [poQtyPacks, setPoQtyPacks] = useState<Record<string, number>>({})
  const [poAddSearch, setPoAddSearch] = useState('')

  const [modalItem, setModalItem] = useState<CafeIngredientRow | null>(null)
  const [modalMode, setModalMode] = useState<ActionMode>('OPNAME')
  const [modalQty, setModalQty] = useState('')
  const [modalNotes, setModalNotes] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: ingData, error: ingErr }, { data: mutData }] = await Promise.all([
        (supabase.from('cafe_ingredients') as any)
          .select('*')
          .eq('is_active', true)
          .order('category')
          .order('name'),
        (supabase.from('cafe_stock_mutations') as any)
          .select('*')
          .order('created_at', { ascending: false })
          .limit(120),
      ])
      if (ingErr) throw ingErr
      setIngredients((ingData || []) as CafeIngredientRow[])
      setMutations((mutData || []) as CafeStockMutationRow[])
    } catch (err: any) {
      showToast(`Gagal memuat stok: ${err?.message || 'cek koneksi'}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const lowStockCount = useMemo(
    () => ingredients.filter((i) => Number(i.current_stock) <= Number(i.minimum_stock)).length,
    [ingredients]
  )

  // PO: opt-in only (only items explicitly checked by the user enter the PO!)
  const isPoChecked = (id: string) => poSelected[id] === true
  const getPoPackQty = (id: string) => poQtyPacks[id] ?? 1

  const poCheckedItems = useMemo(
    () => ingredients.filter((i) => poSelected[i.id] === true),
    [ingredients, poSelected]
  )

  const poItems = useMemo(() => {
    const q = poAddSearch.trim().toLowerCase()
    return ingredients.filter((i) => {
      if (poStationFilter === 'SELECTED') {
        if (poSelected[i.id] !== true) return false
      } else if (poStationFilter !== 'ALL') {
        if (getStation(i) !== poStationFilter) return false
      }
      if (!q) return true
      return i.name.toLowerCase().includes(q) || (i.category || '').toLowerCase().includes(q)
    })
  }, [ingredients, poStationFilter, poSelected, poAddSearch])

  const buildPoWhatsAppText = () => {
    const dateStr = new Date().toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    const groups: Record<'BAR' | 'KITCHEN' | 'CAKE', CafeIngredientRow[]> = {
      BAR: [],
      KITCHEN: [],
      CAKE: [],
    }
    for (const item of poCheckedItems) {
      groups[getStation(item)].push(item)
    }

    const lines: string[] = [
      `*PURCHASE ORDER (PO) — MÉRA HAUSE*`,
      `Tanggal: ${dateStr}`,
      `Petugas: ${staffName}`,
      '',
    ]

    const sectionTitles: Array<['BAR' | 'KITCHEN' | 'CAKE', string]> = [
      ['BAR', '*BAR*'],
      ['KITCHEN', '*KITCHEN*'],
      ['CAKE', '*CAKE*'],
    ]

    for (const [key, label] of sectionTitles) {
      const list = groups[key]
      if (list.length === 0) continue
      lines.push(label)
      for (const item of list) {
        const qty = getPoPackQty(item.id)
        const meta = masterById.get(item.id)
        const packInfo =
          meta && meta.pack_size > 0
            ? `${qty} pack (${fmtNum(meta.pack_size)} ${meta.unit})`
            : `${qty} ${item.unit}`
        lines.push(`• ${item.name} — *${packInfo}* (sisa: ${fmtNum(item.current_stock)} ${item.unit})`)
      }
      lines.push('')
    }

    lines.push(`Total: *${poCheckedItems.length} item*`)
    return lines.join('\n').trim()
  }

  const handleCopyPo = async () => {
    if (poCheckedItems.length === 0) return
    try {
      await navigator.clipboard.writeText(buildPoWhatsAppText())
      showToast(`List PO (${poCheckedItems.length} item) disalin`)
    } catch {
      showToast('Gagal menyalin, gunakan tombol Kirim WA')
    }
  }

  const handleSendPoWhatsApp = () => {
    if (poCheckedItems.length === 0) return
    const text = buildPoWhatsAppText()
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const handleAiPhotoFile = async (file?: File | null) => {
    if (!file) return
    if (aiPreviewUrl) URL.revokeObjectURL(aiPreviewUrl)
    setAiPreviewUrl(URL.createObjectURL(file))
    setAiScanning(true)
    setAiProgress(8)
    setAiItems([])
    setAiEngine(null)
    setAiSummary(null)
    setAiAnalysis(null)
    try {
      const res = await analyzeStockPhoto(
        file,
        ingredients.map((i) => ({
          id: i.id,
          name: i.name,
          unit: i.unit,
          current_stock: Number(i.current_stock) || 0,
          minimum_stock: Number(i.minimum_stock) || 10,
        })),
        (pct) => setAiProgress(pct),
        aiApplyMode
      )
      setAiEngine(res.engine)
      setAiSummary(res.summary || null)
      setAiAnalysis(res.analysis || null)
      setAiItems(res.items)
      if (res.items.length === 0 && !res.analysis) {
        showToast('Tidak ada bahan yang terbaca — coba foto lebih dekat & jelas')
      }
    } catch (e: any) {
      showToast(`Gagal analisis foto: ${e?.message || 'error'}`)
    } finally {
      setAiScanning(false)
    }
  }

  const clearAiScan = () => {
    if (aiPreviewUrl) URL.revokeObjectURL(aiPreviewUrl)
    setAiPreviewUrl(null)
    setAiItems([])
    setAiEngine(null)
    setAiSummary(null)
    setAiAnalysis(null)
    setAiProgress(0)
    if (aiCameraRef.current) aiCameraRef.current.value = ''
    if (aiGalleryRef.current) aiGalleryRef.current.value = ''
  }

  const handleSaveAiStock = async () => {
    const chosen = aiItems.filter(
      (i) => i.selected && i.ingredientId && (aiApplyMode === 'OPNAME' ? i.quantity >= 0 : i.quantity > 0)
    )
    if (chosen.length === 0) return
    setSaving(true)
    try {
      const nowIso = new Date().toISOString()
      const newMuts: CafeStockMutationRow[] = []
      const updatedStock = new Map<string, number>()

      for (const row of chosen) {
        const ing = ingredients.find((x) => x.id === row.ingredientId)
        if (!ing) continue
        const prev = updatedStock.has(ing.id) ? updatedStock.get(ing.id)! : Number(ing.current_stock) || 0
        const nextVal = aiApplyMode === 'RESTOCK' ? prev + row.quantity : row.quantity
        const delta = nextVal - prev

        const { error: updErr } = await (supabase.from('cafe_ingredients') as any)
          .update({ current_stock: nextVal, updated_at: nowIso })
          .eq('id', ing.id)
        if (updErr) throw updErr

        updatedStock.set(ing.id, nextVal)
        newMuts.push({
          id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ingredient_id: ing.id,
          ingredient_name: ing.name,
          type: aiApplyMode,
          quantity: delta,
          previous_stock: prev,
          final_stock: nextVal,
          reference_id: `AI-${nowIso.slice(0, 10)}`,
          notes: `Foto AI (${row.detectedName})`,
          created_by: staffName,
          created_at: nowIso,
        })
      }

      const { error: mutErr } = await (supabase.from('cafe_stock_mutations') as any).insert(
        newMuts.map(({ created_at: _c, ...rest }) => rest)
      )
      if (mutErr) throw mutErr

      setIngredients((prev) =>
        prev.map((i) => (updatedStock.has(i.id) ? { ...i, current_stock: updatedStock.get(i.id)! } : i))
      )
      setMutations((prev) => [...newMuts, ...prev])
      clearAiScan()
      showToast(`${chosen.length} bahan diperbarui via Foto AI`)
    } catch (e: any) {
      showToast(`Gagal simpan: ${e?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase()
    return ingredients.filter((ing) => {
      if (stationFilter === 'LOW') {
        if (Number(ing.current_stock) > Number(ing.minimum_stock)) return false
      } else if (stationFilter !== 'ALL') {
        if (getStation(ing) !== stationFilter) return false
      }
      if (!q) return true
      return (
        ing.name.toLowerCase().includes(q) ||
        (ing.category || '').toLowerCase().includes(q)
      )
    })
  }, [ingredients, search, stationFilter])

  const groupedIngredients = useMemo(() => {
    const map = new Map<string, CafeIngredientRow[]>()
    for (const ing of filteredIngredients) {
      const cat = (ing.category || 'Lainnya').trim()
      const list = map.get(cat) || []
      list.push(ing)
      map.set(cat, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [filteredIngredients])

  const toggleCategory = (catName: string) => {
    setOpenCategories((prev) => ({ ...prev, [catName]: !prev[catName] }))
  }

  const filteredMutations = useMemo(() => {
    const q = search.trim().toLowerCase()
    return mutations.filter((m) => {
      if (historyTypeFilter !== 'ALL' && m.type !== historyTypeFilter) return false
      if (!q) return true
      return (
        (m.ingredient_name || '').toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q) ||
        (m.created_by || '').toLowerCase().includes(q)
      )
    })
  }, [mutations, historyTypeFilter, search])

  const openModal = (item: CafeIngredientRow) => {
    setModalItem(item)
    setModalMode('OPNAME')
    setModalQty(String(item.current_stock ?? 0))
    setModalNotes('')
  }

  const switchModalMode = (next: ActionMode) => {
    setModalMode(next)
    if (modalItem) {
      setModalQty(next === 'OPNAME' ? String(modalItem.current_stock ?? 0) : '')
    }
  }

  const handleSubmitSingleAction = async () => {
    if (!modalItem) return
    const parsed = parseFloat(modalQty.replace(',', '.'))
    if (Number.isNaN(parsed) || parsed < 0) {
      showToast('Masukkan angka yang valid')
      return
    }
    if (modalMode !== 'OPNAME' && parsed === 0) {
      showToast('Jumlah harus > 0')
      return
    }

    setSaving(true)
    try {
      const prevStock = Number(modalItem.current_stock) || 0
      const finalStock =
        modalMode === 'OPNAME'
          ? parsed
          : modalMode === 'RESTOCK'
          ? prevStock + parsed
          : Math.max(0, prevStock - parsed)
      const delta = finalStock - prevStock

      const { error: updErr } = await (supabase.from('cafe_ingredients') as any)
        .update({ current_stock: finalStock, updated_at: new Date().toISOString() })
        .eq('id', modalItem.id)
      if (updErr) throw updErr

      const mutRow = {
        id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ingredient_id: modalItem.id,
        ingredient_name: modalItem.name,
        type: modalMode,
        quantity: delta,
        previous_stock: prevStock,
        final_stock: finalStock,
        reference_id: null,
        notes: modalNotes.trim() || null,
        created_by: staffName,
      }

      const { error: mutErr } = await (supabase.from('cafe_stock_mutations') as any).insert(mutRow)
      if (mutErr) throw mutErr

      setIngredients((prev) =>
        prev.map((i) => (i.id === modalItem.id ? { ...i, current_stock: finalStock } : i))
      )
      setMutations((prev) => [{ ...mutRow, created_at: new Date().toISOString() }, ...prev])
      setModalItem(null)
      showToast(`${modalItem.name} → ${fmtNum(finalStock)} ${modalItem.unit}`)
    } catch (err: any) {
      showToast(`Gagal: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const pendingBulkEntries = useMemo(() => {
    const entries: Array<{ item: CafeIngredientRow; nextVal: number; delta: number }> = []
    for (const [id, raw] of Object.entries(bulkInputs)) {
      if (raw.trim() === '') continue
      const val = parseFloat(raw.replace(',', '.'))
      if (Number.isNaN(val) || val < 0) continue
      const item = ingredients.find((i) => i.id === id)
      if (!item) continue
      entries.push({ item, nextVal: val, delta: val - (Number(item.current_stock) || 0) })
    }
    return entries
  }, [bulkInputs, ingredients])

  const handleSaveBulkOpname = async () => {
    if (pendingBulkEntries.length === 0) return
    setSaving(true)
    try {
      const nowIso = new Date().toISOString()
      const refId = `OPNAME-${nowIso.slice(0, 10)}`
      const newMuts: CafeStockMutationRow[] = []

      for (const { item, nextVal, delta } of pendingBulkEntries) {
        const prevStock = Number(item.current_stock) || 0
        const { error: updErr } = await (supabase.from('cafe_ingredients') as any)
          .update({ current_stock: nextVal, updated_at: nowIso })
          .eq('id', item.id)
        if (updErr) throw updErr

        newMuts.push({
          id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ingredient_id: item.id,
          ingredient_name: item.name,
          type: 'OPNAME',
          quantity: delta,
          previous_stock: prevStock,
          final_stock: nextVal,
          reference_id: refId,
          notes: 'Opname massal',
          created_by: staffName,
          created_at: nowIso,
        })
      }

      const { error: mutErr } = await (supabase.from('cafe_stock_mutations') as any).insert(
        newMuts.map(({ created_at: _c, ...rest }) => rest)
      )
      if (mutErr) throw mutErr

      const updatedMap = new Map(pendingBulkEntries.map((e) => [e.item.id, e.nextVal]))
      setIngredients((prev) =>
        prev.map((i) => (updatedMap.has(i.id) ? { ...i, current_stock: updatedMap.get(i.id)! } : i))
      )
      setMutations((prev) => [...newMuts, ...prev])
      setBulkInputs({})
      setBulkMode(false)
      showToast(`${pendingBulkEntries.length} bahan tersimpan`)
    } catch (err: any) {
      showToast(`Gagal: ${err?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ padding: '14px 12px 110px', display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '1000px', margin: '0 auto', width: '100%' }}>
      {toast && (
        <div
          style={{
            position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
            background: '#261815', color: '#FAF6F0', border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
            zIndex: 9999, boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
          }}
        >
          {toast}
        </div>
      )}

      {/* Compact Top Row: Tab Switcher + Quick Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '10px', border: '1px solid var(--hause-border)' }}>
          <button
            onClick={() => setTab('stock')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              background: tab === 'stock' ? 'var(--hause-maroon)' : 'transparent',
              color: tab === 'stock' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <Package size={14} /> Stok
          </button>
          <button
            onClick={() => setTab('history')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              background: tab === 'history' ? 'var(--hause-maroon)' : 'transparent',
              color: tab === 'history' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <History size={14} /> Mutasi
          </button>
          <button
            onClick={() => setTab('po')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              background: tab === 'po' ? 'var(--hause-maroon)' : 'transparent',
              color: tab === 'po' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <ShoppingBag size={14} /> PO WA
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {tab === 'stock' && (
            <button
              type="button"
              onClick={() => {
                setBulkMode((b) => !b)
                setBulkInputs({})
              }}
              className={`hause-icon-pill${bulkMode ? ' is-warm' : ''}`}
            >
              <SlidersHorizontal size={13} />
              <span>{bulkMode ? 'Selesai' : 'Opname Cepat'}</span>
            </button>
          )}
          <button type="button" onClick={loadData} className="hause-icon-pill" title="Refresh">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* Hidden inputs for AI Photo Stock Input */}
      <input
        ref={aiCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => handleAiPhotoFile(e.target.files?.[0])}
      />
      <input
        ref={aiGalleryRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => handleAiPhotoFile(e.target.files?.[0])}
      />

      {/* AI Photo Input Bar (on Stok tab) */}
      {tab === 'stock' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
          <button
            type="button"
            disabled={aiScanning}
            onClick={() => aiCameraRef.current?.click()}
            className="hause-btn-primary"
            style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            {aiScanning ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
            <span>{aiScanning ? `Scan ${aiProgress}%...` : 'Foto Input Stok'}</span>
          </button>
          <button
            type="button"
            disabled={aiScanning}
            onClick={() => aiGalleryRef.current?.click()}
            className="hause-btn-secondary"
            style={{ padding: '11px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <ImageIcon size={14} />
            <span>Galeri</span>
          </button>
        </div>
      )}

      {/* AI Scan Review Panel */}
      {tab === 'stock' && (aiScanning || aiPreviewUrl) && (
        <div className="hause-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'var(--hause-maroon)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={14} color="var(--hause-gold)" />
              {aiScanning
                ? `Menganalisis foto (${aiProgress}%)...`
                : `Terdeteksi ${aiItems.length} bahan (${aiEngine === 'gemini' ? 'Gemini AI' : 'Smart OCR'})`}
            </span>
            <button type="button" onClick={clearAiScan} style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer' }}>
              <X size={16} />
            </button>
          </div>

          {aiScanning && (
            <div style={{ height: '6px', borderRadius: '999px', background: 'var(--hause-surface-soft)', overflow: 'hidden' }}>
              <div style={{ width: `${aiProgress}%`, height: '100%', background: 'var(--hause-maroon)', transition: 'width 0.2s ease' }} />
            </div>
          )}

          {aiPreviewUrl && (
            <img
              src={aiPreviewUrl}
              alt="Foto stok"
              style={{ width: '100%', maxHeight: '140px', objectFit: 'contain', borderRadius: '10px', background: 'var(--hause-surface-soft)' }}
            />
          )}

          {!aiScanning && (aiSummary || aiAnalysis) && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--hause-surface-soft)',
                border: '1px solid var(--hause-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              {aiSummary && (
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={13} color="var(--hause-price)" />
                  <span>{aiSummary}</span>
                </div>
              )}
              {aiAnalysis && (
                <div style={{ fontSize: '12px', color: 'var(--hause-ink-muted)', lineHeight: 1.45 }}>
                  {aiAnalysis}
                </div>
              )}
            </div>
          )}

          {!aiScanning && aiItems.length > 0 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
                <button
                  type="button"
                  onClick={() => setAiApplyMode('RESTOCK')}
                  style={{
                    padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: aiApplyMode === 'RESTOCK' ? 'var(--hause-maroon)' : 'transparent',
                    color: aiApplyMode === 'RESTOCK' ? '#fff' : 'var(--hause-ink-muted)',
                  }}
                >
                  + Restok
                </button>
                <button
                  type="button"
                  onClick={() => setAiApplyMode('OPNAME')}
                  style={{
                    padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: aiApplyMode === 'OPNAME' ? 'var(--hause-maroon)' : 'transparent',
                    color: aiApplyMode === 'OPNAME' ? '#fff' : 'var(--hause-ink-muted)',
                  }}
                >
                  Set Opname
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {aiItems.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      padding: '8px', borderRadius: '10px', background: 'var(--hause-surface-elevated)',
                      border: '1px solid var(--hause-border)', display: 'flex', flexDirection: 'column', gap: '5px',
                      opacity: row.selected ? 1 : 0.45,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <button
                        type="button"
                        onClick={() => setAiItems((prev) => prev.map((x) => (x.key === row.key ? { ...x, selected: !x.selected } : x)))}
                        style={{
                          width: '20px', height: '20px', borderRadius: '6px', flexShrink: 0, cursor: 'pointer',
                          border: row.selected ? 'none' : '1.5px solid var(--hause-border-strong)',
                          background: row.selected ? 'var(--hause-maroon)' : 'transparent',
                          color: '#fff', display: 'grid', placeItems: 'center',
                        }}
                      >
                        {row.selected && <Check size={12} strokeWidth={3} />}
                      </button>

                      <select
                        value={row.ingredientId}
                        onChange={(e) => {
                          const nextIng = ingredients.find((i) => i.id === e.target.value)
                          setAiItems((prev) =>
                            prev.map((x) =>
                              x.key === row.key
                                ? {
                                    ...x,
                                    ingredientId: e.target.value,
                                    unit: nextIng?.unit || x.unit,
                                    selected: Boolean(e.target.value),
                                  }
                                : x
                            )
                          )
                        }}
                        className="hause-input"
                        style={{ flex: 1, padding: '6px 8px', fontSize: '12px', fontWeight: 700 }}
                      >
                        <option value="">-- Pilih Bahan --</option>
                        {ingredients.map((ing) => (
                          <option key={ing.id} value={ing.id}>{ing.name}</option>
                        ))}
                      </select>

                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={row.quantity}
                        onChange={(e) =>
                          setAiItems((prev) =>
                            prev.map((x) => (x.key === row.key ? { ...x, quantity: Number(e.target.value) || 0 } : x))
                          )
                        }
                        className="hause-input"
                        style={{ width: '78px', padding: '6px 8px', fontSize: '12.5px', fontWeight: 800, textAlign: 'right' }}
                      />
                      <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', minWidth: '24px' }}>{row.unit}</span>
                    </div>

                    {(row.detectedName || row.interpretation) && (
                      <div style={{ paddingLeft: '27px', fontSize: '11px', color: 'var(--hause-ink-soft)', lineHeight: 1.35 }}>
                        <span style={{ fontWeight: 600, color: 'var(--hause-ink-muted)' }}>"{row.detectedName}"</span>
                        {row.interpretation && <span> · {row.interpretation}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={
                  saving ||
                  aiItems.filter((x) => x.selected && x.ingredientId && (aiApplyMode === 'OPNAME' ? x.quantity >= 0 : x.quantity > 0)).length === 0
                }
                onClick={handleSaveAiStock}
                className="hause-btn-primary"
                style={{ padding: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <CheckCircle2 size={15} />
                <span>
                  Simpan{' '}
                  {aiItems.filter((x) => x.selected && x.ingredientId && (aiApplyMode === 'OPNAME' ? x.quantity >= 0 : x.quantity > 0)).length}{' '}
                  Bahan
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Search & Filter (Stok & Mutasi) */}
      {tab !== 'po' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--hause-ink-soft)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'stock' ? 'Cari bahan...' : 'Cari mutasi...'}
              className="hause-search-input"
            />
          </div>

          {tab === 'stock' ? (
            <div className="hause-cat-strip">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: 'LOW', label: `Menipis (${lowStockCount})` },
                  { key: 'BAR', label: 'Bar' },
                  { key: 'KITCHEN', label: 'Kitchen' },
                  { key: 'CAKE', label: 'Cake' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  onClick={() => setStationFilter(f.key)}
                  className={`hause-cat-pill${stationFilter === f.key ? ' is-active' : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="hause-cat-strip">
              {(['ALL', 'OPNAME', 'RESTOCK', 'WASTE', 'SALE'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setHistoryTypeFilter(t)}
                  className={`hause-cat-pill${historyTypeFilter === t ? ' is-active' : ''}`}
                >
                  {t === 'ALL' ? 'Semua' : t}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: COLLAPSIBLE CATEGORY DROPDOWNS */}
      {tab === 'stock' && (
        loading ? (
          <div style={{ textAlign: 'center', padding: '36px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
            Memuat...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {groupedIngredients.map(([catName, list]) => {
              const isSearching = search.trim().length > 0
              const isOpen = isSearching || !!openCategories[catName]
              const displayCat =
                stationFilter === 'BAR' || stationFilter === 'KITCHEN'
                  ? catName.replace(/^(Bar|Kitchen)\s*·\s*/i, '')
                  : catName
              return (
                <div
                  key={catName}
                  className="hause-card"
                  style={{ overflow: 'hidden', borderColor: isOpen ? 'var(--hause-border-strong)' : 'var(--hause-border)' }}
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(catName)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      border: 'none',
                      background: isOpen ? 'var(--hause-surface-soft)' : 'var(--hause-surface)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                        {displayCat}
                      </span>
                      <span
                        className="hause-num"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '1px 7px',
                          borderRadius: '999px',
                          background: 'var(--hause-bg)',
                          color: 'var(--hause-ink-muted)',
                        }}
                      >
                        {list.length}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronUp size={16} color="var(--hause-ink-muted)" />
                    ) : (
                      <ChevronDown size={16} color="var(--hause-ink-muted)" />
                    )}
                  </button>

                  {isOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {list.map((item) => {
                        const cur = Number(item.current_stock) || 0
                        const min = Number(item.minimum_stock) || 0
                        const isLow = cur <= min
                        const bulkVal = bulkInputs[item.id] ?? ''

                        return (
                          <div
                            key={item.id}
                            onClick={() => !bulkMode && openModal(item)}
                            style={{
                              padding: '10px 14px',
                              borderTop: '1px solid var(--hause-border)',
                              background: 'var(--hause-surface)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              cursor: bulkMode ? 'default' : 'pointer',
                            }}
                          >
                            <div className="hause-menu-row-left">
                              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                                {item.name}
                              </div>
                            </div>

                            {bulkMode ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                <input
                                  type="number"
                                  step="any"
                                  inputMode="decimal"
                                  placeholder={fmtNum(cur)}
                                  value={bulkVal}
                                  onChange={(e) => setBulkInputs((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                  className="hause-input"
                                  style={{ width: '84px', padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}
                                />
                                <span style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', minWidth: '28px' }}>
                                  {item.unit}
                                </span>
                              </div>
                            ) : (
                              <div style={{ textAlign: 'right', flexShrink: 0 }} className="hause-num">
                                <span
                                  style={{
                                    fontSize: '13.5px',
                                    fontWeight: 800,
                                    color: isLow ? 'var(--hause-danger)' : 'var(--hause-emerald)',
                                  }}
                                >
                                  {fmtNum(cur)} {item.unit}
                                </span>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
            {groupedIngredients.length === 0 && (
              <div style={{ textAlign: 'center', padding: '36px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
                Tidak ada bahan.
              </div>
            )}
          </div>
        )
      )}

      {/* Floating Save Bar (Bulk Mode) */}
      {tab === 'stock' && bulkMode && pendingBulkEntries.length > 0 && (
        <div
          className="hause-mobile-cart-bar"
          onClick={handleSaveBulkOpname}
          role="button"
          tabIndex={0}
          style={{ bottom: '76px' }}
        >
          <div style={{ fontSize: '14px', fontWeight: 800 }}>
            {pendingBulkEntries.length} bahan diubah
          </div>
          <div className="hause-mobile-cart-cta">
            <Save size={14} />
            <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
          </div>
        </div>
      )}

      {/* TAB 2: CLEAN MUTATION LIST */}
      {tab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {filteredMutations.map((m) => {
            const isPlus = Number(m.quantity) >= 0
            return (
              <div key={m.id} className="hause-menu-row" style={{ cursor: 'default' }}>
                <div className="hause-menu-row-left">
                  <div className="hause-menu-name">{m.ingredient_name || m.ingredient_id}</div>
                  <div className="hause-menu-row-meta">
                    <span
                      className="hause-menu-sku"
                      style={{
                        background:
                          m.type === 'RESTOCK' ? 'var(--hause-emerald-soft)'
                          : m.type === 'WASTE' ? 'var(--hause-danger-soft)'
                          : 'var(--hause-gold-soft)',
                        color:
                          m.type === 'RESTOCK' ? 'var(--hause-emerald)'
                          : m.type === 'WASTE' ? 'var(--hause-danger)'
                          : 'var(--hause-gold)',
                      }}
                    >
                      {m.type}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>
                      {fmtWibDateTime(m.created_at)}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }} className="hause-num">
                  <div style={{ fontSize: '13.5px', fontWeight: 800, color: isPlus ? 'var(--hause-emerald)' : 'var(--hause-danger)' }}>
                    {isPlus ? `+${fmtNum(m.quantity)}` : fmtNum(m.quantity)}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>
                    {fmtNum(m.previous_stock)} → {fmtNum(m.final_stock)}
                  </div>
                </div>
              </div>
            )
          })}
          {filteredMutations.length === 0 && (
            <div style={{ textAlign: 'center', padding: '36px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
              Belum ada mutasi.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PURCHASE ORDER (PO) FOR WHATSAPP — ONLY SELECTED ITEMS */}
      {tab === 'po' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Search ingredient to pick for PO */}
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--hause-ink-soft)' }} />
            <input
              value={poAddSearch}
              onChange={(e) => setPoAddSearch(e.target.value)}
              placeholder="Cari & pilih bahan untuk PO..."
              className="hause-search-input"
            />
          </div>

          {/* Station Filter + Reset */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div className="hause-cat-strip">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: 'SELECTED', label: `Dipilih (${poCheckedItems.length})` },
                  { key: 'BAR', label: 'Bar' },
                  { key: 'KITCHEN', label: 'Kitchen' },
                  { key: 'CAKE', label: 'Cake' },
                ] as const
              ).map((st) => (
                <button
                  key={st.key}
                  onClick={() => setPoStationFilter(st.key)}
                  className={`hause-cat-pill${poStationFilter === st.key ? ' is-active' : ''}`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {poCheckedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setPoSelected({})}
                style={{
                  border: 'none', background: 'transparent', color: 'var(--hause-danger)',
                  fontSize: '12px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                }}
              >
                Reset
              </button>
            )}
          </div>

          {/* PO Checklist Rows */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {poItems.map((item) => {
              const checked = isPoChecked(item.id)
              const qty = getPoPackQty(item.id)
              const meta = masterById.get(item.id)
              const unitLabel = meta && meta.pack_size > 0 ? 'pack' : item.unit
              return (
                <div
                  key={item.id}
                  className={`hause-menu-row${checked ? ' is-selected' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setPoSelected((prev) => ({ ...prev, [item.id]: !checked }))}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        width: '20px', height: '20px', borderRadius: '6px', flexShrink: 0,
                        border: checked ? 'none' : '1.5px solid var(--hause-border-strong)',
                        background: checked ? 'var(--hause-maroon)' : 'transparent',
                        color: '#fff', display: 'grid', placeItems: 'center',
                      }}
                    >
                      {checked && <Check size={13} strokeWidth={3} />}
                    </span>
                    <div className="hause-menu-row-left">
                      <div className="hause-menu-name">{item.name}</div>
                      <div className="hause-menu-row-meta">
                        <span className="hause-menu-sku">{getStation(item)}</span>
                        <span style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', fontWeight: 600 }} className="hause-num">
                          sisa {fmtNum(item.current_stock)} {item.unit}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Show Pack Qty Stepper only when selected */}
                  {checked && (
                    <div
                      className="hause-card-stepper"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="hause-card-step-btn"
                        onClick={() => setPoQtyPacks((prev) => ({ ...prev, [item.id]: Math.max(1, qty - 1) }))}
                      >
                        <Minus size={12} />
                      </button>
                      <span style={{ fontSize: '12px', fontWeight: 800, padding: '0 4px', whiteSpace: 'nowrap' }} className="hause-num">
                        {qty} {unitLabel}
                      </span>
                      <button
                        type="button"
                        className="hause-card-step-btn"
                        onClick={() => setPoQtyPacks((prev) => ({ ...prev, [item.id]: qty + 1 }))}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}

            {poItems.length === 0 && (
              <div style={{ textAlign: 'center', padding: '36px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
                {poStationFilter === 'SELECTED' ? 'Belum ada bahan yang dipilih.' : 'Tidak ada bahan.'}
              </div>
            )}
          </div>

          {/* Sticky Bottom WA Action Bar */}
          {poCheckedItems.length > 0 && (
            <div
              style={{
                position: 'fixed', left: '12px', right: '12px', bottom: '76px', zIndex: 40,
                display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '8px',
                background: 'var(--hause-surface)', border: '1px solid var(--hause-border-strong)',
                padding: '10px', borderRadius: '16px', boxShadow: 'var(--hause-shadow-lg)',
              }}
            >
              <button
                type="button"
                onClick={handleCopyPo}
                className="hause-btn-secondary"
                style={{ padding: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Copy size={15} /> Salin ({poCheckedItems.length})
              </button>
              <button
                type="button"
                onClick={handleSendPoWhatsApp}
                style={{
                  padding: '12px', borderRadius: '12px', border: 'none', cursor: 'pointer',
                  background: '#1D7A4E', color: '#fff', fontSize: '13.5px', fontWeight: 800,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                }}
              >
                <Send size={15} /> Kirim ke WA
              </button>
            </div>
          )}
        </div>
      )}

      {/* CLEAN ACTION MODAL (Opname / Restok / Waste) */}
      {modalItem && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(18, 15, 14, 0.6)', backdropFilter: 'blur(4px)',
            zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
            overscrollBehavior: 'contain',
          }}
          onClick={() => !saving && setModalItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '400px',
              background: 'var(--hause-surface)', border: '1px solid var(--hause-border)',
              borderRadius: '18px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px',
              boxShadow: 'var(--hause-shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                {modalItem.name}
              </div>
              <button
                type="button"
                onClick={() => setModalItem(null)}
                style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* 3-Way Action Switcher */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '10px', border: '1px solid var(--hause-border)' }}>
              {(
                [
                  { key: 'OPNAME', label: 'Opname' },
                  { key: 'RESTOCK', label: '+ Restok' },
                  { key: 'WASTE', label: '- Waste' },
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => switchModalMode(m.key)}
                  style={{
                    padding: '8px 6px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                    fontSize: '12px', fontWeight: 700,
                    background: modalMode === m.key ? 'var(--hause-maroon)' : 'transparent',
                    color: modalMode === m.key ? '#fff' : 'var(--hause-ink-muted)',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--hause-ink-muted)' }}>
              <span>Stok sekarang</span>
              <strong style={{ color: 'var(--hause-ink)' }} className="hause-num">
                {fmtNum(modalItem.current_stock)} {modalItem.unit}
              </strong>
            </div>

            <input
              type="number"
              step="any"
              inputMode="decimal"
              autoFocus
              value={modalQty}
              onChange={(e) => setModalQty(e.target.value)}
              placeholder={modalMode === 'OPNAME' ? `Stok fisik (${modalItem.unit})` : `Jumlah (${modalItem.unit})`}
              className="hause-input"
              style={{ fontSize: '18px', fontWeight: 800 }}
            />

            <input
              value={modalNotes}
              onChange={(e) => setModalNotes(e.target.value)}
              placeholder="Catatan (opsional)"
              className="hause-input"
            />

            <button
              type="button"
              disabled={saving}
              onClick={handleSubmitSingleAction}
              className="hause-btn-primary"
              style={{ padding: '13px', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <CheckCircle2 size={16} />
              <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
