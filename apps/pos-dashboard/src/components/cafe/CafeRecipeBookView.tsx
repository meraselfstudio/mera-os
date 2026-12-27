import React, { useMemo, useState } from 'react'
import {
  BookOpen,
  ChefHat,
  Coffee,
  CakeSlice,
  Package,
  Search,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Check,
  RotateCcw,
  Plus,
  X,
  Trash2,
} from 'lucide-react'
import './cafePos.css'
import {
  HAUSE_MASTER_INGREDIENTS,
  HAUSE_RECIPE_CARDS,
  type HauseRecipeCard,
} from './hauseRecipesData'

interface CafeRecipeBookViewProps {
  role?: 'owner' | 'crew' | null
}

type BookSection = 'recipes' | 'ingredients'
type RecipeFilter = 'ALL' | 'BAR' | 'BAR_PREP' | 'KITCHEN' | 'KITCHEN_PREP' | 'BAKING'
type IngFilter = 'ALL' | 'BAR' | 'KITCHEN' | 'CAKE'

const CUSTOM_RECIPES_KEY = 'mera_hause_custom_recipes_v1'
const BATCH_OPTIONS = [1, 2, 3, 5, 10] as const

function fmtQty(n: number): string {
  const rounded = Math.round(n * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function loadCustomRecipes(): HauseRecipeCard[] {
  try {
    const raw = localStorage.getItem(CUSTOM_RECIPES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export const CafeRecipeBookView: React.FC<CafeRecipeBookViewProps> = ({ role = 'crew' }) => {
  const [section, setSection] = useState<BookSection>('recipes')
  const [recipeFilter, setRecipeFilter] = useState<RecipeFilter>('ALL')
  const [ingFilter, setIngFilter] = useState<IngFilter>('ALL')
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(HAUSE_RECIPE_CARDS[0]?.id ?? null)

  // Batch multiplier & interactive checklist per recipe
  const [batchMap, setBatchMap] = useState<Record<string, number>>({})
  const [checkedMap, setCheckedMap] = useState<Record<string, Record<string, boolean>>>({})
  const [zoomPhoto, setZoomPhoto] = useState<{ title: string; url: string } | null>(null)

  // Custom recipes (localStorage)
  const [customRecipes, setCustomRecipes] = useState<HauseRecipeCard[]>(() => loadCustomRecipes())
  const [showAddModal, setShowAddModal] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newStation, setNewStation] = useState<'BAR' | 'KITCHEN' | 'BAKING'>('BAR')
  const [newIsPrep, setNewIsPrep] = useState(false)
  const [newIngredientsText, setNewIngredientsText] = useState('')
  const [newInstructionsText, setNewInstructionsText] = useState('')

  const allRecipes = useMemo(() => [...customRecipes, ...HAUSE_RECIPE_CARDS], [customRecipes])

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allRecipes.filter((r) => {
      if (recipeFilter === 'BAR' && !(r.station === 'BAR' && !r.is_prep)) return false
      if (recipeFilter === 'BAR_PREP' && !(r.station === 'BAR' && r.is_prep)) return false
      if (recipeFilter === 'KITCHEN' && !(r.station === 'KITCHEN' && !r.is_prep)) return false
      if (recipeFilter === 'KITCHEN_PREP' && !(r.station === 'KITCHEN' && r.is_prep)) return false
      if (recipeFilter === 'BAKING' && r.station !== 'BAKING') return false
      if (!q) return true
      return (
        r.title.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      )
    })
  }, [allRecipes, recipeFilter, search])

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase()
    return HAUSE_MASTER_INGREDIENTS.filter((ing) => {
      if (ingFilter !== 'ALL' && ing.station !== ingFilter) return false
      if (!q) return true
      return (
        ing.name.toLowerCase().includes(q) ||
        ing.brand.toLowerCase().includes(q) ||
        ing.category.toLowerCase().includes(q) ||
        ing.code.toLowerCase().includes(q)
      )
    })
  }, [ingFilter, search])

  const toggleCheck = (recipeId: string, itemKey: string) => {
    setCheckedMap((prev) => ({
      ...prev,
      [recipeId]: {
        ...(prev[recipeId] || {}),
        [itemKey]: !prev[recipeId]?.[itemKey],
      },
    }))
  }

  const resetChecklist = (recipeId: string) => {
    setCheckedMap((prev) => {
      const copy = { ...prev }
      delete copy[recipeId]
      return copy
    })
  }

  const handleSaveCustomRecipe = () => {
    if (!newTitle.trim()) return
    const parsedIngs = newIngredientsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        // Format: "Nama Bahan - 30 ml" or "Nama Bahan: 30ml" or just "Nama Bahan"
        const parts = line.split(/[-:]/).map((p) => p.trim())
        const name = parts[0] || line
        const qtyStr = parts[1] || ''
        const m = qtyStr.match(/^([\d.,]+)\s*(.*)$/)
        const qty = m ? parseFloat(m[1].replace(',', '.')) || 0 : 0
        const unit = m ? m[2].trim() : ''
        return {
          name,
          item_price: 0,
          pack_size: 0,
          pack_unit: unit,
          qty,
          qty_raw: qtyStr || 'secukupnya',
          unit,
          cost: 0,
        }
      })

    const parsedSteps = newInstructionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)

    const created: HauseRecipeCard = {
      id: `custom-${Date.now()}`,
      title: newTitle.trim(),
      station: newStation,
      is_prep: newIsPrep,
      ingredients: parsedIngs,
      ingredient_cost: 0,
      tax_service: 0,
      cost_price: 0,
      selling_price: 0,
      margin: 0,
      yield_size: '',
      yield_unit: '',
      pax: 1,
      instructions: parsedSteps,
    }

    const updated = [created, ...customRecipes]
    setCustomRecipes(updated)
    localStorage.setItem(CUSTOM_RECIPES_KEY, JSON.stringify(updated))
    setExpandedId(created.id)
    setShowAddModal(false)
    setNewTitle('')
    setNewIngredientsText('')
    setNewInstructionsText('')
  }

  const handleDeleteCustomRecipe = (id: string) => {
    const updated = customRecipes.filter((r) => r.id !== id)
    setCustomRecipes(updated)
    localStorage.setItem(CUSTOM_RECIPES_KEY, JSON.stringify(updated))
  }

  const stationBadge = (card: HauseRecipeCard) => {
    if (card.station === 'BAR') return { label: card.is_prep ? 'BAR · PREP' : 'BAR', bg: 'rgba(139, 92, 246, 0.16)', color: 'var(--hause-ink)' }
    if (card.station === 'KITCHEN') return { label: card.is_prep ? 'KITCHEN · PREP' : 'KITCHEN', bg: 'var(--hause-gold-soft)', color: 'var(--hause-gold)' }
    return { label: 'BAKING', bg: 'var(--hause-maroon-soft)', color: 'var(--hause-price)' }
  }

  return (
    <div style={{ padding: '14px 12px 100px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '1280px', margin: '0 auto', width: '100%' }}>
      {/* Minimal Header & Section Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '10px', border: '1px solid var(--hause-border)' }}>
          <button
            onClick={() => setSection('recipes')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              background: section === 'recipes' ? 'var(--hause-maroon)' : 'transparent',
              color: section === 'recipes' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <BookOpen size={14} /> Resep
          </button>
          <button
            onClick={() => setSection('ingredients')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12.5px', fontWeight: 700,
              background: section === 'ingredients' ? 'var(--hause-maroon)' : 'transparent',
              color: section === 'ingredients' ? '#fff' : 'var(--hause-ink-muted)',
            }}
          >
            <Package size={14} /> Bahan
          </button>
        </div>

        {section === 'recipes' && (
          <button
            onClick={() => setShowAddModal(true)}
            className="hause-btn-primary"
            style={{ padding: '8px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px', borderRadius: '10px' }}
          >
            <Plus size={14} /> Tambah
          </button>
        )}
      </div>

      {/* Search & Filter Row */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--hause-ink-soft)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={section === 'recipes' ? 'Cari resep...' : 'Cari bahan...'}
            className="hause-search-input"
          />
        </div>

        {section === 'recipes' ? (
          <div className="hause-cat-strip">
            {(
              [
                { key: 'ALL', label: 'Semua', icon: null },
                { key: 'BAR', label: 'Bar Menu', icon: Coffee },
                { key: 'BAR_PREP', label: 'Bar Prep', icon: Coffee },
                { key: 'KITCHEN', label: 'Kitchen Menu', icon: ChefHat },
                { key: 'KITCHEN_PREP', label: 'Kitchen Prep', icon: ChefHat },
                { key: 'BAKING', label: 'Baking', icon: CakeSlice },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                onClick={() => setRecipeFilter(f.key)}
                className={`hause-cat-pill${recipeFilter === f.key ? ' is-active' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="hause-cat-strip">
            {(
              [
                { key: 'ALL', label: `Semua (${HAUSE_MASTER_INGREDIENTS.length})` },
                { key: 'BAR', label: `Bar (${HAUSE_MASTER_INGREDIENTS.filter(x => x.station === 'BAR').length})` },
                { key: 'KITCHEN', label: `Kitchen (${HAUSE_MASTER_INGREDIENTS.filter(x => x.station === 'KITCHEN').length})` },
                { key: 'CAKE', label: `Cake (${HAUSE_MASTER_INGREDIENTS.filter(x => x.station === 'CAKE').length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                onClick={() => setIngFilter(f.key)}
                className={`hause-cat-pill${ingFilter === f.key ? ' is-active' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 1: RECIPE & HPP CARDS */}
      {section === 'recipes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredRecipes.map((card) => {
            const isOpen = expandedId === card.id
            const badge = stationBadge(card)
            const batch = batchMap[card.id] || 1
            const checks = checkedMap[card.id] || {}
            const checkedCount = Object.values(checks).filter(Boolean).length
            const isCustom = card.id.startsWith('custom-')

            return (
              <div
                key={card.id}
                style={{
                  background: 'var(--hause-surface)',
                  border: `1.5px solid ${isOpen ? 'var(--hause-maroon)' : 'var(--hause-border)'}`,
                  borderRadius: '14px',
                  overflow: 'hidden',
                  boxShadow: 'var(--hause-shadow-sm)',
                }}
              >
                <button
                  onClick={() => setExpandedId(isOpen ? null : card.id)}
                  style={{
                    width: '100%', textAlign: 'left', background: 'transparent', border: 'none',
                    padding: '13px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    {card.image_url && (
                      <img
                        src={card.image_url}
                        alt={card.title}
                        loading="lazy"
                        style={{
                          width: '48px',
                          height: '48px',
                          aspectRatio: '1 / 1',
                          borderRadius: '10px',
                          objectFit: 'contain',
                          padding: '2px',
                          boxSizing: 'border-box',
                          flexShrink: 0,
                          border: '1px solid var(--hause-border)',
                          background: 'var(--hause-surface-soft)',
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--hause-ink)', lineHeight: 1.25 }}>{card.title}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px' }}>
                        <span style={{ fontSize: '9.5px', fontWeight: 800, padding: '1.5px 6px', borderRadius: '5px', background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </span>
                        {isCustom && (
                          <span style={{ fontSize: '9.5px', fontWeight: 700, padding: '1.5px 6px', borderRadius: '5px', background: 'var(--hause-emerald-soft)', color: 'var(--hause-emerald)' }}>
                            CUSTOM
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span style={{ color: 'var(--hause-ink-soft)', flexShrink: 0 }}>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </span>
                </button>

                {isOpen && (
                  <div style={{ padding: '12px 14px 14px', borderTop: '1px solid var(--hause-border)', background: 'var(--hause-surface-elevated)' }}>
                    {/* Plating Reference Photo */}
                    {card.image_url && (
                      <div
                        onClick={() => setZoomPhoto({ title: card.title, url: card.image_url! })}
                        style={{
                          width: '100%',
                          maxWidth: '240px',
                          aspectRatio: '1 / 1',
                          margin: '0 auto 10px',
                          borderRadius: '12px',
                          overflow: 'hidden',
                          border: '1px solid var(--hause-border)',
                          background: 'var(--hause-surface-soft)',
                          cursor: 'zoom-in',
                          display: 'grid',
                          placeItems: 'center',
                          padding: '8px',
                          boxSizing: 'border-box',
                        }}
                      >
                        <img
                          src={card.image_url}
                          alt={card.title}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            display: 'block',
                          }}
                        />
                      </div>
                    )}

                    {/* Batch Multiplier + Reset Checklist Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        {BATCH_OPTIONS.map((mult) => (
                          <button
                            key={mult}
                            type="button"
                            onClick={() => setBatchMap((prev) => ({ ...prev, [card.id]: mult }))}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '8px',
                              border: batch === mult ? '1px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                              background: batch === mult ? 'var(--hause-maroon)' : 'var(--hause-surface)',
                              color: batch === mult ? '#fff' : 'var(--hause-ink-muted)',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {mult}x
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {checkedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => resetChecklist(card.id)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '8px',
                              border: '1px solid var(--hause-border)', background: 'var(--hause-surface)', color: 'var(--hause-ink-muted)',
                              fontSize: '11px', fontWeight: 600, cursor: 'pointer',
                            }}
                          >
                            <RotateCcw size={12} /> Reset
                          </button>
                        )}
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomRecipe(card.id)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '8px',
                              border: '1px solid var(--hause-border)', background: 'var(--hause-danger-soft)', color: 'var(--hause-danger)',
                              fontSize: '11px', fontWeight: 600, cursor: 'pointer',
                            }}
                          >
                            <Trash2 size={12} /> Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Ingredients Checklist */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        {card.ingredients.map((ing, idx) => {
                          const key = `ing-${idx}`
                          const done = !!checks[key]
                          return (
                            <div
                              key={`${card.id}-${key}`}
                              onClick={() => toggleCheck(card.id, key)}
                              style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                                padding: '8px 10px', borderRadius: '10px',
                                background: done ? 'var(--hause-emerald-soft)' : 'var(--hause-surface)',
                                border: `1px solid ${done ? 'var(--hause-emerald)' : 'var(--hause-border)'}`,
                                cursor: 'pointer', fontSize: '13px',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                <span
                                  style={{
                                    width: '18px', height: '18px', borderRadius: '5px', flexShrink: 0,
                                    border: done ? 'none' : '1.5px solid var(--hause-border-strong)',
                                    background: done ? 'var(--hause-emerald)' : 'transparent',
                                    color: '#fff', display: 'grid', placeItems: 'center',
                                  }}
                                >
                                  {done && <Check size={12} strokeWidth={3} />}
                                </span>
                                <span style={{ color: 'var(--hause-ink)', fontWeight: 600, textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.7 : 1 }}>
                                  {ing.name}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }} className="hause-num">
                                <span style={{ color: 'var(--hause-price)', fontWeight: 800 }}>
                                  {ing.qty > 0 ? `${fmtQty(ing.qty * batch)} ${ing.unit}` : ing.qty_raw || 'secukupnya'}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                    </div>

                    {/* Instructions Checklist */}
                    {card.instructions.length > 0 && (
                      <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          {card.instructions.map((step, i) => {
                            const key = `step-${i}`
                            const done = !!checks[key]
                            return (
                              <div
                                key={key}
                                onClick={() => toggleCheck(card.id, key)}
                                style={{
                                  display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '7px 10px', borderRadius: '9px',
                                  background: done ? 'var(--hause-emerald-soft)' : 'var(--hause-surface)',
                                  border: '1px solid var(--hause-border)',
                                  cursor: 'pointer', fontSize: '12.5px', color: 'var(--hause-ink)', lineHeight: 1.4,
                                }}
                              >
                                <span
                                  style={{
                                    width: '20px', height: '20px', borderRadius: '999px', flexShrink: 0,
                                    background: done ? 'var(--hause-emerald)' : 'var(--hause-surface-soft)',
                                    color: done ? '#fff' : 'var(--hause-ink-muted)',
                                    fontSize: '11px', fontWeight: 800, display: 'grid', placeItems: 'center', marginTop: '1px',
                                  }}
                                >
                                  {done ? <Check size={12} strokeWidth={3} /> : i + 1}
                                </span>
                                <span style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.65 : 1 }}>
                                  {step}
                                </span>
                              </div>
                            )
                          })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {filteredRecipes.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--hause-ink-soft)', fontSize: '13px' }}>
              Tidak ada resep yang cocok dengan pencarian.
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: MASTER INGREDIENTS TABLE */}
      {section === 'ingredients' && (
        <div style={{ background: 'var(--hause-surface)', border: '1px solid var(--hause-border)', borderRadius: '14px', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: 'var(--hause-surface-soft)', textAlign: 'left', color: 'var(--hause-ink-muted)' }}>
                  <th style={{ padding: '10px 12px' }}>Station</th>
                  <th style={{ padding: '10px 12px' }}>Nama Bahan</th>
                  <th style={{ padding: '10px 12px' }}>Brand</th>
                  <th style={{ padding: '10px 12px' }}>Kategori</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Kemasan</th>
                </tr>
              </thead>
              <tbody>
                {filteredIngredients.map((ing) => (
                  <tr key={ing.id} style={{ borderTop: '1px solid var(--hause-border)' }}>
                    <td style={{ padding: '9px 12px' }}>
                      <span
                        style={{
                          fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px',
                          background: ing.station === 'BAR' ? 'rgba(139,92,246,0.16)' : ing.station === 'KITCHEN' ? 'var(--hause-gold-soft)' : 'var(--hause-maroon-soft)',
                          color: ing.station === 'BAR' ? 'var(--hause-ink)' : ing.station === 'KITCHEN' ? 'var(--hause-gold)' : 'var(--hause-price)',
                        }}
                      >
                        {ing.station}
                      </span>
                    </td>
                    <td style={{ padding: '9px 12px', fontWeight: 700, color: 'var(--hause-ink)' }}>{ing.name}</td>
                    <td style={{ padding: '9px 12px', color: 'var(--hause-ink-muted)' }}>{ing.brand || '–'}</td>
                    <td style={{ padding: '9px 12px', color: 'var(--hause-ink-soft)' }}>{ing.category}</td>
                    <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--hause-price)', fontWeight: 600 }} className="hause-num">
                      {ing.pack_size > 0 ? `${ing.pack_size.toLocaleString('id-ID')} ${ing.unit}` : ing.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FULLSCREEN PHOTO LIGHTBOX */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(12, 10, 9, 0.88)', backdropFilter: 'blur(6px)',
            zIndex: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px',
            overscrollBehavior: 'contain',
          }}
        >
          <div style={{ width: '100%', maxWidth: '560px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', color: '#FAF6F0' }}>
            <span style={{ fontSize: '15px', fontWeight: 800 }}>Standar Plating: {zoomPhoto.title}</span>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              style={{ border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', borderRadius: '999px', width: '32px', height: '32px', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
            >
              <X size={18} />
            </button>
          </div>
          <img
            src={zoomPhoto.url}
            alt={zoomPhoto.title}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '100%',
              maxHeight: '78dvh',
              borderRadius: '14px',
              objectFit: 'contain',
              boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
            }}
          />
        </div>
      )}

      {/* ADD CUSTOM RECIPE MODAL */}
      {showAddModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(18, 15, 14, 0.6)', backdropFilter: 'blur(4px)',
            zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
            overscrollBehavior: 'contain',
          }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '460px', maxHeight: '88dvh', overflowY: 'auto',
              background: 'var(--hause-surface)', border: '1px solid var(--hause-border)',
              borderRadius: '18px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px',
              boxShadow: 'var(--hause-shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                Tambah Resep Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Nama Resep</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Oat Matcha Cloud"
                className="hause-input"
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Station</label>
              <select
                value={newStation}
                onChange={(e) => setNewStation(e.target.value as 'BAR' | 'KITCHEN' | 'BAKING')}
                className="hause-input"
              >
                <option value="BAR">BAR</option>
                <option value="KITCHEN">KITCHEN</option>
                <option value="BAKING">BAKING</option>
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: 'var(--hause-ink)', cursor: 'pointer' }}>
              <input type="checkbox" checked={newIsPrep} onChange={(e) => setNewIsPrep(e.target.checked)} />
              Resep Prep / Bahan Setengah Jadi
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                Daftar Bahan (1 baris per bahan, format: Nama - Takaran)
              </label>
              <textarea
                rows={4}
                value={newIngredientsText}
                onChange={(e) => setNewIngredientsText(e.target.value)}
                placeholder={'Espresso Robusta - 30 ml\nSusu UHT - 100 ml\nSimple Syrup - 15 ml'}
                className="hause-input"
                style={{ fontFamily: 'inherit', resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                Langkah Pembuatan (1 baris per langkah)
              </label>
              <textarea
                rows={4}
                value={newInstructionsText}
                onChange={(e) => setNewInstructionsText(e.target.value)}
                placeholder={'Masukkan es batu ke gelas\nTuang susu & sirup\nTambahkan shot espresso di atas'}
                className="hause-input"
                style={{ fontFamily: 'inherit', resize: 'vertical' }}
              />
            </div>

            <button
              type="button"
              onClick={handleSaveCustomRecipe}
              disabled={!newTitle.trim()}
              className="hause-btn-primary"
              style={{ padding: '12px', fontSize: '13.5px' }}
            >
              Simpan Resep
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
