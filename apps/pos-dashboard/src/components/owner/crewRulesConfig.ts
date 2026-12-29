import { createPOSClient } from '@mera/supabase'

const supabase = createPOSClient()

export interface CrewSalaryRules {
  // Studio Base Rates (IDR)
  studioWeekdayFull: number
  studioWeekendShift1: number
  studioWeekendShift2: number
  studioWeekendFull: number
  // Méra Hause Base Rates (IDR — mulai Des 2026: 60rb / 100rb FT)
  hauseShift1: number
  hauseShift2: number
  hauseFullTime: number
  // Late & Penalty Rules
  graceMinutes: number
  penaltyPer10Min: number
  // Daily Omset Bonus Formula (Studio PRO)
  bonusTargetOmset: number
  bonusBaseAmount: number
  bonusStepOmset: number
  bonusStepAmount: number
  // Daily Omset Bonus (Méra Hause PRO — Flat, tidak berlaku kelipatan)
  hauseBonusWeekdayTarget: number
  hauseBonusWeekendTarget: number
  hauseBonusFlatAmount: number
  // GPS Attendance Geofence (Radius in meters, default 1000m = 1km)
  gpsEnabled: boolean
  gpsLatitude: number | null
  gpsLongitude: number | null
  gpsMaxRadiusMeters: number
  gpsLocationName: string
}

export const DEFAULT_CREW_RULES: CrewSalaryRules = {
  studioWeekdayFull: 75_000,
  studioWeekendShift1: 35_000,
  studioWeekendShift2: 35_000,
  studioWeekendFull: 100_000,
  hauseShift1: 60_000,
  hauseShift2: 60_000,
  hauseFullTime: 100_000,
  graceMinutes: 10,
  penaltyPer10Min: 5_000,
  bonusTargetOmset: 1_000_000,
  bonusBaseAmount: 20_000,
  bonusStepOmset: 50_000,
  bonusStepAmount: 5_000,
  hauseBonusWeekdayTarget: 1_000_000,
  hauseBonusWeekendTarget: 2_000_000,
  hauseBonusFlatAmount: 50_000,
  gpsEnabled: true,
  gpsLatitude: null,
  gpsLongitude: null,
  gpsMaxRadiusMeters: 1_000,
  gpsLocationName: 'Méra SelfStudio & Méra Hause',
}

const STORAGE_KEY = 'mera_crew_rules_v1'
const DB_SETTING_KEY = 'crew_salary_rules'

function normalizeRules(raw?: Partial<CrewSalaryRules> | null): CrewSalaryRules {
  const parsed = raw || {}
  return {
    studioWeekdayFull: toNonNeg(parsed.studioWeekdayFull, DEFAULT_CREW_RULES.studioWeekdayFull),
    studioWeekendShift1: toNonNeg(parsed.studioWeekendShift1, DEFAULT_CREW_RULES.studioWeekendShift1),
    studioWeekendShift2: toNonNeg(parsed.studioWeekendShift2, DEFAULT_CREW_RULES.studioWeekendShift2),
    studioWeekendFull: toNonNeg(parsed.studioWeekendFull, DEFAULT_CREW_RULES.studioWeekendFull),
    hauseShift1: toNonNeg(parsed.hauseShift1, DEFAULT_CREW_RULES.hauseShift1),
    hauseShift2: toNonNeg(parsed.hauseShift2, DEFAULT_CREW_RULES.hauseShift2),
    hauseFullTime: toNonNeg(parsed.hauseFullTime, DEFAULT_CREW_RULES.hauseFullTime),
    graceMinutes: toNonNeg(parsed.graceMinutes, DEFAULT_CREW_RULES.graceMinutes),
    penaltyPer10Min: toNonNeg(parsed.penaltyPer10Min, DEFAULT_CREW_RULES.penaltyPer10Min),
    bonusTargetOmset: toNonNeg(parsed.bonusTargetOmset, DEFAULT_CREW_RULES.bonusTargetOmset),
    bonusBaseAmount: toNonNeg(parsed.bonusBaseAmount, DEFAULT_CREW_RULES.bonusBaseAmount),
    bonusStepOmset: Math.max(1_000, toNonNeg(parsed.bonusStepOmset, DEFAULT_CREW_RULES.bonusStepOmset)),
    bonusStepAmount: toNonNeg(parsed.bonusStepAmount, DEFAULT_CREW_RULES.bonusStepAmount),
    hauseBonusWeekdayTarget: toNonNeg(
      parsed.hauseBonusWeekdayTarget,
      DEFAULT_CREW_RULES.hauseBonusWeekdayTarget
    ),
    hauseBonusWeekendTarget: toNonNeg(
      parsed.hauseBonusWeekendTarget,
      DEFAULT_CREW_RULES.hauseBonusWeekendTarget
    ),
    hauseBonusFlatAmount: toNonNeg(
      parsed.hauseBonusFlatAmount,
      DEFAULT_CREW_RULES.hauseBonusFlatAmount
    ),
    gpsEnabled: typeof parsed.gpsEnabled === 'boolean' ? parsed.gpsEnabled : DEFAULT_CREW_RULES.gpsEnabled,
    gpsLatitude: toCoord(parsed.gpsLatitude, -90, 90),
    gpsLongitude: toCoord(parsed.gpsLongitude, -180, 180),
    gpsMaxRadiusMeters: Math.max(50, toNonNeg(parsed.gpsMaxRadiusMeters, DEFAULT_CREW_RULES.gpsMaxRadiusMeters)),
    gpsLocationName:
      typeof parsed.gpsLocationName === 'string' && parsed.gpsLocationName.trim()
        ? parsed.gpsLocationName.trim()
        : DEFAULT_CREW_RULES.gpsLocationName,
  }
}

export function loadCrewRules(): CrewSalaryRules {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_CREW_RULES }
    return normalizeRules(JSON.parse(raw) as Partial<CrewSalaryRules>)
  } catch {
    return { ...DEFAULT_CREW_RULES }
  }
}

export function saveCrewRulesLocal(rules: CrewSalaryRules): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules))
  } catch {
    // ignore storage errors
  }
}

/**
 * Fetches the authoritative crew salary rules from Supabase `app_settings`
 * and updates the local cache so Clock-In / Clock-Out across all devices stay in sync.
 */
export async function fetchCrewRulesFromDb(): Promise<CrewSalaryRules> {
  try {
    const { data, error } = await (supabase.from('app_settings') as any)
      .select('value')
      .eq('key', DB_SETTING_KEY)
      .maybeSingle()
    if (!error && data?.value) {
      const normalized = normalizeRules(data.value as Partial<CrewSalaryRules>)
      saveCrewRulesLocal(normalized)
      return normalized
    }
  } catch (err) {
    console.warn('[CrewRules] Failed to fetch from Supabase, using local cache:', err)
  }
  return loadCrewRules()
}

/**
 * Saves crew salary rules to Supabase `app_settings` AND updates local cache.
 */
export async function saveCrewRulesToDb(rules: CrewSalaryRules): Promise<{ ok: boolean; error?: string }> {
  const normalized = normalizeRules(rules)
  saveCrewRulesLocal(normalized)
  try {
    const { error } = await (supabase.from('app_settings') as any).upsert(
      {
        key: DB_SETTING_KEY,
        value: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Gagal sinkron ke Supabase' }
  }
}

export async function resetCrewRulesInDb(): Promise<{ rules: CrewSalaryRules; ok: boolean; error?: string }> {
  const def = { ...DEFAULT_CREW_RULES }
  const res = await saveCrewRulesToDb(def)
  return { rules: def, ...res }
}

export function getShiftBaseRate(shiftKey: string, rules: CrewSalaryRules = loadCrewRules()): number {
  switch (shiftKey) {
    case 'Weekday Full Time':
      return rules.studioWeekdayFull
    case 'Weekend Shift 1':
      return rules.studioWeekendShift1
    case 'Weekend Shift 2':
      return rules.studioWeekendShift2
    case 'Weekend Full Time':
      return rules.studioWeekendFull
    case 'Cafe Shift 1':
      return rules.hauseShift1
    case 'Cafe Shift 2':
      return rules.hauseShift2
    case 'Méra Hause Full Time':
      return rules.hauseFullTime
    default:
      return 0
  }
}

export function calcHauseFlatBonus(
  omset: number,
  wibDateStr: string,
  rules: CrewSalaryRules = loadCrewRules()
): number {
  const dow = new Date(`${wibDateStr}T12:00:00Z`).getUTCDay()
  const isWeekend = dow === 0 || dow === 6
  const target = isWeekend ? rules.hauseBonusWeekendTarget : rules.hauseBonusWeekdayTarget
  // Flat bonus — tidak berlaku kelipatan
  return omset >= target ? rules.hauseBonusFlatAmount : 0
}

function toNonNeg(val: unknown, fallback: number): number {
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback
}

function toCoord(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  if (!Number.isFinite(n) || n < min || n > max) return null
  return Math.round(n * 1_000_000) / 1_000_000
}

/** Haversine distance in meters between two WGS84 coordinates */
export function calcDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

export function formatDistanceLabel(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(2).replace('.', ',')} km`
}
