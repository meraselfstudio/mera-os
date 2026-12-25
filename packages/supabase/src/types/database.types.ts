// =============================================================
// @mera/supabase — database.types.ts
// Generated types matching production schema v2
// All 5 tables: crew, attendance, products, registrations, transactions
// =============================================================

// ── Crew ──────────────────────────────────────────────────────
export type CrewRole = 'Admin' | 'Crew' | 'Intern' | 'Cafe'
export type StatusGaji = 'PRO' | 'INTERN'

export interface Crew {
    id: string
    nama: string
    role: CrewRole
    status_gaji: StatusGaji
    pin_hash: string | null
    is_active: boolean
    created_at: string
}

// ── Attendance ────────────────────────────────────────────────
// NOTE: Isolated from customer tables — HR use only.
// DO NOT JOIN with registrations or transactions.
export type AttendanceStatus = 'ACTIVE' | 'COMPLETED'

export interface Attendance {
    id: string
    crew_id: string
    clock_in: string        // ISO timestamp — locked at clock-in
    clock_out: string | null
    shift_type: string      // 'Weekday Full Time' | 'Weekend Shift 1' | 'Weekend Shift 2' | 'Weekend Full Time'
    base_rate: number       // Locked at clock-in — won't change if admin updates crew
    late_minutes: number    // Auto-calculated vs scheduled shift start
    penalty_amount: number  // late_minutes / 10 * 5000 IDR (always 0 for INTERN)
    bonus_amount: number    // Calculated at clock-out. 0 for INTERN.
    photo_in_url: string | null  // Supabase Storage URL for clock-in photo
    photo_out_url: string | null // Supabase Storage URL for clock-out photo
    status: AttendanceStatus
    created_at: string
}

// ── Studios ───────────────────────────────────────────────────
export interface Studio {
    id: string
    name: string
    description: string | null
    emoji: string | null
    accent?: string
    bg_gradient?: string
    image_url: string | null
    shared_slots_group: string | null
    allowed_categories: string[] | null
    sort_order: number
    is_active: boolean
    created_at?: string
}


// ── Products ──────────────────────────────────────────────────
export type TipeHarga = 'normal' | 'bertingkat'

export interface Product {
    id: number               // SERIAL — integer, not UUID
    nama: string
    kategori: string
    deskripsi: string | null
    tipe_harga: TipeHarga
    harga_dasar: number      // Used when tipe_harga = 'normal'
    tier_1: number | null    // Price for 1st unit/person tier
    tier_2: number | null    // Price for 2nd unit/person tier
    tier_3: number | null    // Price for 3rd unit/person tier
    tier_lebih: number | null // Price beyond all tiers
    is_active: boolean
    max_orang: number        // Max participants per session (e.g. 2, 8)
    default_bw: boolean      // TRUE = BW by default; customer must add 'Edited + Colored'
    is_addon: boolean        // TRUE = this is a selectable add-on (not main package)
    metadata: Record<string, unknown> | null  // JSONB — used for frame overlays etc.
    // For bertingkat add-ons: how to determine the effective tier count.
    // 'pax'  → price scales with number of people (reserved for future group add-ons)
    // 'qty'  → price scales with units ordered (Add Print, Special Frame)
    // Optional — defaults to 'qty' in all pricing logic (safe before migration runs)
    pricing_basis?: 'pax' | 'qty'
}

/**
 * Calculate total price for a bertingkat (tiered) product.
 *
 * Pricelist semantics (Add Print, Special Frame, etc.):
 *   qty === 1  → tier_1           (e.g. Basic 15.000, Special 25.000)
 *   qty === 2  → tier_2           (e.g. Basic 30.000, Special 40.000)
 *   qty === 3  → tier_3           (e.g. Basic 35.000, Special 50.000)
 *   qty > 3    → qty * tier_lebih (e.g. Basic 4×13.000 = 52.000, Special 4×19.000 = 76.000)
 *
 * @param product Product with tiered pricing
 * @param qty     Number of units (or pax when pricing_basis === 'pax')
 */
export function hitungHargaBertingkat(product: Product, qty: number): number {
    if (product.tipe_harga === 'normal') return product.harga_dasar
    if (qty <= 0) return 0

    const tiers = [product.tier_1, product.tier_2, product.tier_3]
    const validTiers = tiers.filter((t): t is number => t !== null)

    if (qty <= validTiers.length) {
        return validTiers[qty - 1]
    }

    // Beyond explicit tiers (>3): all units are priced at tier_lebih per unit
    const unitRate = product.tier_lebih ?? product.harga_dasar
    return qty * unitRate
}

// ── Booking Price Calculation (Shared) ───────────────────────
// This is the SINGLE source of truth for price calculation.
// Used by BOTH customer-portal (BookingFlow) and pos-dashboard (payment modal).
// Never duplicate this logic in individual apps.

/** Shape of the addons JSON column stored in registrations */
export interface BookingAddons {
    room?: string | null
    variant?: string | null
    selected_addons?: string[]
    pax?: number
    product_id?: number | null   // main product id — stored since v2.1, absent in older bookings
    computed_price?: number       // price snapshot at booking time
    mpc_member_code?: string | null   // Optional Méra Member Card code for active members
    mpc_benefit_claim?: string | null // Optional daily benefit note (e.g. 'Weekday: Free 5 Menit atau 1 Print')
}

export interface BookingLineItem {
    label: string
    price: number
}

/** Internal helper — derive how many people the base package covers */
function getProductBaseCapacity(product: Product, room?: string | null): number {
    if (product.max_orang && product.max_orang > 0) return product.max_orang
    const n = product.nama.toLowerCase()
    if (n.includes('party')) return 8
    if (n.includes('pas photo couple')) return 2
    if (n.includes('pas photo package') || n.includes('thematic package')) return 2
    if ((room ?? '').toLowerCase().includes('basic')) return 2
    return 1
}

/**
 * Derive the itemised price breakdown for a booking.
 *
 * Rules:
 *  - Prefers product_id when present (exact match, most accurate).
 *  - Falls back to room → kategori inference for bookings that predate v2.1
 *    (category comparison is always case-insensitive).
 *  - Add-on prices come from product.harga_dasar; falls back to 20 000 IDR
 *    only when no matching add-on product is found in the catalogue.
 *
 * @param products All active products from Supabase (addon + non-addon).
 * @param addons   The addons JSON field from the registration row.
 */
export function calcBookingLineItems(
    products: Product[],
    addons: BookingAddons | null | undefined,
): BookingLineItem[] {
    if (!addons) return []

    const items: BookingLineItem[] = []
    const room = addons.room
    const selectedAddons = addons.selected_addons ?? []
    const pax = addons.pax ?? 1

    // ── 1. Find main product ─────────────────────────────────────
    let mainProduct: Product | null = null

    if (addons.product_id != null) {
        // Exact match — most reliable path (v2.1+)
        mainProduct = products.find(p => p.id === addons.product_id && !p.is_addon) ?? null
    }

    if (!mainProduct) {
        // Fallback: infer from room label → kategori
        // Always compare lowercase so DB storage case doesn't matter.
        const roomLower = (room ?? '').toLowerCase()
        let kategori = ''
        if (roomLower === 'pas photo') kategori = 'pas photo'
        else if (roomLower === 'close up room') kategori = 'close up room'
        else if (roomLower === 'basic studio') kategori = 'basic studio'
        else if (roomLower.includes('closet') || roomLower.includes('granma') || roomLower.includes('grandma')) kategori = "granma's closet"

        const candidates = products.filter(
            p => !p.is_addon && p.kategori.toLowerCase() === kategori,
        )
        mainProduct =
            candidates.length === 1
                ? candidates[0]
                : candidates.sort((a, b) => {
                      const fitA = a.max_orang >= pax ? a.max_orang : 999
                      const fitB = b.max_orang >= pax ? b.max_orang : 999
                      return fitA - fitB
                  })[0] ?? null
    }

    if (mainProduct) {
        const basePrice =
            mainProduct.tipe_harga === 'bertingkat'
                ? hitungHargaBertingkat(mainProduct, pax)
                : mainProduct.harga_dasar
        items.push({ label: mainProduct.nama, price: basePrice })

        // Tiered ('bertingkat') products already include per-person pricing for all pax
        if (mainProduct.tipe_harga !== 'bertingkat') {
            const baseCapacity = getProductBaseCapacity(mainProduct, room)
            const extraPax = Math.max(0, pax - baseCapacity)
            if (extraPax > 0) {
                // Look up Add Person rate from products table; fall back to 25.000 if not found
                const addPersonProduct = products.find(
                    p => p.is_addon && p.nama.toLowerCase().replace(/[\s_]+/g, '') === 'addperson',
                )
                const addPersonRate = addPersonProduct?.harga_dasar ?? 25_000
                items.push({ label: `Add Person (${extraPax}×)`, price: extraPax * addPersonRate })
            }
        }
    }

    // ── 2. Selected add-ons ──────────────────────────────────────
    // Group selected_addons by name to get quantity for each
    const addonCounts: Record<string, number> = {}
    for (const addonName of selectedAddons) {
        addonCounts[addonName] = (addonCounts[addonName] || 0) + 1
    }
    for (const [addonName, qty] of Object.entries(addonCounts)) {
        const normalized = addonName.toLowerCase().replace(/[\s_]+/g, '')
        const addonProduct = products.find(
            p =>
                p.is_addon &&
                (p.nama.toLowerCase().replace(/[\s_]+/g, '') === normalized ||
                    (normalized === 'editedcolored' && p.nama.toLowerCase().includes('edit'))),
        )
        if (addonProduct) {
            let price = 0
            if (addonProduct.tipe_harga === 'bertingkat') {
                // pricing_basis determines what the tier dimension means:
                //   'pax' → EDITED_COLORED style: 1 booking entry covers the whole group,
                //            so price depends on pax (group size). qty=1 stored at booking
                //            time means "for all pax people".
                //   'qty' → Add Print / Special Frame style: each unit is priced
                //            independently. 1 print = tier_1, 2 prints = tier_1+tier_2.
                const effectivePax = addonProduct.pricing_basis === 'pax'
                    ? (qty > 1 ? qty : pax)   // per-group: cover all people when qty=1
                    : qty                      // per-unit: use actual quantity ordered
                price = hitungHargaBertingkat(addonProduct, effectivePax)
            } else {
                price = addonProduct.harga_dasar * qty
            }
            items.push({ label: `${addonProduct.nama}${qty > 1 ? ` ×${qty}` : ''}`, price })
        } else if (addonName === 'EDITED_COLORED') {
            items.push({ label: 'Edited & Colored Photo', price: 20_000 * qty })
        } else {
            items.push({ label: addonName.replace(/_/g, ' '), price: 20_000 * qty })
        }
    }

    // ── 3. Fallback ──────────────────────────────────────────────
    // Old booking with no matching product — show the snapshotted price as one line.
    if (items.length === 0 && addons.computed_price) {
        items.push({ label: room ?? 'Session', price: addons.computed_price })
    }

    return items
}

// ── Registrations ─────────────────────────────────────────────
export type BookingType = 'ONLINE_QRIS' | 'ONLINE_KEEPSLOT'
export type RegistrationStatus = 'PENDING' | 'VERIFIED' | 'PROCESSED' | 'COMPLETED' | 'EXPIRED'

export interface Registration {
    id: string
    customer_name: string
    instagram_handle: string   // For follow-up via IG DM, e.g. "@ayubudi"
    booking_type: BookingType
    /**
     * Status:
     * - PENDING: Awaiting staff verification
     * - VERIFIED: Verified, not yet started
     * - PROCESSED: In studio/session started
     * - COMPLETED: Session finished and paid
     * - EXPIRED: Booking expired (no-show, not paid, or KEEPSLOT expired)
     */
    status: RegistrationStatus
    session_id: string | null  // DD-SANITIZEDNAME-CODE format
    preferred_date: string | null
    preferred_time: string | null
    addons: BookingAddons | null
    expires_at: string | null  // Non-null only for ONLINE_KEEPSLOT (now + 6h)
    checked_in_at: string | null  // Set when customer self-check-in via QR at studio
    created_at: string
}

// ── Transactions ──────────────────────────────────────────────
// session_id format: DD-NAME-CODE (e.g. "27-AYU-MR")
// macOS-safe: only alphanumerics and hyphens
export type TransactionStatus = 'ACTIVE' | 'PAID' | 'REFUNDED' | 'VOID'
export type PaymentMethod = 'CASH' | 'TRANSFER' | 'QRIS' | 'ONLINE_QRIS'

export interface Transaction {
    id: string
    session_id: string            // DD-NAME-CODE format, macOS folder-safe
    registration_id: string | null
    processed_by: string | null   // crew.id — cashier audit trail
    selection_start_time: string | null  // 5-minute selection timer start
    total_amount: number
    discount_amount: number
    discount_reason: string | null  // REQUIRED if discount_amount > 0 (Owner audit)
    payment_method: PaymentMethod | null
    status: TransactionStatus
    created_at: string
}

// ── Joined / View Types ───────────────────────────────────────
export interface TransactionWithCrew extends Transaction {
    crew: Pick<Crew, 'id' | 'nama' | 'role'> | null
}

export interface TransactionWithRegistration extends Transaction {
    registrations: Registration | null
}

// ── Payroll Result (from Edge Function) ──────────────────────
export interface PayrollResult {
    crew_id: string
    nama: string
    status_gaji: StatusGaji
    shift_type: string
    base_rate: number
    late_minutes: number
    penalty_amount: number // = late_minutes / 10 * 5000 (always 0 for INTERN)
    net_pay: number        // base_rate - penalty_amount
    note?: string          // 'INTERN: penalty bypassed'
}

// ── Expenses (New) ────────────────────────────────────────────
export interface Expense {
    id: string
    tanggal: string
    keterangan: string
    kategori: string
    jumlah: number
    metode_bayar: 'CASH' | 'QRIS'
    created_at: string
}

// ── PhoneBooth Photos ─────────────────────────────────────────
export interface PhoneBoothPhoto {
    id: string
    strip_url: string
    filter: string
    photo_count: number
    promo_consent: boolean
    created_at: string
}

// ── Méra Member Card Ecosystem ───────────────────────────────
export type MpcMemberStatus = 'pending_payment' | 'active' | 'expired'
export type MpcMembershipTierType = 'new' | 'early_renewal' | 'renewal'
export type MpcCardDesign = 'minimalist_light' | 'minimalist_dark' | 'vintage_light' | 'vintage_dark'

export type MpcBenefitType =
    | 'signup_free_5min'
    | 'weekday_free_5min'
    | 'weekday_free_print'
    | 'weekend_free_print'
    | 'birthday_treat'
    | 'special_event_treat'
    | 'review_follow_print'
    | 'hause_stamp_add'
    | 'hause_stamp_remove'
    | 'studio_stamp_add'
    | 'studio_stamp_remove'
    | 'hause_milestone_5_weekday_drink'
    | 'hause_milestone_10'
    | 'studio_milestone_3'
    | 'studio_milestone_5'
    | 'carry_hause_milestone_10'
    | 'carry_studio_milestone_5'
    | 'full_collection_vip_merch'
    | 'membership_early_renewal_30k'
    | 'membership_renewal_35k'
    | 'membership_renewal_40k'

export type MpcDayType = 'weekday' | 'weekend'
export type MpcOcrStatus = 'verified' | 'manual_review'
export type MpcApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface MpcMember {
    id: string
    member_code: string          // Format: MERA-26-XXXX
    full_name: string
    instagram_handle: string     // Normalized lowercase tanpa '@'
    birth_date: string           // YYYY-MM-DD
    avatar_url: string | null
    card_design?: MpcCardDesign | 'identification' | 'retro'
    status: MpcMemberStatus
    membership_tier_type: MpcMembershipTierType
    valid_from: string | null
    valid_until: string | null
    activated_by: string | null
    has_official_photo: boolean
    hause_stamps: number         // 0..10 (initial 2 for new member, 0 on renewal)
    studio_stamps: number        // 0..5  (initial 1 for new member, 0 on renewal)
    carry_hause_stamps?: number  // Unfinished Hause stamps carried over from previous period
    carry_studio_stamps?: number // Unfinished Studio stamps carried over from previous period
    carry_hause_claimed?: boolean
    carry_studio_claimed?: boolean
    full_collection_claimed?: boolean
    renewal_count?: number
    has_vip_badge: boolean
    hause_5_claimed: boolean
    hause_10_claimed: boolean
    studio_3_claimed: boolean
    studio_5_claimed: boolean
    created_at: string
}

export interface MpcRedemption {
    id: string
    member_id: string
    benefit_type: MpcBenefitType
    notes: string | null
    staff_name: string | null
    redeemed_at: string
}

export interface MpcStampClaim {
    id: string
    member_id: string
    receipt_image_url: string
    receipt_number: string | null
    receipt_date: string         // YYYY-MM-DD
    detected_total: number
    day_type: MpcDayType
    calculated_stamps: number    // 1 or 2
    ocr_status: MpcOcrStatus
    approval_status: MpcApprovalStatus
    created_at: string
}

export interface MpcStampClaimWithMember extends MpcStampClaim {
    mera_members: Pick<MpcMember, 'id' | 'member_code' | 'full_name' | 'instagram_handle' | 'hause_stamps' | 'has_vip_badge' | 'status'> | null
}

// ── Supabase Database helper type ─────────────────────────────
export interface Database {
    public: {
        Tables: {
            studios: {
                Row: Studio
                Insert: Omit<Studio, 'id' | 'created_at'>
                Update: Partial<Omit<Studio, 'id' | 'created_at'>>
            }
            crew: {
                Row: Crew
                Insert: Omit<Crew, 'id' | 'created_at'>
                Update: Partial<Omit<Crew, 'id' | 'created_at'>>
            }
            attendance: {
                Row: Attendance
                Insert: Omit<Attendance, 'id' | 'created_at'>
                Update: Partial<Omit<Attendance, 'id' | 'created_at'>>
            }
            products: {
                Row: Product
                Insert: Omit<Product, 'id'>
                Update: Partial<Omit<Product, 'id'>>
            }
            registrations: {
                Row: Registration
                Insert: Omit<Registration, 'id' | 'created_at'>
                Update: Partial<Omit<Registration, 'id' | 'created_at'>>
            }
            transactions: {
                Row: Transaction
                Insert: Omit<Transaction, 'id' | 'created_at'>
                Update: Partial<Omit<Transaction, 'id' | 'created_at'>>
            }
            expenses: {
                Row: Expense
                Insert: Omit<Expense, 'id' | 'created_at'>
                Update: Partial<Omit<Expense, 'id' | 'created_at'>>
            }
            phonebooth_photos: {
                Row: PhoneBoothPhoto
                Insert: Omit<PhoneBoothPhoto, 'id' | 'created_at'>
                Update: Partial<Omit<PhoneBoothPhoto, 'id' | 'created_at'>>
            }
            mera_members: {
                Row: MpcMember
                Insert: Omit<MpcMember, 'id' | 'created_at' | 'status' | 'card_design' | 'membership_tier_type' | 'valid_from' | 'valid_until' | 'activated_by' | 'has_official_photo' | 'hause_stamps' | 'studio_stamps' | 'has_vip_badge' | 'hause_5_claimed' | 'hause_10_claimed' | 'studio_3_claimed' | 'studio_5_claimed' | 'avatar_url'> & {
                    avatar_url?: string | null
                    card_design?: MpcCardDesign
                    status?: MpcMemberStatus
                    membership_tier_type?: MpcMembershipTierType
                    valid_from?: string | null
                    valid_until?: string | null
                    activated_by?: string | null
                    has_official_photo?: boolean
                    hause_stamps?: number
                    studio_stamps?: number
                    has_vip_badge?: boolean
                    hause_5_claimed?: boolean
                    hause_10_claimed?: boolean
                    studio_3_claimed?: boolean
                    studio_5_claimed?: boolean
                }
                Update: Partial<Omit<MpcMember, 'id' | 'created_at'>>
            }
            mera_member_redemptions: {
                Row: MpcRedemption
                Insert: Omit<MpcRedemption, 'id' | 'redeemed_at' | 'notes' | 'staff_name'> & {
                    notes?: string | null
                    staff_name?: string | null
                }
                Update: Partial<Omit<MpcRedemption, 'id' | 'redeemed_at'>>
            }
            mera_member_stamp_claims: {
                Row: MpcStampClaim
                Insert: Omit<MpcStampClaim, 'id' | 'created_at' | 'receipt_number' | 'ocr_status' | 'approval_status'> & {
                    receipt_number?: string | null
                    ocr_status?: MpcOcrStatus
                    approval_status?: MpcApprovalStatus
                }
                Update: Partial<Omit<MpcStampClaim, 'id' | 'created_at'>>
            }
            cafe_categories: {
                Row: {
                    id: string
                    name: string
                    icon: string | null
                    sort_order: number
                    is_active: boolean
                    created_at: string
                }
                Insert: {
                    id?: string
                    name: string
                    icon?: string | null
                    sort_order?: number
                    is_active?: boolean
                    created_at?: string
                }
                Update: Partial<{
                    id: string
                    name: string
                    icon: string | null
                    sort_order: number
                    is_active: boolean
                    created_at: string
                }>
            }
            cafe_products: {
                Row: {
                    id: string
                    category_id: string | null
                    code: string | null
                    name: string
                    description: string | null
                    price: number
                    cost_price: number
                    image_url: string | null
                    is_available: boolean
                    sort_order: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    category_id?: string | null
                    code?: string | null
                    name: string
                    description?: string | null
                    price?: number
                    cost_price?: number
                    image_url?: string | null
                    is_available?: boolean
                    sort_order?: number
                    created_at?: string
                }
                Update: Partial<{
                    id: string
                    category_id: string | null
                    code: string | null
                    name: string
                    description: string | null
                    price: number
                    cost_price: number
                    image_url: string | null
                    is_available: boolean
                    sort_order: number
                    created_at: string
                }>
            }
            cafe_orders: {
                Row: {
                    id: string
                    order_number: string
                    order_type: 'DINE_IN' | 'TAKEAWAY'
                    table_number: string | null
                    customer_name: string | null
                    subtotal: number
                    discount_amount: number
                    discount_type: 'PERCENT' | 'NOMINAL' | 'NONE' | null
                    total_amount: number
                    payment_method: 'CASH' | 'QRIS' | 'TRANSFER' | null
                    cash_tendered: number
                    change_amount: number
                    status: 'OPEN_BILL' | 'PAID' | 'CANCELLED' | 'REFUNDED'
                    cashier_id: string | null
                    cashier_name: string | null
                    notes: string | null
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id?: string
                    order_number: string
                    order_type?: 'DINE_IN' | 'TAKEAWAY'
                    table_number?: string | null
                    customer_name?: string | null
                    subtotal?: number
                    discount_amount?: number
                    discount_type?: 'PERCENT' | 'NOMINAL' | 'NONE' | null
                    total_amount?: number
                    payment_method?: 'CASH' | 'QRIS' | 'TRANSFER' | null
                    cash_tendered?: number
                    change_amount?: number
                    status?: 'OPEN_BILL' | 'PAID' | 'CANCELLED' | 'REFUNDED'
                    cashier_id?: string | null
                    cashier_name?: string | null
                    notes?: string | null
                    created_at?: string
                    updated_at?: string
                }
                Update: Partial<{
                    id: string
                    order_number: string
                    order_type: 'DINE_IN' | 'TAKEAWAY'
                    table_number: string | null
                    customer_name: string | null
                    subtotal: number
                    discount_amount: number
                    discount_type: 'PERCENT' | 'NOMINAL' | 'NONE' | null
                    total_amount: number
                    payment_method: 'CASH' | 'QRIS' | 'TRANSFER' | null
                    cash_tendered: number
                    change_amount: number
                    status: 'OPEN_BILL' | 'PAID' | 'CANCELLED' | 'REFUNDED'
                    cashier_id: string | null
                    cashier_name: string | null
                    notes: string | null
                    created_at: string
                    updated_at: string
                }>
            }
            cafe_order_items: {
                Row: {
                    id: string
                    order_id: string
                    product_id: string | null
                    product_name: string
                    price: number
                    quantity: number
                    notes: string | null
                    subtotal: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    order_id: string
                    product_id?: string | null
                    product_name: string
                    price?: number
                    quantity?: number
                    notes?: string | null
                    subtotal?: number
                    created_at?: string
                }
                Update: Partial<{
                    id: string
                    order_id: string
                    product_id: string | null
                    product_name: string
                    price: number
                    quantity: number
                    notes: string | null
                    subtotal: number
                    created_at: string
                }>
            }
        }
    }
}

