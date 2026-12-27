// =============================================================
// Méra Hause POS — Type Definitions (FreeKasir Architecture)
// =============================================================

export interface CafeCategory {
  id: string
  name: string
  icon?: string
  sort_order: number
  is_active: boolean
}

export interface CafeProduct {
  id: string
  category_id?: string | null
  code?: string | null
  name: string
  description?: string | null
  price: number
  cost_price?: number
  image_url?: string | null
  is_available: boolean
  sort_order: number
}

export interface CafeCartItem {
  product: CafeProduct
  quantity: number
  notes?: string
  subtotal: number
}

export type CafeOrderType = 'DINE_IN' | 'TAKEAWAY'
export type CafePaymentMethod = 'CASH' | 'QRIS' | 'CASH_QRIS' | 'TRANSFER'
export type CafeOrderStatus = 'OPEN_BILL' | 'PAID' | 'CANCELLED' | 'REFUNDED'

export interface CafeOrderItem {
  id?: string
  order_id?: string
  product_id?: string | null
  product_name: string
  price: number
  quantity: number
  notes?: string
  subtotal: number
}

export interface CafeOrder {
  id: string
  order_number: string
  order_type: CafeOrderType
  table_number?: string | null
  customer_name?: string | null
  subtotal: number
  discount_amount: number
  discount_type?: 'PERCENT' | 'NOMINAL' | 'NONE'
  total_amount: number
  payment_method?: CafePaymentMethod | null
  cash_tendered: number
  change_amount: number
  status: CafeOrderStatus
  cashier_id?: string | null
  cashier_name?: string | null
  notes?: string | null
  created_at: string
  items?: CafeOrderItem[]
  /** Optional transient member metadata for receipt printing */
  member_code?: string | null
  member_name?: string | null
  member_stamps_after?: number | null
}
