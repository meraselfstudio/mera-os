import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { CafeCategory, CafeProduct } from './types'
import './cafePos.css'

const supabase = createPOSClient()

interface CafeProductManagementViewProps {
  role?: 'owner' | 'crew' | null
  onBack: () => void
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`
}

export const CafeProductManagementView: React.FC<CafeProductManagementViewProps> = ({
  role = 'crew',
  onBack,
}) => {
  const [categories, setCategories] = useState<CafeCategory[]>([])
  const [products, setProducts] = useState<CafeProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [selectedCatId, setSelectedCatId] = useState<string>('all')

  // Product Form Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formName, setFormName] = useState('')
  const [formCode, setFormCode] = useState('')
  const [formCatId, setFormCatId] = useState<string>('')
  const [formPrice, setFormPrice] = useState('')
  const [formCostPrice, setFormCostPrice] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formAvailable, setFormAvailable] = useState(true)

  // Quick Add Category state
  const [addingCat, setAddingCat] = useState(false)
  const [newCatName, setNewCatName] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2600)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: catData, error: catErr }, { data: prodData, error: prodErr }] = await Promise.all([
        (supabase.from('cafe_categories') as any).select('*').eq('is_active', true).order('sort_order'),
        (supabase.from('cafe_products') as any).select('*').order('sort_order').order('name'),
      ])
      if (catErr) throw catErr
      if (prodErr) throw prodErr
      setCategories((catData || []) as CafeCategory[])
      setProducts((prodData || []) as CafeProduct[])
    } catch (e: any) {
      showToast(`Gagal memuat produk: ${e?.message || 'error'}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const catNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  )

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (selectedCatId === 'unavailable') {
        if (p.is_available) return false
      } else if (selectedCatId !== 'all' && p.category_id !== selectedCatId) {
        return false
      }
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (catNameById.get(p.category_id || '') || '').toLowerCase().includes(q)
      )
    })
  }, [products, selectedCatId, search, catNameById])

  const unavailableCount = useMemo(
    () => products.filter((p) => !p.is_available).length,
    [products]
  )

  const openAddModal = () => {
    setEditingId(null)
    setFormName('')
    setFormCode('')
    setFormCatId(
      selectedCatId !== 'all' && selectedCatId !== 'unavailable'
        ? selectedCatId
        : categories[0]?.id || ''
    )
    setFormPrice('')
    setFormCostPrice('')
    setFormDescription('')
    setFormAvailable(true)
    setModalOpen(true)
  }

  const openEditModal = (prod: CafeProduct) => {
    setEditingId(prod.id)
    setFormName(prod.name)
    setFormCode(prod.code || '')
    setFormCatId(prod.category_id || categories[0]?.id || '')
    setFormPrice(String(prod.price || 0))
    setFormCostPrice(String(prod.cost_price || 0))
    setFormDescription(prod.description || '')
    setFormAvailable(prod.is_available)
    setModalOpen(true)
  }

  const handleToggleAvailable = async (prod: CafeProduct) => {
    const next = !prod.is_available
    setProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, is_available: next } : p)))
    try {
      const { error } = await (supabase.from('cafe_products') as any)
        .update({ is_available: next })
        .eq('id', prod.id)
      if (error) throw error
      showToast(`${prod.name} → ${next ? 'Tersedia' : 'Habis'}`)
    } catch (e: any) {
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, is_available: prod.is_available } : p)))
      showToast(`Gagal update: ${e?.message || 'error'}`)
    }
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = formName.trim()
    const price = parseInt(formPrice.replace(/\D/g, ''), 10) || 0
    const costPrice = parseInt(formCostPrice.replace(/\D/g, ''), 10) || 0
    if (!cleanName) {
      showToast('Nama produk wajib diisi')
      return
    }
    if (price <= 0) {
      showToast('Harga jual harus > 0')
      return
    }

    setSaving(true)
    try {
      const payload: Record<string, any> = {
        name: cleanName,
        code: formCode.trim().toUpperCase() || null,
        category_id: formCatId || null,
        price,
        description: formDescription.trim() || null,
        is_available: formAvailable,
      }
      if (role === 'owner') {
        payload.cost_price = costPrice
      }

      if (editingId) {
        const { data, error } = await (supabase.from('cafe_products') as any)
          .update(payload)
          .eq('id', editingId)
          .select('*')
          .single()
        if (error) throw error
        setProducts((prev) => prev.map((p) => (p.id === editingId ? (data as CafeProduct) : p)))
        showToast(`${cleanName} diperbarui`)
      } else {
        const maxSort = products.reduce((m, p) => Math.max(m, Number(p.sort_order) || 0), 0)
        const { data, error } = await (supabase.from('cafe_products') as any)
          .insert({ ...payload, sort_order: maxSort + 1 })
          .select('*')
          .single()
        if (error) throw error
        setProducts((prev) => [...prev, data as CafeProduct])
        showToast(`${cleanName} ditambahkan`)
      }
      setModalOpen(false)
    } catch (e: any) {
      showToast(`Gagal menyimpan: ${e?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteProduct = async (prod: CafeProduct) => {
    if (!window.confirm(`Hapus produk "${prod.name}" dari menu POS?`)) return
    setSaving(true)
    try {
      const { error } = await (supabase.from('cafe_products') as any).delete().eq('id', prod.id)
      if (error) throw error
      setProducts((prev) => prev.filter((p) => p.id !== prod.id))
      setModalOpen(false)
      showToast(`${prod.name} dihapus`)
    } catch (e: any) {
      showToast(`Gagal menghapus: ${e?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newCatName.trim().toUpperCase()
    if (!clean) return
    setSaving(true)
    try {
      const maxSort = categories.reduce((m, c) => Math.max(m, Number(c.sort_order) || 0), 0)
      const { data, error } = await (supabase.from('cafe_categories') as any)
        .insert({ name: clean, sort_order: maxSort + 1, is_active: true })
        .select('*')
        .single()
      if (error) throw error
      setCategories((prev) => [...prev, data as CafeCategory])
      setNewCatName('')
      setAddingCat(false)
      showToast(`Kategori ${clean} ditambahkan`)
    } catch (e: any) {
      showToast(`Gagal menambah kategori: ${e?.message || 'error'}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      style={{
        padding: '14px 12px 108px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        maxWidth: '680px',
        margin: '0 auto',
        width: '100%',
      }}
    >
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '16px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#261815',
            color: '#FAF6F0',
            border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
            zIndex: 9999,
            maxWidth: '90vw',
          }}
        >
          {toast}
        </div>
      )}

      {/* Top Header with Back Button */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={onBack}
            className="hause-icon-pill"
            style={{ padding: '7px 10px' }}
            title="Kembali ke Setting"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--hause-ink)' }}>
              Product Management
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)' }}>
              {products.length} menu · {unavailableCount} habis
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={loadData}
            className="hause-icon-pill"
            title="Refresh"
          >
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="hause-btn-primary"
            style={{
              padding: '8px 12px',
              fontSize: '12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Plus size={14} /> Tambah
          </button>
        </div>
      </div>

      {/* Search + Category Pills */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--hause-ink-soft)',
            }}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama menu atau SKU..."
            className="hause-search-input"
          />
        </div>

        <div className="hause-cat-strip">
          <button
            type="button"
            onClick={() => setSelectedCatId('all')}
            className={`hause-cat-pill${selectedCatId === 'all' ? ' is-active' : ''}`}
          >
            Semua ({products.length})
          </button>
          {unavailableCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedCatId('unavailable')}
              className={`hause-cat-pill${selectedCatId === 'unavailable' ? ' is-active' : ''}`}
            >
              Habis ({unavailableCount})
            </button>
          )}
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCatId(cat.id)}
              className={`hause-cat-pill${selectedCatId === cat.id ? ' is-active' : ''}`}
            >
              {cat.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAddingCat((v) => !v)}
            className="hause-cat-pill"
            style={{ borderStyle: 'dashed' }}
          >
            + Kategori
          </button>
        </div>

        {addingCat && (
          <form
            onSubmit={handleAddCategory}
            className="hause-card"
            style={{ padding: '10px', display: 'flex', gap: '6px', alignItems: 'center' }}
          >
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nama kategori baru (cth: PASTRY)"
              className="hause-input"
              style={{ flex: 1, padding: '8px 10px', fontSize: '12.5px' }}
              autoFocus
            />
            <button
              type="submit"
              disabled={saving || !newCatName.trim()}
              className="hause-btn-primary"
              style={{ padding: '8px 12px', fontSize: '12px' }}
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setAddingCat(false)}
              style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-soft)', cursor: 'pointer', padding: '4px' }}
            >
              <X size={15} />
            </button>
          </form>
        )}
      </div>

      {/* Product List Card */}
      <div className="hause-card" style={{ padding: '6px 14px', display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--hause-ink-soft)', fontSize: '12.5px' }}>
            Memuat daftar produk...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--hause-ink-soft)', fontSize: '12.5px' }}>
            Tidak ada produk ditemukan.
          </div>
        ) : (
          filteredProducts.map((prod, idx) => (
            <div
              key={prod.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 0',
                borderTop: idx > 0 ? '1px solid var(--hause-border)' : 'none',
                opacity: prod.is_available ? 1 : 0.55,
              }}
            >
              <div
                onClick={() => openEditModal(prod)}
                style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 700,
                      color: 'var(--hause-ink)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {prod.name}
                  </span>
                  {!prod.is_available && (
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '999px',
                        background: 'var(--hause-danger-soft)',
                        color: 'var(--hause-danger)',
                        flexShrink: 0,
                      }}
                    >
                      Habis
                    </span>
                  )}
                </div>

                <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-soft)', marginTop: '2px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, color: 'var(--hause-price)' }} className="hause-num">
                    {fmtRp(prod.price)}
                  </span>
                  {role === 'owner' && Number(prod.cost_price) > 0 && (
                    <span className="hause-num">· HPP {fmtRp(Number(prod.cost_price))}</span>
                  )}
                  <span>· {catNameById.get(prod.category_id || '') || 'Lainnya'}</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                {/* Quick Availability Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={prod.is_available}
                  onClick={() => handleToggleAvailable(prod)}
                  title={prod.is_available ? 'Tandai Habis' : 'Tandai Tersedia'}
                  style={{
                    width: '38px',
                    height: '22px',
                    borderRadius: '999px',
                    border: 'none',
                    padding: '2px',
                    background: prod.is_available ? 'var(--hause-emerald)' : 'var(--hause-border-strong)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: prod.is_available ? 'flex-end' : 'flex-start',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <span
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '999px',
                      background: '#fff',
                      display: 'block',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                    }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(prod)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--hause-ink-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title="Edit Produk"
                >
                  <Edit3 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.68)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleSaveProduct}
            className="hause-card"
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--hause-surface-elevated)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Package size={16} color="var(--hause-price)" />
                {editingId ? 'Edit Produk' : 'Tambah Produk Baru'}
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer', padding: '2px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                Nama Menu *
              </label>
              <input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="cth: Kopi Susu Aren"
                className="hause-input"
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                  Kategori
                </label>
                <select
                  value={formCatId}
                  onChange={(e) => setFormCatId(e.target.value)}
                  className="hause-input"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                  Kode SKU
                </label>
                <input
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="ESPRS-KS"
                  className="hause-input"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: role === 'owner' ? '1fr 1fr' : '1fr', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                  Harga Jual (Rp) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value.replace(/\D/g, ''))}
                  placeholder="23000"
                  className="hause-input hause-num"
                  style={{ fontWeight: 800 }}
                  required
                />
              </div>
              {role === 'owner' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                    HPP / Modal (Rp)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={formCostPrice}
                    onChange={(e) => setFormCostPrice(e.target.value.replace(/\D/g, ''))}
                    placeholder="9500"
                    className="hause-input hause-num"
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                Catatan / Deskripsi
              </label>
              <input
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Opsional..."
                className="hause-input"
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--hause-surface-soft)',
              }}
            >
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                Tersedia di Kasir
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={formAvailable}
                onClick={() => setFormAvailable((v) => !v)}
                style={{
                  width: '40px',
                  height: '22px',
                  borderRadius: '999px',
                  border: 'none',
                  padding: '2px',
                  background: formAvailable ? 'var(--hause-emerald)' : 'var(--hause-border-strong)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: formAvailable ? 'flex-end' : 'flex-start',
                }}
              >
                <span style={{ width: '18px', height: '18px', borderRadius: '999px', background: '#fff', display: 'block' }} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              {editingId && role === 'owner' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const target = products.find((p) => p.id === editingId)
                    if (target) handleDeleteProduct(target)
                  }}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(197, 48, 48, 0.3)',
                    background: 'var(--hause-danger-soft)',
                    color: 'var(--hause-danger)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  title="Hapus Produk"
                >
                  <Trash2 size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="hause-btn-secondary"
                style={{ flex: 1, padding: '10px', fontSize: '12.5px' }}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="hause-btn-primary"
                style={{
                  flex: 1.5,
                  padding: '10px',
                  fontSize: '12.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Check size={15} /> {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
