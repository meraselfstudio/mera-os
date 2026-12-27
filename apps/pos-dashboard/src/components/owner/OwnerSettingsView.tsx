import React, { useCallback, useEffect, useState } from 'react'
import {
  Camera,
  Check,
  Coffee,
  ExternalLink,
  Package,
  RefreshCw,
  Save,
  Settings,
  Users,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Crew, Product, Studio } from '@mera/supabase'
import { isCafeCrew } from '../AttendanceBoard'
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

type SettingsTab = 'studio' | 'crews' | 'hause'

export const OwnerSettingsView: React.FC<OwnerSettingsViewProps> = ({
  theme,
  onToggleTheme,
  onOpenAttendance,
  onOpenMembers,
  onLogout,
}) => {
  const [subTab, setSubTab] = useState<SettingsTab>('studio')
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState<Product[]>([])
  const [studios, setStudios] = useState<Studio[]>([])
  const [crews, setCrews] = useState<Crew[]>([])
  const [editingPrice, setEditingPrice] = useState<Record<number, string>>({})
  const [savingId, setSavingId] = useState<string | number | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2400)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [prodRes, studRes, crewRes] = await Promise.all([
        supabase.from('products').select('*').order('kategori', { ascending: true }).order('id', { ascending: true }),
        supabase.from('studios').select('*').order('sort_order', { ascending: true }),
        supabase.from('crew').select('*').order('nama', { ascending: true }),
      ])
      const prods = (prodRes.data || []) as Product[]
      setProducts(prods)
      const priceMap: Record<number, string> = {}
      prods.forEach((p) => {
        priceMap[p.id] = String(p.harga_dasar ?? 0)
      })
      setEditingPrice(priceMap)
      setStudios((studRes.data || []) as Studio[])
      setCrews((crewRes.data || []) as Crew[])
    } catch (err) {
      console.error('OwnerSettings load error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleToggleProduct = async (p: Product) => {
    setSavingId(p.id)
    const { error } = await (supabase.from('products') as any)
      .update({ is_active: !p.is_active })
      .eq('id', p.id)
    setSavingId(null)
    if (!error) {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)))
      showToast(`${p.nama} ${!p.is_active ? 'diaktifkan' : 'dinonaktifkan'}`)
    }
  }

  const handleSaveProductPrice = async (p: Product) => {
    const num = parseInt((editingPrice[p.id] || '').replace(/\D/g, ''), 10)
    if (Number.isNaN(num) || num < 0) return
    setSavingId(p.id)
    const { error } = await (supabase.from('products') as any)
      .update({ harga_dasar: num })
      .eq('id', p.id)
    setSavingId(null)
    if (!error) {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, harga_dasar: num } : x)))
      showToast(`Harga ${p.nama} diperbarui`)
    }
  }

  const handleToggleStudio = async (s: Studio) => {
    setSavingId(s.id)
    const { error } = await (supabase.from('studios') as any)
      .update({ is_active: !s.is_active })
      .eq('id', s.id)
    setSavingId(null)
    if (!error) {
      setStudios((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_active: !s.is_active } : x)))
      showToast(`Studio ${s.name} ${!s.is_active ? 'dibuka' : 'ditutup'}`)
    }
  }

  const handleToggleCrew = async (c: Crew) => {
    setSavingId(c.id)
    const { error } = await (supabase.from('crew') as any)
      .update({ is_active: !c.is_active })
      .eq('id', c.id)
    setSavingId(null)
    if (!error) {
      setCrews((prev) => prev.map((x) => (x.id === c.id ? { ...x, is_active: !c.is_active } : x)))
      showToast(`Status kru ${c.nama} diperbarui`)
    }
  }

  return (
    <div>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 20,
            zIndex: 60,
            padding: '10px 16px',
            borderRadius: 12,
            background: 'var(--mera-accent)',
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            boxShadow: 'var(--mera-shadow-md)',
          }}
        >
          {toast}
        </div>
      )}

      <div className="owner-subtabs-bar">
        <div className="owner-segmented">
          <button
            type="button"
            className={`owner-seg-btn ${subTab === 'studio' ? 'active' : ''}`}
            onClick={() => setSubTab('studio')}
          >
            <Camera size={14} /> Studio & Pricelist
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${subTab === 'crews' ? 'active' : ''}`}
            onClick={() => setSubTab('crews')}
          >
            <Users size={14} /> Manajemen Kru
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${subTab === 'hause' ? 'active' : ''}`}
            onClick={() => setSubTab('hause')}
          >
            <Coffee size={14} /> Setting Méra Hause
          </button>
        </div>

        {subTab !== 'hause' && (
          <button type="button" className="owner-icon-btn" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {subTab === 'studio' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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

          {/* Studios Toggle */}
          <div className="owner-card">
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Camera size={15} /> Status Ruangan Studio ({studios.length})
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {studios.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--mera-surface-raised)',
                    border: '1px solid var(--mera-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {s.emoji ? `${s.emoji} ` : ''}
                      {s.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>
                      {s.is_active ? 'Aktif di Portal Booking' : 'Nonaktif / Tutup'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`owner-pill ${s.is_active ? 'success' : 'danger'}`}
                    style={{ border: 'none', cursor: 'pointer', padding: '5px 10px' }}
                    disabled={savingId === s.id}
                    onClick={() => handleToggleStudio(s)}
                  >
                    {s.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Products & Pricing */}
          <div className="owner-card">
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Package size={15} /> Produk & Pricelist Studio ({products.length})
              </div>
            </div>
            <div className="owner-table-wrap">
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Kategori</th>
                    <th>Tipe</th>
                    <th>Harga Dasar</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const edited = editingPrice[p.id] ?? String(p.harga_dasar ?? 0)
                    const isDirty = Number(edited) !== Number(p.harga_dasar)
                    return (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 600 }}>{p.nama}</td>
                        <td style={{ color: 'var(--mera-text-secondary)' }}>{p.kategori}</td>
                        <td>
                          <span className="owner-pill studio">{p.tipe_harga}</span>
                        </td>
                        <td>
                          {p.tipe_harga === 'normal' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, maxWidth: 180 }}>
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
                              Bertingkat (T1: {fmtRp(p.tier_1 || 0)})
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
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'crews' && (
        <div className="owner-card">
          <div className="owner-section-head">
            <div className="owner-section-title">
              <Users size={15} /> Daftar Kru Studio & Méra Hause ({crews.length})
            </div>
          </div>
          <div className="owner-table-wrap">
            <table className="owner-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Tim</th>
                  <th>Role</th>
                  <th>Status Gaji</th>
                  <th>Aktif</th>
                </tr>
              </thead>
              <tbody>
                {crews.map((c) => {
                  const cafe = isCafeCrew(c)
                  return (
                    <tr key={c.id}>
                      <td style={{ fontWeight: 600 }}>{c.nama}</td>
                      <td>
                        <span className={`owner-pill ${cafe ? 'hause' : 'studio'}`}>
                          {cafe ? 'Méra Hause' : 'Studio'}
                        </span>
                      </td>
                      <td>{c.role}</td>
                      <td>{c.status_gaji}</td>
                      <td>
                        <button
                          type="button"
                          className={`owner-pill ${c.is_active ? 'success' : 'danger'}`}
                          style={{ border: 'none', cursor: 'pointer', padding: '5px 10px' }}
                          disabled={savingId === c.id}
                          onClick={() => handleToggleCrew(c)}
                        >
                          {c.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'hause' && (
        <div className="hause-root" style={{ borderRadius: 16, overflow: 'hidden' }}>
          <CafeSettingsView
            staffName="Owner"
            role="owner"
            theme={theme}
            onToggleTheme={onToggleTheme}
            onOpenAttendance={onOpenAttendance}
            onOpenMembers={onOpenMembers}
            onLogout={onLogout}
          />
        </div>
      )}
    </div>
  )
}
