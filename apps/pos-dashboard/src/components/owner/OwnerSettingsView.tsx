import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Camera,
  Check,
  Edit3,
  ExternalLink,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Product, Studio, TipeHarga } from '@mera/supabase'
import { CafeProductManagementView } from '../cafe/CafeProductManagementView'
import { CafeSettingsView } from '../cafe/CafeSettingsView'
import { fmtRp } from './ownerUtils'

const supabase = createPOSClient()

interface OwnerSettingsViewProps {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onOpenAttendance: () => void
  onOpenMembers: () => void
  onLogout: () => void
}

type SettingsUnitTab = 'studio' | 'hause'
type HauseSettingsSub = 'products' | 'printer'

function slugifyId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || `studio-${Date.now()}`
}

function getStudioPreviewPhoto(studio: Studio): string | null {
  const key = `${studio.id} ${studio.name}`.toLowerCase()
  if (key.includes('gran') || key.includes('closet')) return '/studios/grandmas-closet.webp?v=3'
  if (key.includes('basic')) return '/studios/basic-studio.webp?v=3'
  if (key.includes('close')) return '/studios/close-up-room.webp?v=3'
  if (key.includes('pas')) return '/studios/pas-photo.webp?v=3'
  if (studio.image_url && /^https?:\/\//i.test(studio.image_url)) return studio.image_url
  return null
}

export const OwnerSettingsView: React.FC<OwnerSettingsViewProps> = ({
  theme,
  onToggleTheme,
  onOpenAttendance,
  onOpenMembers,
  onLogout,
}) => {
  const [subTab, setSubTab] = useState<SettingsUnitTab>('studio')
  const [hauseSub, setHauseSub] = useState<HauseSettingsSub>('products')
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState<Product[]>([])
  const [studios, setStudios] = useState<Studio[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [editingPrice, setEditingPrice] = useState<Record<number, string>>({})
  const [savingId, setSavingId] = useState<string | number | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Studio Modal state
  const [studioModalOpen, setStudioModalOpen] = useState(false)
  const [editingStudioId, setEditingStudioId] = useState<string | null>(null)
  const [stName, setStName] = useState('')
  const [stDesc, setStDesc] = useState('')
  const [stSortOrder, setStSortOrder] = useState('1')
  const [stSharedGroup, setStSharedGroup] = useState('')
  const [stCategories, setStCategories] = useState('')
  const [stActive, setStActive] = useState(true)
  const [savingStudio, setSavingStudio] = useState(false)

  // Product Modal state
  const [prodModalOpen, setProdModalOpen] = useState(false)
  const [editingProdId, setEditingProdId] = useState<number | null>(null)
  const [prName, setPrName] = useState('')
  const [prKategori, setPrKategori] = useState('Basic')
  const [prDeskripsi, setPrDeskripsi] = useState('')
  const [prTipeHarga, setPrTipeHarga] = useState<TipeHarga>('normal')
  const [prHargaDasar, setPrHargaDasar] = useState('0')
  const [prTier1, setPrTier1] = useState('')
  const [prTier2, setPrTier2] = useState('')
  const [prTier3, setPrTier3] = useState('')
  const [prTierLebih, setPrTierLebih] = useState('')
  const [prPricingBasis, setPrPricingBasis] = useState<'qty' | 'pax'>('qty')
  const [prMaxOrang, setPrMaxOrang] = useState('2')
  const [prIsAddon, setPrIsAddon] = useState(false)
  const [prDefaultBw, setPrDefaultBw] = useState(false)
  const [prIsActive, setPrIsActive] = useState(true)
  const [savingProd, setSavingProd] = useState(false)

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text })
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 2800)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [prodRes, studRes] = await Promise.all([
        supabase
          .from('products')
          .select('*')
          .order('kategori', { ascending: true })
          .order('id', { ascending: true }),
        supabase.from('studios').select('*').order('sort_order', { ascending: true }),
      ])
      const prods = (prodRes.data || []) as Product[]
      setProducts(prods)
      const priceMap: Record<number, string> = {}
      prods.forEach((p) => {
        priceMap[p.id] = String(p.harga_dasar ?? 0)
      })
      setEditingPrice(priceMap)
      setStudios((studRes.data || []) as Studio[])
    } catch (err) {
      console.error('OwnerSettings load error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const existingCategories = useMemo(() => {
    const set = new Set<string>()
    products.forEach((p) => {
      if (p.kategori) set.add(p.kategori)
    })
    return Array.from(set).sort()
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        String(p.kategori || '').toLowerCase().includes(q)
    )
  }, [products, productSearch])

  // ── Studio CRUD ──
  const openAddStudio = () => {
    setEditingStudioId(null)
    setStName('')
    setStDesc('')
    setStSortOrder(String(studios.length + 1))
    setStSharedGroup('')
    setStCategories('')
    setStActive(true)
    setStudioModalOpen(true)
  }

  const openEditStudio = (s: Studio) => {
    setEditingStudioId(s.id)
    setStName(s.name || '')
    setStDesc(s.description || '')
    setStSortOrder(String(s.sort_order ?? 1))
    setStSharedGroup(s.shared_slots_group || '')
    setStCategories((s.allowed_categories || []).join(', '))
    setStActive(Boolean(s.is_active))
    setStudioModalOpen(true)
  }

  const handleSaveStudio = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = stName.trim()
    if (!cleanName) return
    setSavingStudio(true)
    const cats = stCategories
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const payload: Record<string, any> = {
      name: cleanName,
      emoji: null,
      description: stDesc.trim() || null,
      sort_order: parseInt(stSortOrder, 10) || 1,
      shared_slots_group: stSharedGroup.trim() || null,
      allowed_categories: cats.length > 0 ? cats : null,
      is_active: stActive,
    }
    try {
      if (editingStudioId) {
        const { data, error } = await (supabase.from('studios') as any)
          .update(payload)
          .eq('id', editingStudioId)
          .select('*')
          .single()
        if (error) throw new Error(error.message)
        setStudios((prev) =>
          prev
            .map((x) => (x.id === editingStudioId ? (data as Studio) : x))
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        )
        showToast(`Studio ${cleanName} diperbarui`)
      } else {
        const id = slugifyId(cleanName)
        const { data, error } = await (supabase.from('studios') as any)
          .insert({ id, ...payload })
          .select('*')
          .single()
        if (error) throw new Error(error.message)
        setStudios((prev) =>
          [...prev, data as Studio].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        )
        showToast(`Studio ${cleanName} ditambahkan`)
      }
      setStudioModalOpen(false)
    } catch (err: any) {
      showToast(`Gagal simpan studio: ${err?.message || 'Error'}`, 'err')
    } finally {
      setSavingStudio(false)
    }
  }

  const handleToggleStudio = async (s: Studio) => {
    setSavingId(s.id)
    const { error } = await (supabase.from('studios') as any)
      .update({ is_active: !s.is_active })
      .eq('id', s.id)
    setSavingId(null)
    if (error) {
      showToast(`Gagal update studio: ${error.message}`, 'err')
      return
    }
    setStudios((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_active: !s.is_active } : x)))
    showToast(`Studio ${s.name} ${!s.is_active ? 'dibuka' : 'ditutup'}`)
  }

  const handleDeleteStudio = async (s: Studio) => {
    if (!window.confirm(`Hapus ruangan studio "${s.name}" secara permanen dari database?`)) return
    setSavingId(s.id)
    const { error } = await (supabase.from('studios') as any).delete().eq('id', s.id)
    setSavingId(null)
    if (error) {
      showToast(`Gagal hapus studio: ${error.message}`, 'err')
      return
    }
    setStudios((prev) => prev.filter((x) => x.id !== s.id))
    showToast(`Studio ${s.name} dihapus`)
  }

  // ── Product CRUD ──
  const openAddProduct = () => {
    setEditingProdId(null)
    setPrName('')
    setPrKategori(existingCategories[0] || 'Basic')
    setPrDeskripsi('')
    setPrTipeHarga('normal')
    setPrHargaDasar('0')
    setPrTier1('')
    setPrTier2('')
    setPrTier3('')
    setPrTierLebih('')
    setPrPricingBasis('qty')
    setPrMaxOrang('2')
    setPrIsAddon(false)
    setPrDefaultBw(false)
    setPrIsActive(true)
    setProdModalOpen(true)
  }

  const openEditProduct = (p: Product) => {
    setEditingProdId(p.id)
    setPrName(p.nama || '')
    setPrKategori(p.kategori || 'Basic')
    setPrDeskripsi(p.deskripsi || '')
    setPrTipeHarga(p.tipe_harga || 'normal')
    setPrHargaDasar(String(p.harga_dasar ?? 0))
    setPrTier1(p.tier_1 != null ? String(p.tier_1) : '')
    setPrTier2(p.tier_2 != null ? String(p.tier_2) : '')
    setPrTier3(p.tier_3 != null ? String(p.tier_3) : '')
    setPrTierLebih(p.tier_lebih != null ? String(p.tier_lebih) : '')
    setPrPricingBasis(p.pricing_basis || 'qty')
    setPrMaxOrang(String(p.max_orang ?? 2))
    setPrIsAddon(Boolean(p.is_addon))
    setPrDefaultBw(Boolean(p.default_bw))
    setPrIsActive(Boolean(p.is_active))
    setProdModalOpen(true)
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = prName.trim()
    if (!cleanName) return
    setSavingProd(true)
    const parseOptNum = (v: string) => {
      const cleaned = v.replace(/\D/g, '')
      return cleaned === '' ? null : parseInt(cleaned, 10)
    }
    const hargaNum = parseInt(prHargaDasar.replace(/\D/g, ''), 10) || 0
    const payload: Record<string, any> = {
      nama: cleanName,
      kategori: prKategori.trim() || 'Umum',
      deskripsi: prDeskripsi.trim() || null,
      tipe_harga: prTipeHarga,
      harga_dasar: hargaNum,
      tier_1: prTipeHarga === 'bertingkat' ? parseOptNum(prTier1) : null,
      tier_2: prTipeHarga === 'bertingkat' ? parseOptNum(prTier2) : null,
      tier_3: prTipeHarga === 'bertingkat' ? parseOptNum(prTier3) : null,
      tier_lebih: prTipeHarga === 'bertingkat' ? parseOptNum(prTierLebih) : null,
      pricing_basis: prPricingBasis,
      max_orang: Math.max(1, parseInt(prMaxOrang, 10) || 1),
      is_addon: prIsAddon,
      default_bw: prDefaultBw,
      is_active: prIsActive,
    }
    try {
      if (editingProdId !== null) {
        const { data, error } = await (supabase.from('products') as any)
          .update(payload)
          .eq('id', editingProdId)
          .select('*')
          .single()
        if (error) throw new Error(error.message)
        const updated = data as Product
        setProducts((prev) => prev.map((x) => (x.id === editingProdId ? updated : x)))
        setEditingPrice((prev) => ({ ...prev, [updated.id]: String(updated.harga_dasar ?? 0) }))
        showToast(`Produk ${cleanName} diperbarui`)
      } else {
        const { data, error } = await (supabase.from('products') as any)
          .insert(payload)
          .select('*')
          .single()
        if (error) throw new Error(error.message)
        const created = data as Product
        setProducts((prev) => [...prev, created])
        setEditingPrice((prev) => ({ ...prev, [created.id]: String(created.harga_dasar ?? 0) }))
        showToast(`Produk ${cleanName} ditambahkan`)
      }
      setProdModalOpen(false)
    } catch (err: any) {
      showToast(`Gagal simpan produk: ${err?.message || 'Error'}`, 'err')
    } finally {
      setSavingProd(false)
    }
  }

  const handleToggleProduct = async (p: Product) => {
    setSavingId(p.id)
    const { error } = await (supabase.from('products') as any)
      .update({ is_active: !p.is_active })
      .eq('id', p.id)
    setSavingId(null)
    if (error) {
      showToast(`Gagal update produk: ${error.message}`, 'err')
      return
    }
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)))
    showToast(`${p.nama} ${!p.is_active ? 'diaktifkan' : 'dinonaktifkan'}`)
  }

  const handleSaveProductPrice = async (p: Product) => {
    const num = parseInt((editingPrice[p.id] || '').replace(/\D/g, ''), 10)
    if (Number.isNaN(num) || num < 0) return
    setSavingId(p.id)
    const { error } = await (supabase.from('products') as any)
      .update({ harga_dasar: num })
      .eq('id', p.id)
    setSavingId(null)
    if (error) {
      showToast(`Gagal update harga: ${error.message}`, 'err')
      return
    }
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, harga_dasar: num } : x)))
    showToast(`Harga ${p.nama} diperbarui`)
  }

  const handleDeleteProduct = async (p: Product) => {
    if (!window.confirm(`Hapus produk "${p.nama}" dari database pricelist studio?`)) return
    setSavingId(p.id)
    const { error } = await (supabase.from('products') as any).delete().eq('id', p.id)
    setSavingId(null)
    if (error) {
      showToast(`Gagal hapus produk: ${error.message}`, 'err')
      return
    }
    setProducts((prev) => prev.filter((x) => x.id !== p.id))
    showToast(`Produk ${p.nama} dihapus`)
  }

  return (
    <div>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 20,
            zIndex: 1100,
            padding: '10px 16px',
            borderRadius: 12,
            background: toast.type === 'err' ? '#991B1B' : 'var(--mera-accent)',
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            boxShadow: 'var(--mera-shadow-md)',
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Centered 50/50 Logo Switcher (Identical to Finance) */}
      <div className="owner-subtabs-bar owner-finance-switcher-wrap">
        <div className="owner-segmented owner-finance-switcher">
          <button
            type="button"
            className={`owner-seg-btn ${subTab === 'studio' ? 'active' : ''}`}
            onClick={() => setSubTab('studio')}
            aria-label="Setting Méra Studio"
          >
            <img
              src={theme === 'dark' ? '/mera-logo-white.png' : '/mera-logo-maroon.png'}
              alt="Méra"
              className="owner-finance-tab-logo-mera"
            />
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${subTab === 'hause' ? 'active' : ''}`}
            onClick={() => setSubTab('hause')}
            aria-label="Setting Méra Hause"
          >
            <img
              src="/mera%20hause%20logo.png"
              alt="Méra Hause"
              className="owner-unit-logo-hause owner-finance-tab-logo-hause"
            />
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════ */}
      {/* 1. MÉRA STUDIO: STUDIO MANAGEMENT + PRODUCT MGMT    */}
      {/* ═══════════════════════════════════════════════════ */}
      {subTab === 'studio' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Studio Management (Status Ruangan — Full CRUD) */}
          <div className="owner-card">
            <div className="owner-section-head" style={{ flexWrap: 'wrap' }}>
              <div className="owner-section-title">
                <Camera size={15} /> Studio Management · Ruangan ({studios.length})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <button
                  type="button"
                  className="owner-btn-primary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={openAddStudio}
                >
                  <Plus size={13} />
                  <span>Tambah Studio</span>
                </button>
                <button
                  type="button"
                  className="owner-icon-btn"
                  style={{ padding: '7px 9px' }}
                  onClick={loadData}
                  disabled={loading}
                  title="Refresh"
                >
                  <RefreshCw size={13} className={loading ? 'spin' : undefined} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 10 }}>
              {studios.map((s) => {
                const thumb = getStudioPreviewPhoto(s)
                return (
                <div
                  key={s.id}
                  style={{
                    padding: 10,
                    borderRadius: 13,
                    background: 'var(--mera-surface-raised)',
                    border: '1px solid var(--mera-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 11,
                  }}
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt={s.name}
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 10,
                        objectFit: 'cover',
                        objectPosition: 'center 22%',
                        flexShrink: 0,
                        display: 'block',
                        filter: s.is_active ? 'none' : 'grayscale(0.85) opacity(0.65)',
                      }}
                    />
                  )}

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                      {s.is_active ? 'Aktif' : 'Nonaktif'} · #{s.sort_order}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className={`owner-pill ${s.is_active ? 'success' : 'danger'}`}
                      style={{ border: 'none', cursor: 'pointer', padding: '4px 9px' }}
                      disabled={savingId === s.id}
                      onClick={() => handleToggleStudio(s)}
                    >
                      {s.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      className="owner-icon-btn"
                      style={{ padding: '5px 7px' }}
                      onClick={() => openEditStudio(s)}
                      title={`Edit ${s.name}`}
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      type="button"
                      className="owner-icon-btn danger"
                      style={{ padding: '5px 7px' }}
                      disabled={savingId === s.id}
                      onClick={() => handleDeleteStudio(s)}
                      title={`Hapus ${s.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                )
              })}
            </div>
          </div>

          {/* Product Management (Pricelist Studio — Full CRUD) */}
          <div className="owner-card">
            <div className="owner-section-head" style={{ flexWrap: 'wrap' }}>
              <div className="owner-section-title">
                <Package size={15} /> Product Management · Pricelist Studio ({filteredProducts.length})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', minWidth: 180, flex: '1 1 200px' }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--mera-text-tertiary)',
                    }}
                  />
                  <input
                    type="text"
                    className="owner-input"
                    placeholder="Cari produk / kategori..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    style={{ padding: '7px 10px 7px 30px', fontSize: 12.5 }}
                  />
                </div>
                <button
                  type="button"
                  className="owner-btn-primary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={openAddProduct}
                >
                  <Plus size={13} />
                  <span>Tambah Produk</span>
                </button>
              </div>
            </div>

            <div className="owner-table-wrap">
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Kategori</th>
                    <th>Harga</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const edited = editingPrice[p.id] ?? String(p.harga_dasar ?? 0)
                    const isDirty = Number(edited) !== Number(p.harga_dasar)
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.nama}</div>
                          <div style={{ fontSize: 11, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
                            {p.is_addon ? 'Add-on' : `Paket · Max ${p.max_orang} org`}
                            {p.default_bw ? ' · B&W' : ''}
                          </div>
                        </td>
                        <td style={{ color: 'var(--mera-text-secondary)' }}>{p.kategori}</td>
                        <td>
                          {p.tipe_harga === 'normal' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, maxWidth: 170 }}>
                              <input
                                type="number"
                                className="owner-input"
                                value={edited}
                                onChange={(e) =>
                                  setEditingPrice((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                style={{ padding: '6px 9px', fontSize: 12.5 }}
                              />
                              {isDirty && (
                                <button
                                  type="button"
                                  className="owner-btn-primary"
                                  style={{ padding: '6px 9px' }}
                                  disabled={savingId === p.id}
                                  onClick={() => handleSaveProductPrice(p)}
                                  title="Simpan harga"
                                >
                                  <Save size={13} />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                              Tier: {fmtRp(p.tier_1 || 0)}
                              {p.tier_2 ? ` / ${fmtRp(p.tier_2)}` : ''}
                              {p.tier_3 ? ` / ${fmtRp(p.tier_3)}` : ''}
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`owner-pill ${p.is_active ? 'success' : 'danger'}`}
                            style={{ border: 'none', cursor: 'pointer', padding: '5px 10px' }}
                            disabled={savingId === p.id}
                            onClick={() => handleToggleProduct(p)}
                          >
                            {p.is_active ? (
                              <>
                                <Check size={11} /> Aktif
                              </>
                            ) : (
                              'Nonaktif'
                            )}
                          </button>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className="owner-icon-btn"
                              style={{ padding: '5px 8px', fontSize: 11.5 }}
                              onClick={() => openEditProduct(p)}
                              title={`Edit ${p.nama}`}
                            >
                              <Edit3 size={12} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="owner-icon-btn danger"
                              style={{ padding: '5px 7px' }}
                              disabled={savingId === p.id}
                              onClick={() => handleDeleteProduct(p)}
                              title={`Hapus ${p.nama}`}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ecosystem Links */}
          <div className="owner-card">
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Settings size={15} /> Ekosistem Domain Méra OS
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <a
                href="https://meraselfstudio.com"
                target="_blank"
                rel="noreferrer"
                className="owner-icon-btn"
                style={{ textDecoration: 'none' }}
              >
                <span>Customer Portal (meraselfstudio.com)</span>
                <ExternalLink size={13} />
              </a>
              <a
                href="https://os.meraselfstudio.com"
                target="_blank"
                rel="noreferrer"
                className="owner-icon-btn"
                style={{ textDecoration: 'none' }}
              >
                <span>Studio POS (os.meraselfstudio.com)</span>
                <ExternalLink size={13} />
              </a>
              <a
                href="https://hause.meraselfstudio.com"
                target="_blank"
                rel="noreferrer"
                className="owner-icon-btn"
                style={{ textDecoration: 'none' }}
              >
                <span>Méra Hause POS (hause.meraselfstudio.com)</span>
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* 2. MÉRA HAUSE: PRODUCT MANAGEMENT + PRINTER/STRUK   */}
      {/* ═══════════════════════════════════════════════════ */}
      {subTab === 'hause' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div className="owner-segmented">
              <button
                type="button"
                className={`owner-seg-btn ${hauseSub === 'products' ? 'active' : ''}`}
                onClick={() => setHauseSub('products')}
              >
                <Package size={13} /> Product Management
              </button>
              <button
                type="button"
                className={`owner-seg-btn ${hauseSub === 'printer' ? 'active' : ''}`}
                onClick={() => setHauseSub('printer')}
              >
                <Printer size={13} /> Printer &amp; Struk
              </button>
            </div>
          </div>

          <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
            {hauseSub === 'products' ? (
              <CafeProductManagementView
                role="owner"
                onBack={() => setHauseSub('printer')}
              />
            ) : (
              <CafeSettingsView
                staffName="Owner"
                role="owner"
                theme={theme}
                onToggleTheme={onToggleTheme}
                onOpenAttendance={onOpenAttendance}
                onOpenMembers={onOpenMembers}
                onLogout={onLogout}
              />
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* MODAL: ADD / EDIT STUDIO ROOM                       */}
      {/* ═══════════════════════════════════════════════════ */}
      {studioModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.62)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000,
          }}
          onClick={() => setStudioModalOpen(false)}
        >
          <div
            className="owner-card"
            style={{ width: '100%', maxWidth: 460, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Camera size={16} /> {editingStudioId ? 'Edit Ruangan Studio' : 'Tambah Ruangan Studio'}
              </div>
              <button
                type="button"
                className="owner-icon-btn"
                style={{ padding: 6 }}
                onClick={() => setStudioModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveStudio} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Nama Studio
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Contoh: Basic Studio"
                  value={stName}
                  onChange={(e) => setStName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Deskripsi (opsional)
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Deskripsi singkat ruangan..."
                  value={stDesc}
                  onChange={(e) => setStDesc(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Urutan
                  </label>
                  <input
                    type="number"
                    className="owner-input"
                    value={stSortOrder}
                    onChange={(e) => setStSortOrder(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Grup Slot Bersama (opsional)
                  </label>
                  <input
                    type="text"
                    className="owner-input"
                    placeholder="Kosongkan jika slot terpisah"
                    value={stSharedGroup}
                    onChange={(e) => setStSharedGroup(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Kategori Produk Diizinkan (pisahkan koma, opsional)
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Contoh: Basic, Group"
                  value={stCategories}
                  onChange={(e) => setStCategories(e.target.value)}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={stActive}
                  onChange={(e) => setStActive(e.target.checked)}
                />
                Aktif di Portal Booking
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="owner-icon-btn" onClick={() => setStudioModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className="owner-btn-primary" disabled={savingStudio}>
                  <Save size={14} />
                  <span>{savingStudio ? 'Menyimpan...' : 'Simpan Studio'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* MODAL: ADD / EDIT STUDIO PRODUCT                    */}
      {/* ═══════════════════════════════════════════════════ */}
      {prodModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.62)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000,
          }}
          onClick={() => setProdModalOpen(false)}
        >
          <div
            className="owner-card"
            style={{ width: '100%', maxWidth: 500, maxHeight: '88dvh', overflowY: 'auto', padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Package size={16} /> {editingProdId !== null ? 'Edit Produk Studio' : 'Tambah Produk Studio'}
              </div>
              <button
                type="button"
                className="owner-icon-btn"
                style={{ padding: 6 }}
                onClick={() => setProdModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Nama Produk / Paket
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Contoh: Basic Studio (2 Orang)"
                  value={prName}
                  onChange={(e) => setPrName(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Kategori
                  </label>
                  <input
                    type="text"
                    list="studio-prod-categories"
                    className="owner-input"
                    value={prKategori}
                    onChange={(e) => setPrKategori(e.target.value)}
                    required
                  />
                  <datalist id="studio-prod-categories">
                    {existingCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Tipe Harga
                  </label>
                  <select
                    className="owner-select"
                    value={prTipeHarga}
                    onChange={(e) => setPrTipeHarga(e.target.value as TipeHarga)}
                  >
                    <option value="normal">Normal (Tetap)</option>
                    <option value="bertingkat">Bertingkat (Tier)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Deskripsi (opsional)
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Keterangan singkat paket / add-on..."
                  value={prDeskripsi}
                  onChange={(e) => setPrDeskripsi(e.target.value)}
                />
              </div>

              {prTipeHarga === 'normal' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Harga Dasar (Rp)
                    </label>
                    <input
                      type="number"
                      className="owner-input"
                      value={prHargaDasar}
                      onChange={(e) => setPrHargaDasar(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Maks. Orang
                    </label>
                    <input
                      type="number"
                      className="owner-input"
                      value={prMaxOrang}
                      onChange={(e) => setPrMaxOrang(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Tier 1 (Rp)
                      </label>
                      <input type="number" className="owner-input" value={prTier1} onChange={(e) => setPrTier1(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Tier 2 (Rp)
                      </label>
                      <input type="number" className="owner-input" value={prTier2} onChange={(e) => setPrTier2(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Tier 3 (Rp)
                      </label>
                      <input type="number" className="owner-input" value={prTier3} onChange={(e) => setPrTier3(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Tier Lebih / Tambahan (Rp)
                      </label>
                      <input type="number" className="owner-input" value={prTierLebih} onChange={(e) => setPrTierLebih(e.target.value)} />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Basis Hitung Tier
                      </label>
                      <select
                        className="owner-select"
                        value={prPricingBasis}
                        onChange={(e) => setPrPricingBasis(e.target.value as 'qty' | 'pax')}
                      >
                        <option value="qty">Per Qty (Unit / Print)</option>
                        <option value="pax">Per Pax (Orang)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                        Maks. Orang
                      </label>
                      <input type="number" className="owner-input" value={prMaxOrang} onChange={(e) => setPrMaxOrang(e.target.value)} />
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, paddingTop: 4 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input type="checkbox" checked={prIsActive} onChange={(e) => setPrIsActive(e.target.checked)} />
                  Aktif
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input type="checkbox" checked={prIsAddon} onChange={(e) => setPrIsAddon(e.target.checked)} />
                  Add-on
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input type="checkbox" checked={prDefaultBw} onChange={(e) => setPrDefaultBw(e.target.checked)} />
                  Default B&amp;W
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="owner-icon-btn" onClick={() => setProdModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className="owner-btn-primary" disabled={savingProd}>
                  <Save size={14} />
                  <span>{savingProd ? 'Menyimpan...' : 'Simpan Produk'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
