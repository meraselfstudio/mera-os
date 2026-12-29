// @mera/supabase — Public API (v2)
export { createClient, supabase } from './client'

// POS-only client with x-mera-pos-key header for RLS authorization
// ⚠️  Use ONLY in pos-dashboard — not in customer-portal
export { createPOSClient } from './pos-client'

// Offline-first status & manual sync triggers
export type { OfflineStatusSnapshot, QueuedMutation } from './offline-engine'
export { getOfflineStatus, subscribeOfflineStatus, syncOfflineQueue } from './offline-engine'

// Re-export all types from the canonical database.types file
export type {
    Database,
    Crew,
    CrewRole,
    Attendance,
    AttendanceStatus,
    Studio,
    Product,
    TipeHarga,
    Registration,
    BookingType,
    RegistrationStatus,
    Transaction,
    TransactionStatus,
    PaymentMethod,
    TransactionWithCrew,
    TransactionWithRegistration,
    PayrollResult,
    StatusGaji,
    Expense,
    // Booking price calculation
    BookingAddons,
    BookingLineItem,
    // Méra Member Card
    MpcMember,
    MpcMemberStatus,
    MpcMembershipTierType,
    MpcCardDesign,
    MpcRedemption,
    MpcBenefitType,
    MpcStampClaim,
    MpcStampClaimWithMember,
    MpcDayType,
    MpcOcrStatus,
    MpcApprovalStatus,
} from './types/database.types'

// Tiered pricing calculator (pure util)
export { hitungHargaBertingkat } from './types/database.types'

// Canonical booking line-item calculator — use this in BOTH customer portal and POS
export { calcBookingLineItems } from './types/database.types'

// Méra Member Card business rules & helpers
export type { MpcCardDesignMeta } from './mpc'
export {
    MPC_PRICE_NEW,
    MPC_PRICE_RENEWAL,
    MPC_PRICE_EARLY_RENEWAL,
    MPC_DURATION_DAYS,
    MPC_HAUSE_STAMP_TARGET,
    MPC_STUDIO_STAMP_TARGET,
    MPC_HAUSE_MIN_STAMP_1,
    MPC_HAUSE_MIN_STAMP_2,
    MPC_HAUSE_MIN_WEEKDAY_SPEND,
    MPC_CARD_DESIGNS,
    normalizeCardDesign,
    getCardDesignMeta,
    MPC_IG_DM_URL,
    MERA_MEMBER_STORAGE_BUCKET,
    MERA_CREW_LOCATIONS,
    getWibNowShifted,
    getWibTodayString,
    getWibDayOfWeek,
    getHauseDayType,
    getDailyBenefitDayType,
    getStudioStampDayType,
    calculateHauseStamps,
    calculateStudioStamps,
    getMemberInitials,
    getMemberInitialsGradient,
    normalizeInstagramHandle,
    generateMemberCode,
    getDaysRemaining,
    getEffectiveMemberStatus,
    isExpiringSoon,
    getRenewalPrice,
    isBirthdayTreatEligible,
    formatMpcDateId,
    formatMpcDateSlash,
    MPC_BENEFIT_LABELS,
    buildRegistrationDmTemplate,
    buildActivationDmTemplate,
    buildRenewalReminderDmTemplate,
} from './mpc'
