import React, { useState, useEffect, useMemo } from 'react'
import {
  Coffee,
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Receipt,
  RotateCcw,
  Printer,
  Bluetooth,
  Clock,
  CheckCircle2,
  Users,
  ChevronRight,
  CreditCard,
  Banknote,
  LogOut,
  Sparkles,
  FileText,
  AlertCircle,
  Tag,
  Lock,
  Check,
  Settings,
  Award,
  X,
} from 'lucide-react'
import './cafePos.css'
import { createPOSClient } from '@mera/supabase'
const normalizeMenuKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

const RECIPE_IMAGE_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {
    kopisusu: '/recipes/kopi-susu-mera.webp',
    kopisusubotol: '/recipes/kopi-susu-mera.webp',
    butterscotchbotol: '/recipes/butterscotch.webp',
    greentealattebotol: '/recipes/matcha-latte.webp',
    tiramisu: '/recipes/tiramisu-latte.webp',
    cheesybechamelbeef: '/recipes/cheese-bechamel-beef.webp',
    spicychickencreperoll: '/recipes/spicy-chicken-crepe-rol.webp',
    potatofriends: '/recipes/potato-friends.webp',
    blueberrycheesecake: '/recipes/blueberry-cheese-cake.webp',
    burntcheesecake: '/recipes/burnt-cheese-cake.webp',
    londonchococake: '/recipes/london-choco-cake.webp',
    chococrunchytwisted: '/recipes/choco-crunchy-twisted.webp',
    icebergcheesecake: '/recipes/iceberg-cheese-cake.webp',
  }
  for (const r of HAUSE_RECIPE_CARDS) {
    if (r.image_url) {
      map[normalizeMenuKey(r.title)] = r.image_url
    }
  }
  return map
})()

const getProductThumbUrl = (prod: CafeProduct): string | null => {
  if (prod.image_url) return prod.image_url
  const key = normalizeMenuKey(prod.name)
  if (RECIPE_IMAGE_MAP[key]) return RECIPE_IMAGE_MAP[key]
  for (const [k, url] of Object.entries(RECIPE_IMAGE_MAP)) {
    if (k.length >= 5 && (key.includes(k) || k.includes(key))) return url
  }
  return null
}

const supabase = createPOSClient()
import type {
  CafeCategory,
  CafeProduct,
  CafeCartItem,
  CafeOrder,
  CafeOrderType,
  CafeOrderStatus,
  CafePaymentMethod,
} from './types'
import { DEFAULT_CAFE_CATEGORIES, DEFAULT_CAFE_PRODUCTS } from './defaultMenu'
import { bluetoothPrinter, type BluetoothPrinterState } from './bluetoothPrinter'
import { CafeCheckoutModal } from './CafeCheckoutModal'
import { CafeReceipt } from './CafeReceipt'
import { deductStockForOrder, restoreStockForVoidedOrder } from './cafeStockSync'
import { HAUSE_RECIPE_CARDS } from './hauseRecipesData'
import {
  awardHauseStampForOrder,
  calcHauseStampReward,
  fetchActiveHauseMembers,
  HAUSE_STAMP_1_MIN,
  HAUSE_STAMP_TARGET,
  type PosMemberLite,
} from './cafeMemberSync'
import { NativePrinterPickerModal } from './NativePrinterPickerModal'

export interface CafeExpense {
  id: string
  tanggal: string
  keterangan: string
  kategori: string
  jumlah: number
  metode_bayar: 'CASH' | 'QRIS'
  created_at: string
}

interface CafePosViewProps {
  cashierName?: string
  cashierId?: string
  role?: 'owner' | 'crew' | null
  onOpenAttendance?: () => void
  onOpenSettings?: () => void
  onLogout?: () => void
}

type CafeSubTab = 'kasir' | 'open_bills' | 'history'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(val?: string | null): val is string {
  return typeof val === 'string' && UUID_RE.test(val)
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function getWibDate(date = new Date()): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000)
  return wib.toISOString().slice(0, 10)
}

export function toWibDateKey(isoStr?: string | null): string {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000)
    return wib.toISOString().slice(0, 10)
  } catch {
    return (isoStr || '').slice(0, 10)
  }
}

export const CafePosView: React.FC<CafePosViewProps> = ({
  cashierName = 'Kasir Méra Hause',
  cashierId,
  role = 'crew',
  onOpenSettings,
}) => {
  // Navigation & Sub-tabs
  const [activeTab, setActiveTab] = useState<CafeSubTab>('kasir')
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [preferredPayMethod, setPreferredPayMethod] = useState<CafePaymentMethod>('CASH')

  // Méra Member Card attachment in Cart
  const [memberSearch, setMemberSearch] = useState('')
  const [allMembers, setAllMembers] = useState<PosMemberLite[]>([])
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false)
  const [selectedMember, setSelectedMember] = useState<PosMemberLite | null>(null)

  useEffect(() => {
    fetchActiveHauseMembers().then((rows) => setAllMembers(rows))
  }, [])

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase()
    if (!q) return allMembers.slice(0, 20)
    return allMembers
      .filter(
        (m) =>
          (m.full_name || '').toLowerCase().includes(q) ||
          (m.member_code || '').toLowerCase().includes(q) ||
          (m.instagram_handle || '').toLowerCase().includes(q)
      )
      .slice(0, 20)
  }, [allMembers, memberSearch])

  // Categories & Products
  const [categories, setCategories] = useState<CafeCategory[]>(DEFAULT_CAFE_CATEGORIES)
  const [products, setProducts] = useState<CafeProduct[]>(DEFAULT_CAFE_PRODUCTS)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Active Cart State
  const [cart, setCart] = useState<CafeCartItem[]>([])
  const [orderType, setOrderType] = useState<CafeOrderType>('DINE_IN')
  const [tableNumber, setTableNumber] = useState<string>('')
  const [customerName, setCustomerName] = useState<string>('')
  const [discountNominal, setDiscountNominal] = useState<number>(0)
  const [discountPercent, setDiscountPercent] = useState<number>(0)
  const [editingNoteItemId, setEditingNoteItemId] = useState<string | null>(null)
  const [itemNoteInput, setItemNoteInput] = useState<string>('')

  // Orders State (Stored in Supabase + local cache fallback, purging legacy non-UUID test entries)
  const [orders, setOrders] = useState<CafeOrder[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mera_cafe_orders_cache')
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            return parsed.filter((o: CafeOrder) => isUuid(o?.id))
          }
        } catch {
          // ignore
        }
      }
    }
    return []
  })

  // Modals & UI States
  const [checkoutOrder, setCheckoutOrder] = useState<CafeOrder | null>(null)
  const [reprintOrder, setReprintOrder] = useState<CafeOrder | null>(null)
  const [reprintMode, setReprintMode] = useState<'customer' | 'checker'>('customer')
  const [voidTarget, setVoidTarget] = useState<{
    id: string
    orderNumber: string
    type: 'PAID' | 'OPEN_BILL'
    requestedBy?: string
  } | null>(null)
  const [voidPin, setVoidPin] = useState('')
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')
  const [voidProcessing, setVoidProcessing] = useState(false)
  const [voidRequestTarget, setVoidRequestTarget] = useState<CafeOrder | null>(null)
  const [voidRequestReason, setVoidRequestReason] = useState('')
  const [voidRequestSubmitting, setVoidRequestSubmitting] = useState(false)
  const [btState, setBtState] = useState<BluetoothPrinterState>(bluetoothPrinter.state)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const parseVoidRequest = (
    notes?: string | null
  ): { by: string; at: string; reason: string } | null => {
    if (!notes) return null
    const m = notes.match(/\[AJUKAN_VOID\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/)
    if (!m) return null
    return { by: m[1], at: m[2], reason: m[3] }
  }

  const stripVoidRequest = (notes?: string | null): string => {
    if (!notes) return ''
    return notes
      .replace(/\s*\|\s*\[AJUKAN_VOID\|[^\]]+\]/g, '')
      .replace(/\[AJUKAN_VOID\|[^\]]+\]\s*\|\s*/g, '')
      .replace(/\[AJUKAN_VOID\|[^\]]+\]/g, '')
      .trim()
  }

  const verifyOwnerPin = async (pin: string): Promise<{ ok: boolean; error?: string }> => {
    const expectedHash = (import.meta.env.VITE_OWNER_PIN_HASH ?? '').trim()
    if (!expectedHash) {
      return { ok: false, error: 'PIN Owner belum dikonfigurasi di sistem.' }
    }
    const cleanPin = pin.trim()
    if (!cleanPin) {
      return { ok: false, error: 'Masukkan PIN Owner terlebih dahulu.' }
    }
    const data = new TextEncoder().encode(cleanPin)
    const hashBuf = await crypto.subtle.digest('SHA-256', data)
    const hashHex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    if (hashHex !== expectedHash) {
      return { ok: false, error: 'PIN Owner salah. Akses void ditolak.' }
    }
    return { ok: true }
  }

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Sync Bluetooth state
  useEffect(() => {
    const unsub = bluetoothPrinter.subscribe((state) => {
      setBtState(state)
    })
    return () => unsub()
  }, [])

  // Save orders to local cache whenever updated
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('mera_cafe_orders_cache', JSON.stringify(orders))
    }
  }, [orders])

  // Try fetching products & orders from Supabase
  useEffect(() => {
    const fetchSupabaseData = async () => {
      try {
        const [{ data: catData }, { data: prodData }, { data: ordData, error: ordErr }] = await Promise.all([
          supabase.from('cafe_categories').select('*').eq('is_active', true).order('sort_order'),
          supabase.from('cafe_products').select('*').eq('is_available', true).order('sort_order'),
          supabase.from('cafe_orders').select('*, items:cafe_order_items(*)').order('created_at', { ascending: false }).limit(100),
        ])

        if (catData && catData.length > 0) setCategories(catData as CafeCategory[])
        if (prodData && prodData.length > 0) setProducts(prodData as CafeProduct[])
        if (!ordErr && Array.isArray(ordData)) setOrders(ordData as CafeOrder[])
      } catch (err) {
        console.log('Using local fallback cafe catalog:', err)
      }
    }
    fetchSupabaseData()
  }, [])

  // Filter products by category and search
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.is_available) return false
      if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q))
        )
      }
      return true
    })
  }, [products, selectedCategoryId, searchQuery])

  // Cart Calculations
  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.subtotal, 0)
  }, [cart])

  const effectiveDiscount = useMemo(() => {
    if (discountPercent > 0) {
      const rawTotal = cartSubtotal - Math.round((cartSubtotal * discountPercent) / 100)
      const roundedTotal = Math.round(rawTotal / 1000) * 1000
      return Math.max(0, cartSubtotal - roundedTotal)
    }
    return discountNominal
  }, [cartSubtotal, discountPercent, discountNominal])

  const cartTotal = useMemo(() => {
    return Math.max(0, cartSubtotal - effectiveDiscount)
  }, [cartSubtotal, effectiveDiscount])

  const totalItemCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0)
  }, [cart])

  // Cart Handlers
  const handleAddToCart = (product: CafeProduct) => {
    setCart((prev) => {
      const existingIdx = prev.findIndex((item) => item.product.id === product.id)
      if (existingIdx >= 0) {
        const updated = [...prev]
        const item = updated[existingIdx]
        const newQty = item.quantity + 1
        updated[existingIdx] = {
          ...item,
          quantity: newQty,
          subtotal: newQty * item.product.price,
        }
        return updated
      } else {
        return [
          ...prev,
          {
            product,
            quantity: 1,
            subtotal: product.price,
          },
        ]
      }
    })
  }

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta
            if (newQty <= 0) return null
            return {
              ...item,
              quantity: newQty,
              subtotal: newQty * item.product.price,
            }
          }
          return item
        })
        .filter(Boolean) as CafeCartItem[]
    })
  }

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId))
  }

  const handleClearCart = () => {
    setCart([])
    setTableNumber('')
    setCustomerName('')
    setDiscountNominal(0)
    setDiscountPercent(0)
    setSelectedMember(null)
    setMemberSearch('')
    setMemberDropdownOpen(false)
  }

  const handleSaveItemNote = (productId: string) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id === productId) {
          return { ...item, notes: itemNoteInput.trim() || undefined }
        }
        return item
      })
    )
    setEditingNoteItemId(null)
    setItemNoteInput('')
  }

  // Generate unique Order Number: MH-YYYYMMDD-XXXX
  const generateOrderNumber = (): string => {
    const d = new Date()
    const datePart = d.toISOString().slice(2, 10).replace(/-/g, '')
    const randPart = Math.floor(1000 + Math.random() * 9000)
    return `MH-${datePart}-${randPart}`
  }

  // Open Bill (Save Unpaid Order)
  const handleOpenBill = async () => {
    if (cart.length === 0) return

    const newOrder: CafeOrder = {
      id: generateUuid(),
      order_number: generateOrderNumber(),
      order_type: orderType,
      table_number: tableNumber.trim() || null,
      customer_name: customerName.trim() || null,
      subtotal: cartSubtotal,
      discount_amount: effectiveDiscount,
      discount_type: discountPercent > 0 ? 'PERCENT' : discountNominal > 0 ? 'NOMINAL' : 'NONE',
      total_amount: cartTotal,
      payment_method: null,
      cash_tendered: 0,
      change_amount: 0,
      status: 'OPEN_BILL',
      cashier_id: cashierId || null,
      cashier_name: cashierName,
      created_at: new Date().toISOString(),
      member_code: selectedMember?.member_code || null,
      member_name: selectedMember?.full_name || null,
      member_stamps_after: selectedMember
        ? Math.min(
            HAUSE_STAMP_TARGET,
            (Number(selectedMember.hause_stamps) || 0) + calcHauseStampReward(cartTotal)
          )
        : null,
      items: cart.map((c) => ({
        id: `item-${Date.now()}-${Math.random()}`,
        product_id: c.product.id,
        product_name: c.product.name,
        price: c.product.price,
        quantity: c.quantity,
        notes: c.notes,
        subtotal: c.subtotal,
      })),
    }

    setOrders((prev) => [newOrder, ...prev])
    handleClearCart()
    showToast(`Order #${newOrder.order_number} berhasil disimpan sebagai Open Bill!`)

    // Attempt saving to Supabase
    try {
      const { error: ordErr } = await (supabase.from('cafe_orders') as any).insert({
        id: newOrder.id,
        order_number: newOrder.order_number,
        order_type: newOrder.order_type,
        table_number: newOrder.table_number,
        customer_name: newOrder.customer_name,
        subtotal: newOrder.subtotal,
        discount_amount: newOrder.discount_amount,
        discount_type: newOrder.discount_type,
        total_amount: newOrder.total_amount,
        status: newOrder.status,
        cashier_id: isUuid(newOrder.cashier_id) ? newOrder.cashier_id : null,
        cashier_name: newOrder.cashier_name,
      })
      if (ordErr) {
        console.error('[POS] Failed saving open bill to Supabase:', ordErr)
      } else if (newOrder.items && newOrder.items.length > 0) {
        const { error: itemErr } = await (supabase.from('cafe_order_items') as any).insert(
          newOrder.items.map((it) => ({
            order_id: newOrder.id,
            product_id: isUuid(it.product_id) ? it.product_id : null,
            product_name: it.product_name,
            price: it.price,
            quantity: it.quantity,
            notes: it.notes,
            subtotal: it.subtotal,
          }))
        )
        if (itemErr) console.error('[POS] Failed saving open bill items:', itemErr)
      }
    } catch (err) {
      console.error('[POS] Error saving open bill:', err)
    }
  }

  // Prepare Checkout Modal
  const handleProceedCheckout = () => {
    if (cart.length === 0) return

    const pendingOrder: CafeOrder = {
      id: generateUuid(),
      order_number: generateOrderNumber(),
      order_type: orderType,
      table_number: tableNumber.trim() || null,
      customer_name: customerName.trim() || null,
      subtotal: cartSubtotal,
      discount_amount: effectiveDiscount,
      discount_type: discountPercent > 0 ? 'PERCENT' : discountNominal > 0 ? 'NOMINAL' : 'NONE',
      total_amount: cartTotal,
      payment_method: preferredPayMethod,
      cash_tendered: cartTotal,
      change_amount: 0,
      status: 'OPEN_BILL',
      cashier_id: cashierId || null,
      cashier_name: cashierName,
      created_at: new Date().toISOString(),
      member_code: selectedMember?.member_code || null,
      member_name: selectedMember?.full_name || null,
      member_stamps_after: selectedMember
        ? Math.min(
            HAUSE_STAMP_TARGET,
            (Number(selectedMember.hause_stamps) || 0) + calcHauseStampReward(cartTotal)
          )
        : null,
      items: cart.map((c) => ({
        id: `item-${Date.now()}-${Math.random()}`,
        product_id: c.product.id,
        product_name: c.product.name,
        price: c.product.price,
        quantity: c.quantity,
        notes: c.notes,
        subtotal: c.subtotal,
      })),
    }

    setCheckoutOrder(pendingOrder)
  }

  // Resume Open Bill
  const handleResumeOpenBill = (order: CafeOrder) => {
    const restoredCart: CafeCartItem[] = (order.items ?? []).map((it) => {
      const prod = products.find((p) => p.id === it.product_id) || {
        id: it.product_id || `prod-${Date.now()}`,
        name: it.product_name,
        price: it.price,
        is_available: true,
        sort_order: 99,
      }
      return {
        product: prod,
        quantity: it.quantity,
        notes: it.notes,
        subtotal: it.subtotal,
      }
    })

    setCart(restoredCart)
    setOrderType(order.order_type)
    setTableNumber(order.table_number || '')
    setCustomerName(order.customer_name || '')
    setDiscountNominal(order.discount_amount || 0)

    // Remove from open bills (local + Supabase so it doesn't ghost-reappear)
    setOrders((prev) => prev.filter((o) => o.id !== order.id))
    if (isUuid(order.id)) {
      ;(supabase.from('cafe_orders') as any).delete().eq('id', order.id).then(() => {})
    }
    setActiveTab('kasir')
    showToast(`Order #${order.order_number} dilanjutkan ke kasir`)
  }

  // Cancel / Void Open Bill (Owner only + PIN)
  const handleCancelOpenBill = (orderId: string, orderNumber?: string) => {
    if (role !== 'owner') {
      showToast('Hanya Owner yang memiliki akses membatalkan pesanan.')
      return
    }
    setVoidTarget({ id: orderId, orderNumber: orderNumber || orderId.slice(0, 8), type: 'OPEN_BILL' })
    setVoidPin('')
    setVoidReason('')
    setVoidError('')
  }

  // Void / Cancel Paid Order (Owner only + PIN)
  const handleVoidPaidOrder = (
    orderId: string,
    orderNumber: string,
    prefillReason = '',
    requestedBy?: string
  ) => {
    if (role !== 'owner') {
      showToast('Hanya Owner yang memiliki akses void transaksi.')
      return
    }
    setVoidTarget({ id: orderId, orderNumber, type: 'PAID', requestedBy })
    setVoidPin('')
    setVoidReason(prefillReason)
    setVoidError('')
  }

  // Crew submits Void Request (Pending Owner Approval)
  const handleSubmitVoidRequest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!voidRequestTarget) return
    const cleanReason = voidRequestReason.trim().replace(/[|\]]/g, '')
    if (!cleanReason) {
      showToast('Pilih atau tulis alasan pengajuan void.')
      return
    }
    setVoidRequestSubmitting(true)
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    const cleanBy = (cashierName || 'Crew').replace(/[|\]]/g, '')
    const tag = `[AJUKAN_VOID|${cleanBy}|${timeStr}|${cleanReason}]`
    const baseNotes = stripVoidRequest(voidRequestTarget.notes)
    const nextNotes = [baseNotes, tag].filter(Boolean).join(' | ')

    setOrders((prev) =>
      prev.map((o) => (o.id === voidRequestTarget.id ? { ...o, notes: nextNotes } : o))
    )
    try {
      await (supabase.from('cafe_orders') as any)
        .update({ notes: nextNotes })
        .eq('id', voidRequestTarget.id)
    } catch (err) {
      console.error('Error submitting void request:', err)
    }
    setVoidRequestSubmitting(false)
    showToast(`Pengajuan void #${voidRequestTarget.order_number} terkirim ke Owner`)
    setVoidRequestTarget(null)
    setVoidRequestReason('')
  }

  // Owner rejects Crew's Void Request
  const handleRejectVoidRequest = async (ord: CafeOrder) => {
    if (role !== 'owner') return
    const stamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    const baseNotes = stripVoidRequest(ord.notes)
    const nextNotes = [baseNotes, `[VOID DITOLAK Owner · ${stamp}]`].filter(Boolean).join(' | ')
    setOrders((prev) => prev.map((o) => (o.id === ord.id ? { ...o, notes: nextNotes } : o)))
    try {
      await (supabase.from('cafe_orders') as any).update({ notes: nextNotes }).eq('id', ord.id)
    } catch (err) {
      console.error('Error rejecting void request:', err)
    }
    showToast(`Pengajuan void #${ord.order_number} ditolak · transaksi tetap aktif`)
  }

  const handleConfirmVoid = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!voidTarget) return
    if (role !== 'owner') {
      setVoidError('Hanya Owner yang dapat melakukan void transaksi.')
      return
    }
    const reason = voidReason.trim()
    if (!reason) {
      setVoidError('Pilih atau tulis alasan void terlebih dahulu.')
      return
    }

    setVoidProcessing(true)
    setVoidError('')
    const pinCheck = await verifyOwnerPin(voidPin)
    if (!pinCheck.ok) {
      setVoidError(pinCheck.error || 'PIN Owner salah.')
      setVoidProcessing(false)
      return
    }

    const { id: orderId, orderNumber, type, requestedBy } = voidTarget
    const targetOrder = orders.find((o) => o.id === orderId)
    const stamp = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
    const reqPart = requestedBy ? ` · Diajukan: ${requestedBy}` : ''
    const auditNote = `[VOID oleh Owner · ${stamp}${reqPart} · Alasan: ${reason}]`
    const nextNotes = [stripVoidRequest(targetOrder?.notes), auditNote].filter(Boolean).join(' | ')

    if (type === 'OPEN_BILL') {
      setOrders((prev) => prev.filter((o) => o.id !== orderId))
      try {
        await (supabase.from('cafe_orders') as any)
          .update({ status: 'CANCELLED', notes: nextNotes })
          .eq('id', orderId)
      } catch {
        // ignore
      }
      setVoidTarget(null)
      setVoidProcessing(false)
      showToast(`Open bill #${orderNumber} dibatalkan oleh Owner`)
      return
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, status: 'CANCELLED' as CafeOrderStatus, notes: nextNotes } : o
      )
    )
    try {
      await (supabase.from('cafe_orders') as any)
        .update({ status: 'CANCELLED', notes: nextNotes })
        .eq('id', orderId)
      const restored = await restoreStockForVoidedOrder(orderNumber, cashierName)
      setVoidTarget(null)
      setVoidProcessing(false)
      if (restored > 0) {
        showToast(`Void #${orderNumber} berhasil · ${restored} stok bahan dikembalikan`)
        return
      }
    } catch (err) {
      console.error('Error voiding order:', err)
      setVoidTarget(null)
      setVoidProcessing(false)
    }
    showToast(`Transaksi #${orderNumber} berhasil di-void oleh Owner`)
  }

  // Completed Payment Callback from Checkout Modal
  const handleCompletePayment = async (completedOrder: CafeOrder) => {
    const linkedMember = selectedMember
    setOrders((prev) => {
      const exists = prev.some((o) => o.id === completedOrder.id)
      if (exists) {
        return prev.map((o) => (o.id === completedOrder.id ? completedOrder : o))
      }
      return [completedOrder, ...prev]
    })

    handleClearCart()

    // Sync to Supabase
    try {
      const dbOrderId = isUuid(completedOrder.id) ? completedOrder.id : generateUuid()
      const { error: ordErr } = await (supabase.from('cafe_orders') as any).upsert({
        id: dbOrderId,
        order_number: completedOrder.order_number,
        order_type: completedOrder.order_type,
        table_number: completedOrder.table_number,
        customer_name: completedOrder.customer_name,
        subtotal: completedOrder.subtotal,
        discount_amount: completedOrder.discount_amount,
        discount_type: completedOrder.discount_type,
        total_amount: completedOrder.total_amount,
        payment_method: completedOrder.payment_method,
        cash_tendered: completedOrder.cash_tendered,
        change_amount: completedOrder.change_amount,
        status: 'PAID',
        cashier_id: isUuid(completedOrder.cashier_id) ? completedOrder.cashier_id : null,
        cashier_name: completedOrder.cashier_name,
      })

      if (ordErr) {
        console.error('[POS] Failed syncing paid order to Supabase:', ordErr)
      } else if (completedOrder.items && completedOrder.items.length > 0) {
        const { error: itemErr } = await (supabase.from('cafe_order_items') as any).insert(
          completedOrder.items.map((it) => ({
            order_id: dbOrderId,
            product_id: isUuid(it.product_id) ? it.product_id : null,
            product_name: it.product_name,
            price: it.price,
            quantity: it.quantity,
            notes: it.notes,
            subtotal: it.subtotal,
          }))
        )
        if (itemErr) console.error('[POS] Failed syncing order items:', itemErr)
      }

      // Automatically deduct raw ingredient stock based on BOM (cafe_recipes)
      const stockRes = await deductStockForOrder(completedOrder, cashierName)

      // Automatically award Méra Hause stamp(s) if a Member was attached (>=50k: +1, >=150k: +2)
      if (linkedMember) {
        const stampRes = await awardHauseStampForOrder(
          linkedMember,
          completedOrder.order_number,
          completedOrder.total_amount,
          cashierName
        )
        if (stampRes.gained > 0) {
          setAllMembers((prev) =>
            prev.map((m) =>
              m.id === linkedMember.id ? { ...m, hause_stamps: stampRes.nextStamps } : m
            )
          )
          showToast(
            `+${stampRes.gained} Stamp Hause untuk ${linkedMember.full_name} (${stampRes.nextStamps}/${HAUSE_STAMP_TARGET})`
          )
        } else if (stampRes.unlockedMilestone10) {
          showToast(`Stamp ${linkedMember.full_name} sudah penuh 10/10 — siap klaim reward!`)
        }
      } else if (stockRes.deductedIngredients > 0) {
        showToast(`Pembayaran sukses · ${stockRes.deductedIngredients} bahan otomatis terpotong`)
      }
    } catch {
      // ignore
    }
  }

  // Open Bills list
  const openBills = useMemo(() => {
    return orders.filter((o) => o.status === 'OPEN_BILL')
  }, [orders])

  // Paid Orders list (History)
  const paidOrders = useMemo(() => {
    return orders.filter((o) => o.status === 'PAID')
  }, [orders])

  // Pending Void Requests submitted by Crew
  const pendingVoidOrders = useMemo(() => {
    return paidOrders.filter((o) => Boolean(parseVoidRequest(o.notes)))
  }, [paidOrders])

  return (
    <div className="hause-root">
      {/* ─── Clean Minimal Header (Centered Editorial Logo) ─────── */}
      <header className="hause-topbar">
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '4px 0 2px' }}>
          <img
            src="/mera%20hause%20logo.png"
            alt="Méra Hause"
            className="hause-logo-img"
            style={{ height: '38px', width: 'auto', objectFit: 'contain', display: 'block' }}
          />
        </div>

        {/* Horizontal Pill Tabs */}
        <nav className="hause-tabs" aria-label="Menu POS Méra Hause">
          {(
            [
              { key: 'kasir', label: 'Kasir', icon: ShoppingCart, badge: null },
              {
                key: 'open_bills',
                label: 'Open Bill',
                icon: FileText,
                badge: openBills.length > 0 ? openBills.length : null,
              },
              {
                key: 'history',
                label: 'Riwayat',
                icon: Receipt,
                badge: role === 'owner' && pendingVoidOrders.length > 0 ? pendingVoidOrders.length : null,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key
            const Icon = tab.icon
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`hause-tab-btn${active ? ' is-active' : ''}`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {tab.badge && <span className="hause-tab-badge">{tab.badge}</span>}
              </button>
            )
          })}
        </nav>
      </header>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: '68px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#261815',
            border: '1px solid rgba(229, 184, 135, 0.45)',
            color: '#FAF6F0',
            padding: '10px 16px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.35)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            maxWidth: '90vw',
          }}
        >
          <Sparkles size={15} color="#E6B980" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ─── Main Sub-tab Content ─────────────────────────── */}
      <div className="hause-body">
        {activeTab === 'kasir' && (
          <div className="hause-kasir-layout">
            {/* Catalog Pane */}
            <div className="hause-catalog-pane">
              {/* Search & Category Strip */}
              <div className="hause-filter-bar">
                <div className="hause-search-wrap">
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--hause-ink-soft)',
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Cari kopi, matcha, sandwich, snack..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="hause-search-input"
                  />
                </div>

                <div className="hause-cat-strip">
                  <button
                    onClick={() => setSelectedCategoryId('all')}
                    className={`hause-cat-pill${selectedCategoryId === 'all' ? ' is-active' : ''}`}
                  >
                    <span>Semua</span>
                    <span className="hause-cat-count">{products.length}</span>
                  </button>

                  {categories.map((cat) => {
                    const active = selectedCategoryId === cat.id
                    const count = products.filter((p) => p.category_id === cat.id).length
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`hause-cat-pill${active ? ' is-active' : ''}`}
                      >
                        <span>{cat.icon}</span>
                        <span>{cat.name}</span>
                        <span className="hause-cat-count">{count}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Compact Menu List (Thumbnail + Name + Price) */}
              <div className="hause-menu-list">
                {filteredProducts.map((prod) => {
                  const inCartItem = cart.find((c) => c.product.id === prod.id)
                  const thumbUrl = getProductThumbUrl(prod)
                  const catIcon = categories.find((c) => c.id === prod.category_id)?.icon || '☕'
                  return (
                    <div
                      key={prod.id}
                      onClick={() => handleAddToCart(prod)}
                      className={`hause-menu-row${inCartItem ? ' is-selected' : ''}`}
                    >
                      <div className="hause-menu-row-left">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={prod.name}
                            loading="lazy"
                            className="hause-menu-thumb"
                          />
                        ) : (
                          <div className="hause-menu-thumb-fallback" aria-hidden="true">
                            {catIcon}
                          </div>
                        )}
                        <div className="hause-menu-name">{prod.name}</div>
                      </div>

                      <div className="hause-menu-row-right">
                        <div className="hause-menu-price">
                          Rp {prod.price.toLocaleString('id-ID')}
                        </div>

                        {inCartItem ? (
                          <div
                            className="hause-card-stepper"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="hause-card-step-btn"
                              onClick={() => handleUpdateQuantity(prod.id, -1)}
                              aria-label="Kurangi"
                            >
                              <Minus size={12} />
                            </button>
                            <span style={{ fontSize: '12.5px', fontWeight: 800, minWidth: '16px', textAlign: 'center' }} className="hause-num">
                              {inCartItem.quantity}
                            </span>
                            <button
                              type="button"
                              className="hause-card-step-btn"
                              onClick={() => handleUpdateQuantity(prod.id, 1)}
                              aria-label="Tambah"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        ) : (
                          <div className="hause-card-add-btn">
                            <Plus size={16} />
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Mobile Portrait Floating Cart Summary Bar */}
            {cart.length > 0 && !mobileCartOpen && (
              <div
                className="hause-mobile-cart-bar"
                onClick={() => setMobileCartOpen(true)}
                role="button"
                tabIndex={0}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '10px',
                      background: 'rgba(255,255,255,0.14)',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 800,
                      fontSize: '13px',
                      flexShrink: 0,
                    }}
                    className="hause-num"
                  >
                    {totalItemCount}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '11px', opacity: 0.78 }}>Total Pesanan</div>
                    <div style={{ fontSize: '16px', fontWeight: 800 }} className="hause-num">
                      Rp {cartTotal.toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>
                <div className="hause-mobile-cart-cta">
                  <span>Keranjang</span>
                  <ChevronRight size={15} />
                </div>
              </div>
            )}

            {/* Mobile Sheet Backdrop */}
            <div
              className={`hause-cart-backdrop${mobileCartOpen ? ' is-open' : ''}`}
              onClick={() => setMobileCartOpen(false)}
            />

            {/* Cart & Checkout Panel (Slide-up Sheet on Mobile, Sidebar on >=960px) */}
            <aside className={`hause-cart-panel${mobileCartOpen ? ' is-open' : ''}`}>
              <div className="hause-sheet-handle-row">
                <div style={{ width: '100%' }}>
                  <div className="hause-sheet-pill" />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--hause-ink)' }}>
                      Pesanan ({totalItemCount} item)
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileCartOpen(false)}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        border: '1px solid var(--hause-border)',
                        background: 'var(--hause-surface)',
                        color: 'var(--hause-ink-muted)',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--hause-border)',
                  background: 'var(--hause-surface-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '4px',
                    background: 'var(--hause-surface-soft)',
                    padding: '3px',
                    borderRadius: '10px',
                    border: '1px solid var(--hause-border)',
                  }}
                >
                  <button
                    onClick={() => setOrderType('DINE_IN')}
                    style={{
                      padding: '8px',
                      borderRadius: '8px',
                      border: 'none',
                      background: orderType === 'DINE_IN' ? 'var(--hause-maroon)' : 'transparent',
                      color: orderType === 'DINE_IN' ? '#fff' : 'var(--hause-ink-muted)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Dine In
                  </button>
                  <button
                    onClick={() => setOrderType('TAKEAWAY')}
                    style={{
                      padding: '8px',
                      borderRadius: '8px',
                      border: 'none',
                      background: orderType === 'TAKEAWAY' ? 'var(--hause-maroon)' : 'transparent',
                      color: orderType === 'TAKEAWAY' ? '#fff' : 'var(--hause-ink-muted)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Takeaway
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '8px' }}>
                  {orderType === 'DINE_IN' ? (
                    <input
                      type="text"
                      placeholder="No Meja..."
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      className="hause-input"
                    />
                  ) : (
                    <div
                      style={{
                        padding: '9px 10px',
                        borderRadius: '10px',
                        background: 'var(--hause-surface-soft)',
                        border: '1px solid var(--hause-border)',
                        color: 'var(--hause-ink-muted)',
                        fontSize: '12px',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      Bawa Pulang
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder="Nama Tamu (opsional)..."
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="hause-input"
                  />
                </div>

                {/* Méra Member Card Quick Picker (Auto +1 Stamp Hause) */}
                {selectedMember ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      background: 'var(--hause-gold-soft)',
                      border: '1px solid var(--hause-maroon-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                      <Award size={15} color="var(--hause-gold)" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--hause-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {selectedMember.full_name}
                        </div>
                        <div style={{ fontSize: '10.5px', color: 'var(--hause-ink-muted)', fontWeight: 600 }} className="hause-num">
                          Stamp: {selectedMember.hause_stamps}/{HAUSE_STAMP_TARGET}
                          {selectedMember.hause_stamps >= HAUSE_STAMP_TARGET
                            ? ' · Siap Klaim Free!'
                            : calcHauseStampReward(cartTotal) > 0
                            ? ` · +${calcHauseStampReward(cartTotal)} stamp saat bayar`
                            : ` · +Rp ${(HAUSE_STAMP_1_MIN - cartTotal).toLocaleString('id-ID')} lagi → +1 stamp`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMember(null)
                        setDiscountPercent(0)
                      }}
                      style={{ border: 'none', background: 'transparent', color: 'var(--hause-ink-muted)', cursor: 'pointer', padding: '2px' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <Award size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--hause-gold)' }} />
                    <input
                      type="text"
                      placeholder={`Pilih / Cari Member (${allMembers.length} aktif)...`}
                      value={memberSearch}
                      onFocus={() => setMemberDropdownOpen(true)}
                      onBlur={() => window.setTimeout(() => setMemberDropdownOpen(false), 180)}
                      onChange={(e) => {
                        setMemberSearch(e.target.value)
                        setMemberDropdownOpen(true)
                      }}
                      className="hause-input"
                      style={{ paddingLeft: '30px', fontSize: '12px' }}
                    />
                    {memberDropdownOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '40px',
                          left: 0,
                          right: 0,
                          zIndex: 40,
                          background: 'var(--hause-surface)',
                          border: '1px solid var(--hause-border-strong)',
                          borderRadius: '10px',
                          boxShadow: 'var(--hause-shadow-md)',
                          maxHeight: '200px',
                          overflowY: 'auto',
                        }}
                      >
                        {filteredMembers.length > 0 ? (
                          filteredMembers.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setSelectedMember(m)
                                setCustomerName(m.full_name)
                                setDiscountPercent(10)
                                setDiscountNominal(0)
                                setMemberSearch('')
                                setMemberDropdownOpen(false)
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '8px 10px',
                                border: 'none',
                                borderBottom: '1px solid var(--hause-border)',
                                background: 'transparent',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '8px',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>{m.full_name}</div>
                                <div style={{ fontSize: '10.5px', color: 'var(--hause-ink-soft)' }}>
                                  {m.member_code}{m.instagram_handle ? ` · @${m.instagram_handle.replace(/^@/, '')}` : ''}
                                </div>
                              </div>
                              <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                                {m.hause_stamps}/10
                              </span>
                            </button>
                          ))
                        ) : (
                          <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: 'var(--hause-ink-soft)' }}>
                            {allMembers.length === 0 ? 'Belum ada member aktif.' : 'Member tidak ditemukan.'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  background: 'var(--hause-surface)',
                }}
              >
                {cart.length === 0 ? (
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--hause-ink-soft)',
                      gap: '8px',
                      padding: '36px 0',
                    }}
                  >
                    <ShoppingCart size={34} strokeWidth={1.5} />
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Keranjang masih kosong</span>
                    <span style={{ fontSize: '11.5px', textAlign: 'center' }}>
                      Tap menu untuk mulai menambahkan pesanan
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {cart.map((item) => (
                      <div
                        key={item.product.id}
                        style={{
                          background: 'var(--hause-surface-elevated)',
                          borderRadius: '12px',
                          padding: '10px 12px',
                          border: '1px solid var(--hause-border)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--hause-ink)' }}>
                              {item.product.name}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--hause-price)', fontWeight: 700 }} className="hause-num">
                              Rp {(item.product.price * item.quantity).toLocaleString('id-ID')}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <button
                              onClick={() => handleUpdateQuantity(item.product.id, -1)}
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '8px',
                                border: '1px solid var(--hause-border-strong)',
                                background: 'var(--hause-surface)',
                                color: 'var(--hause-ink)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              <Minus size={13} />
                            </button>
                            <span style={{ fontSize: '13px', fontWeight: 800, minWidth: '20px', textAlign: 'center', color: 'var(--hause-ink)' }} className="hause-num">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => handleUpdateQuantity(item.product.id, 1)}
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '8px',
                                border: '1px solid var(--hause-maroon)',
                                background: 'var(--hause-maroon)',
                                color: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              <Plus size={13} />
                            </button>
                            <button
                              onClick={() => handleRemoveFromCart(item.product.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--hause-danger)',
                                cursor: 'pointer',
                                padding: '4px',
                                marginLeft: '2px',
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {editingNoteItemId === item.product.id ? (
                          <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                            <input
                              type="text"
                              placeholder="Catatan (e.g. less sugar, oat milk)..."
                              value={itemNoteInput}
                              onChange={(e) => setItemNoteInput(e.target.value)}
                              className="hause-input"
                              style={{ padding: '5px 8px', fontSize: '11.5px' }}
                            />
                            <button
                              onClick={() => handleSaveItemNote(item.product.id)}
                              className="hause-btn-primary"
                              style={{ padding: '5px 12px', fontSize: '11px', borderRadius: '8px' }}
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => {
                              setEditingNoteItemId(item.product.id)
                              setItemNoteInput(item.notes || '')
                            }}
                            style={{
                              fontSize: '11px',
                              marginTop: '4px',
                              color: item.notes ? 'var(--hause-gold)' : 'var(--hause-ink-soft)',
                              cursor: 'pointer',
                              fontWeight: item.notes ? 600 : 500,
                              fontStyle: item.notes ? 'normal' : 'italic',
                            }}
                          >
                            {item.notes ? `Catatan: ${item.notes}` : '+ Tambah catatan menu'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  padding: '12px 14px 16px',
                  borderTop: '1px solid var(--hause-border)',
                  background: 'var(--hause-surface-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--hause-ink-muted)' }}>
                  <span>Subtotal ({totalItemCount} item)</span>
                  <span className="hause-num" style={{ fontWeight: 700 }}>Rp {cartSubtotal.toLocaleString('id-ID')}</span>
                </div>

                {effectiveDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--hause-ink)', fontWeight: 600 }}>
                    <span>{selectedMember ? `Diskon Member (${discountPercent}% · bulat 1rb)` : 'Diskon'}</span>
                    <span className="hause-num">-Rp {effectiveDiscount.toLocaleString('id-ID')}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px dashed var(--hause-border-strong)', paddingTop: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--hause-ink)' }}>Total Tagihan</span>
                  <span style={{ fontSize: '21px', fontWeight: 800, color: 'var(--hause-price)' }} className="hause-num">
                    Rp {cartTotal.toLocaleString('id-ID')}
                  </span>
                </div>

                {/* Quick Payment Method Picker (Cash / QRIS) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  {(
                    [
                      { id: 'CASH', label: 'Cash' },
                      { id: 'QRIS', label: 'QRIS' },
                    ] as const
                  ).map((pm) => {
                    const active = preferredPayMethod === pm.id
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPreferredPayMethod(pm.id)}
                        style={{
                          padding: '8px 6px',
                          borderRadius: '9px',
                          border: active ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                          background: active ? 'var(--hause-maroon-soft)' : 'var(--hause-surface)',
                          color: active ? 'var(--hause-price)' : 'var(--hause-ink-muted)',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {pm.label}
                      </button>
                    )
                  })}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '8px', marginTop: '2px' }}>
                  <button
                    onClick={() => {
                      setMobileCartOpen(false)
                      handleOpenBill()
                    }}
                    disabled={cart.length === 0}
                    className="hause-btn-secondary"
                    style={{
                      padding: '13px 10px',
                      fontSize: '12.5px',
                      opacity: cart.length === 0 ? 0.45 : 1,
                    }}
                  >
                    Open Bill
                  </button>

                  <button
                    onClick={() => {
                      setMobileCartOpen(false)
                      handleProceedCheckout()
                    }}
                    disabled={cart.length === 0}
                    className="hause-btn-primary"
                    style={{
                      padding: '13px 14px',
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: cart.length === 0 ? 'none' : '0 6px 18px rgba(98, 33, 40, 0.28)',
                    }}
                  >
                    <CreditCard size={16} /> Bayar Sekarang
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ─── Sub-Tab: Open Bills ─────────────────────────── */}
        {activeTab === 'open_bills' && (
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            <div style={{ maxWidth: '800px', margin: '0 auto' }}>
              <div style={{ marginBottom: '18px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                  Daftar Pesanan Belum Selesai (Open Bill)
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--hause-ink-soft)', margin: '4px 0 0' }}>
                  Pesanan yang disimpan sementara sebelum pembayaran
                </p>
              </div>

              {openBills.length === 0 ? (
                <div
                  style={{
                    padding: '40px',
                    textAlign: 'center',
                    background: 'var(--hause-surface)',
                    borderRadius: '12px',
                    color: 'var(--hause-ink-soft)',
                    fontSize: '13px',
                  }}
                >
                  Tidak ada open bill saat ini. Semua pesanan telah diselesaikan.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {openBills.map((ord) => (
                    <div
                      key={ord.id}
                      style={{
                        padding: '16px',
                        borderRadius: '12px',
                        background: 'var(--hause-surface)',
                        border: '1px solid var(--hause-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--hause-ink)' }}>
                            #{ord.order_number}
                          </span>
                          <span
                            style={{
                              fontSize: '10px',
                              background: 'rgba(98, 33, 40, 0.4)',
                              border: '1px solid rgba(139, 26, 26, 0.6)',
                              color: 'var(--hause-price)',
                              padding: '2px 8px',
                              borderRadius: '10px',
                              fontWeight: 700,
                            }}
                          >
                            {ord.order_type === 'DINE_IN'
                              ? `Meja ${ord.table_number || '-'}`
                              : 'Takeaway'}
                          </span>
                          {ord.customer_name && (
                            <span style={{ fontSize: '12px', color: 'var(--hause-ink-muted)' }}>
                              • {ord.customer_name}
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: '11px',
                            color: 'var(--hause-ink-soft)',
                            marginTop: '6px',
                          }}
                        >
                          {ord.items?.map((it) => `${it.quantity}x ${it.product_name}`).join(', ')}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--hause-price)' }}>
                            Rp {ord.total_amount.toLocaleString('id-ID')}
                          </div>
                          <div style={{ fontSize: '10px', color: 'var(--hause-ink-soft)' }}>
                            {new Date(ord.created_at).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() => handleResumeOpenBill(ord)}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '8px',
                              border: 'none',
                              background: '#622128',
                              color: '#fff',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Lanjutkan Bayar
                          </button>
                          {role === 'owner' && (
                            <button
                              onClick={() => handleCancelOpenBill(ord.id, ord.order_number)}
                              style={{
                                padding: '8px 12px',
                                borderRadius: '8px',
                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: '#ef4444',
                                fontSize: '12px',
                                cursor: 'pointer',
                              }}
                            >
                              Batalkan
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── Sub-Tab: History (Paid Receipts) ─────────────── */}
        {activeTab === 'history' && (
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            <div style={{ maxWidth: '800px', margin: '0 auto' }}>
              <div style={{ marginBottom: '18px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                  Riwayat Struk & Transaksi Méra Hause
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--hause-ink-soft)', margin: '4px 0 0' }}>
                  Daftar transaksi yang telah dibayar lunas
                </p>
              </div>

              {/* Security Lock Banner for Crew */}
              {role !== 'owner' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '11.5px',
                    color: 'var(--hause-ink-muted)',
                    background: 'var(--hause-surface)',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    marginBottom: '16px',
                    border: '1px solid var(--hause-border)',
                  }}
                >
                  <Lock size={14} color="#E0B88A" style={{ flexShrink: 0 }} />
                  <span>
                    Salah input? Klik <strong>Ajukan Void</strong> lalu langsung input ulang transaksi yang benar. Owner akan menyetujui saat sempat.
                  </span>
                </div>
              )}

              {/* Owner Pending Void Approval Panel */}
              {role === 'owner' && pendingVoidOrders.length > 0 && (
                <div
                  style={{
                    marginBottom: '16px',
                    padding: '14px',
                    borderRadius: '12px',
                    background: 'rgba(217, 119, 6, 0.08)',
                    border: '1px solid rgba(217, 119, 6, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#d97706' }}>
                      Pengajuan Void Menunggu Approval ({pendingVoidOrders.length})
                    </span>
                  </div>
                  {pendingVoidOrders.map((ord) => {
                    const req = parseVoidRequest(ord.notes)
                    if (!req) return null
                    return (
                      <div
                        key={`req-${ord.id}`}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'var(--hause-surface)',
                          border: '1px solid var(--hause-border)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                            #{ord.order_number} · Rp {ord.total_amount.toLocaleString('id-ID')}
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)', marginTop: '2px' }}>
                            Alasan: <strong>{req.reason}</strong> · oleh {req.by} ({req.at})
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() => handleRejectVoidRequest(ord)}
                            style={{
                              padding: '7px 11px',
                              borderRadius: '8px',
                              border: '1px solid var(--hause-border-strong)',
                              background: 'transparent',
                              color: 'var(--hause-ink-muted)',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Tolak
                          </button>
                          <button
                            onClick={() =>
                              handleVoidPaidOrder(ord.id, ord.order_number, req.reason, req.by)
                            }
                            style={{
                              padding: '7px 12px',
                              borderRadius: '8px',
                              border: 'none',
                              background: '#dc2626',
                              color: '#fff',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Setujui Void
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {paidOrders.length === 0 ? (
                <div
                  style={{
                    padding: '40px',
                    textAlign: 'center',
                    background: 'var(--hause-surface)',
                    borderRadius: '12px',
                    color: 'var(--hause-ink-soft)',
                    fontSize: '13px',
                  }}
                >
                  Belum ada transaksi terselesaikan hari ini.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {paidOrders.map((ord) => {
                    const voidReq = parseVoidRequest(ord.notes)
                    return (
                    <div
                      key={ord.id}
                      style={{
                        padding: '16px',
                        borderRadius: '12px',
                        background: 'var(--hause-surface)',
                        border: voidReq
                          ? '1px solid rgba(217, 119, 6, 0.45)'
                          : '1px solid var(--hause-border)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--hause-ink)' }}>
                            #{ord.order_number}
                          </span>
                          <span
                            style={{
                              fontSize: '10px',
                              background: 'rgba(34, 197, 94, 0.15)',
                              color: 'var(--hause-emerald)',
                              border: '1px solid rgba(34, 197, 94, 0.3)',
                              padding: '2px 8px',
                              borderRadius: '10px',
                              fontWeight: 700,
                            }}
                          >
                            LUNAS ({ord.payment_method})
                          </span>
                          {voidReq && (
                            <span
                              style={{
                                fontSize: '10px',
                                background: 'rgba(217, 119, 6, 0.14)',
                                color: '#d97706',
                                border: '1px solid rgba(217, 119, 6, 0.35)',
                                padding: '2px 8px',
                                borderRadius: '10px',
                                fontWeight: 700,
                              }}
                            >
                              Menunggu Void · {voidReq.reason}
                            </span>
                          )}
                          <span style={{ fontSize: '12px', color: 'var(--hause-ink-muted)' }}>
                            • {ord.order_type === 'DINE_IN' ? `Meja ${ord.table_number || '-'}` : 'Takeaway'}
                          </span>
                        </div>

                        <div
                          style={{
                            fontSize: '11px',
                            color: 'var(--hause-ink-soft)',
                            marginTop: '6px',
                          }}
                        >
                          {ord.items?.map((it) => `${it.quantity}x ${it.product_name}`).join(', ')}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--hause-price)' }}>
                            Rp {ord.total_amount.toLocaleString('id-ID')}
                          </div>
                          <div style={{ fontSize: '10px', color: 'var(--hause-ink-soft)' }}>
                            {new Date(ord.created_at).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            onClick={() => {
                              setReprintMode('customer')
                              setReprintOrder(ord)
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              border: '1px solid var(--hause-border-strong)',
                              background: 'var(--hause-surface-soft)',
                              color: 'var(--hause-ink)',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <Printer size={13} /> Cetak Struk
                          </button>

                          {role !== 'owner' && !voidReq && (
                            <button
                              onClick={() => {
                                setVoidRequestTarget(ord)
                                setVoidRequestReason('')
                              }}
                              title="Ajukan pembatalan transaksi ke Owner"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: '1px solid rgba(217, 119, 6, 0.35)',
                                background: 'rgba(217, 119, 6, 0.1)',
                                color: '#d97706',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Ajukan Void
                            </button>
                          )}

                          {role === 'owner' && (
                            <button
                              onClick={() =>
                                handleVoidPaidOrder(
                                  ord.id,
                                  ord.order_number,
                                  voidReq?.reason || '',
                                  voidReq?.by
                                )
                              }
                              title="Batalkan / Void Transaksi (Khusus Owner)"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                background: 'rgba(239, 68, 68, 0.08)',
                                color: '#ef4444',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={12} /> Void
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )})}
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* ─── Modals ───────────────────────────────────────── */}
      {/* Checkout Modal with Cash Calculator & Auto-Bluetooth Printing */}
      {checkoutOrder && (
        <CafeCheckoutModal
          order={checkoutOrder}
          onClose={() => setCheckoutOrder(null)}
          onComplete={(completed) => {
            handleCompletePayment(completed)
          }}
        />
      )}

      {/* Reprint Receipt Modal */}
      {reprintOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
        >
          <div
            style={{
              background: 'var(--hause-surface-elevated)',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Cetak Ulang Struk</h3>
              <button
                onClick={() => setReprintOrder(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--hause-ink-muted)',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <CafeReceipt order={reprintOrder} mode={reprintMode} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  onClick={async () => {
                    setReprintMode('customer')
                    await bluetoothPrinter.printReceipt(reprintOrder)
                    showToast('Perintah cetak struk dikirim!')
                  }}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#622128',
                    color: '#fff',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Printer size={14} /> Print Struk
                </button>
                <button
                  onClick={async () => {
                    setReprintMode('checker')
                    await bluetoothPrinter.printChecker(reprintOrder)
                    showToast('Perintah cetak checker dikirim!')
                  }}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--hause-maroon)',
                    background: 'var(--hause-maroon-soft)',
                    color: 'var(--hause-price)',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Printer size={14} /> Print Checker
                </button>
              </div>
              <button
                onClick={() => setReprintOrder(null)}
                style={{
                  width: '100%',
                  padding: '9px',
                  borderRadius: '8px',
                  border: '1px solid var(--hause-border-strong)',
                  background: 'transparent',
                  color: 'var(--hause-ink)',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '12px',
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Void Confirmation Modal (PIN + Reason Required) */}
      {voidTarget && role === 'owner' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleConfirmVoid}
            style={{
              background: 'var(--hause-surface-elevated)',
              border: '1px solid var(--hause-border-strong)',
              borderRadius: '16px',
              padding: '20px',
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 20px 44px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Lock size={16} color="#ef4444" />
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                  Void Transaksi #{voidTarget.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--hause-ink-muted)',
                  cursor: 'pointer',
                  fontSize: '16px',
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ fontSize: '12px', color: 'var(--hause-ink-muted)', lineHeight: 1.45 }}>
              {voidTarget.type === 'PAID'
                ? 'Khusus Owner. Transaksi akan dikeluarkan dari omset dan stok bahan otomatis dikembalikan.'
                : 'Khusus Owner. Open bill akan dibatalkan dan dicatat di log.'}
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink)', marginBottom: '6px' }}>
                Alasan Void
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                {['Salah input menu', 'Salah metode bayar', 'Customer batal', 'Duplikat order'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVoidReason(preset)}
                    style={{
                      padding: '5px 9px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border:
                        voidReason === preset
                          ? '1px solid #ef4444'
                          : '1px solid var(--hause-border-strong)',
                      background:
                        voidReason === preset
                          ? 'rgba(239, 68, 68, 0.14)'
                          : 'var(--hause-surface)',
                      color: voidReason === preset ? '#ef4444' : 'var(--hause-ink-muted)',
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Atau tulis alasan lain..."
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="hause-input"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink)', marginBottom: '6px' }}>
                Konfirmasi PIN Owner
              </div>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Masukkan PIN Owner..."
                value={voidPin}
                onChange={(e) => {
                  setVoidPin(e.target.value)
                  if (voidError) setVoidError('')
                }}
                className="hause-input"
                style={{ width: '100%', boxSizing: 'border-box', letterSpacing: '3px', fontWeight: 700 }}
              />
            </div>

            {voidError && (
              <div
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: '#ef4444',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                {voidError}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '8px', marginTop: '2px' }}>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                disabled={voidProcessing}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--hause-border-strong)',
                  background: 'transparent',
                  color: 'var(--hause-ink)',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={voidProcessing}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: voidProcessing ? 'wait' : 'pointer',
                }}
              >
                {voidProcessing ? 'Memverifikasi...' : 'Konfirmasi Void'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Crew Void Request Modal (Pending Owner Approval) */}
      {voidRequestTarget && role !== 'owner' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleSubmitVoidRequest}
            style={{
              background: 'var(--hause-surface-elevated)',
              border: '1px solid var(--hause-border-strong)',
              borderRadius: '16px',
              padding: '20px',
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 20px 44px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                Ajukan Void #{voidRequestTarget.order_number}
              </h3>
              <button
                type="button"
                onClick={() => setVoidRequestTarget(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--hause-ink-muted)',
                  cursor: 'pointer',
                  fontSize: '16px',
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ fontSize: '12px', color: 'var(--hause-ink-muted)', lineHeight: 1.45 }}>
              Transaksi akan ditandai <strong>Menunggu Void</strong>. Kamu bisa langsung input ulang transaksi yang benar tanpa menunggu Owner membalas.
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--hause-ink)', marginBottom: '6px' }}>
                Alasan Salah Input
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                {['Salah input menu', 'Salah metode bayar', 'Customer batal', 'Duplikat order'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVoidRequestReason(preset)}
                    style={{
                      padding: '5px 9px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border:
                        voidRequestReason === preset
                          ? '1px solid #d97706'
                          : '1px solid var(--hause-border-strong)',
                      background:
                        voidRequestReason === preset
                          ? 'rgba(217, 119, 6, 0.14)'
                          : 'var(--hause-surface)',
                      color: voidRequestReason === preset ? '#d97706' : 'var(--hause-ink-muted)',
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Atau tulis keterangan singkat..."
                value={voidRequestReason}
                onChange={(e) => setVoidRequestReason(e.target.value)}
                className="hause-input"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setVoidRequestTarget(null)}
                disabled={voidRequestSubmitting}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--hause-border-strong)',
                  background: 'transparent',
                  color: 'var(--hause-ink)',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={voidRequestSubmitting || !voidRequestReason.trim()}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#d97706',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: voidRequestSubmitting || !voidRequestReason.trim() ? 'not-allowed' : 'pointer',
                  opacity: !voidRequestReason.trim() ? 0.5 : 1,
                }}
              >
                {voidRequestSubmitting ? 'Mengirim...' : 'Kirim ke Owner'}
              </button>
            </div>
          </form>
        </div>
      )}

      <NativePrinterPickerModal btState={btState} onToast={showToast} />
    </div>
  )
}
