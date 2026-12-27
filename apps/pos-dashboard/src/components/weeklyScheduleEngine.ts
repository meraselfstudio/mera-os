import type { Attendance, Crew } from '@mera/supabase'

// ── Shift Definitions (shared across AttendanceBoard & WeeklySchedule) ──
export const STUDIO_SHIFTS = [
  {
    key: 'Weekday Full Time',
    label: 'Weekday Full Time',
    shortLabel: 'Weekday FT',
    hours: '11.30–21.00',
    desc: 'Senin – Kamis · 11.30–21.00',
    rate: 75_000,
    startH: 11,
    startM: 30,
    days: [1, 2, 3, 4] as number[],
  },
  {
    key: 'Weekend Shift 1',
    label: 'Weekend Shift 1',
    shortLabel: 'Shift 1',
    hours: '08.30–15.00',
    desc: "Jum'at – Minggu · 08.30–15.00",
    rate: 35_000,
    startH: 8,
    startM: 30,
    days: [0, 5, 6] as number[],
  },
  {
    key: 'Weekend Shift 2',
    label: 'Weekend Shift 2',
    shortLabel: 'Shift 2',
    hours: '14.30–21.00',
    desc: "Jum'at – Minggu · 14.30–21.00",
    rate: 35_000,
    startH: 14,
    startM: 30,
    days: [0, 5, 6] as number[],
  },
  {
    key: 'Weekend Full Time',
    label: 'Weekend Full Time',
    shortLabel: 'Weekend FT',
    hours: '08.30–21.00',
    desc: "Jum'at – Minggu · 08.30–21.00",
    rate: 100_000,
    startH: 8,
    startM: 30,
    days: [0, 5, 6] as number[],
  },
] as const

export const CAFE_SHIFTS = [
  {
    key: 'Cafe Shift 1',
    label: 'Shift 1 (Méra Hause)',
    shortLabel: 'Shift 1',
    hours: '11.00–20.00',
    desc: 'Shift 1 · 11.00–20.00',
    rate: 50_000,
    startH: 11,
    startM: 0,
    days: [0, 1, 2, 3, 4, 5, 6] as number[],
  },
  {
    key: 'Cafe Shift 2',
    label: 'Shift 2 (Méra Hause)',
    shortLabel: 'Shift 2',
    hours: '15.00–23.00',
    desc: 'Shift 2 · 15.00–23.00',
    rate: 50_000,
    startH: 15,
    startM: 0,
    days: [0, 1, 2, 3, 4, 5, 6] as number[],
  },
  {
    key: 'Méra Hause Full Time',
    label: 'Full Time (Méra Hause)',
    shortLabel: 'Full Time',
    hours: '11.00–23.00',
    desc: 'Full Time · 11.00–23.00',
    rate: 75_000,
    startH: 11,
    startM: 0,
    days: [0, 1, 2, 3, 4, 5, 6] as number[],
  },
] as const

export const ALL_SHIFTS = [...STUDIO_SHIFTS, ...CAFE_SHIFTS]
export type ShiftItem = (typeof ALL_SHIFTS)[number]
export type ShiftKey = ShiftItem['key']

export type ScheduleTeam = 'studio_pro' | 'studio_intern' | 'cafe'

export interface ScheduleEntry {
  crewId: string
  shiftKey: ShiftKey
  team: ScheduleTeam
  /** 0..1 historical confidence */
  confidence: number
  /** Human-readable Indonesian explanation, e.g. "4× di hari Rab" */
  basisText: string
}

export interface DaySchedule {
  dateISO: string // YYYY-MM-DD (WIB)
  dow: number // 0=Sun..6=Sat
  dayName: string
  shortDayName: string
  entries: ScheduleEntry[]
  /** 1 day = 1 PIC piket: Studio (Mon–Fri), Hause (Sat–Sun) */
  piketCrewId: string | null
  piketUnit: 'studio' | 'cafe'
}

export interface WeeklySchedule {
  weekStartISO: string // Monday YYYY-MM-DD (WIB)
  generatedAt: string
  historyDaysUsed: number
  historyRecordsUsed: number
  isEdited: boolean
  days: DaySchedule[]
}

export function isCafeCrewMember(c?: Crew | { role?: string; nama?: string } | null): boolean {
  if (!c) return false
  const r = (c.role || '').toLowerCase()
  const n = (c.nama || '').toLowerCase()
  return (
    r.includes('cafe') ||
    r.includes('hause') ||
    r.includes('barista') ||
    n === 'nona' ||
    n === 'rara' ||
    n === 'izza' ||
    n === 'bhagas'
  )
}

export function getCrewTeam(c: Crew): ScheduleTeam {
  if (isCafeCrewMember(c)) return 'cafe'
  if ((c as any).status_gaji === 'INTERN') return 'studio_intern'
  return 'studio_pro'
}

export function getShiftMeta(shiftKey: string): ShiftItem | undefined {
  return ALL_SHIFTS.find((s) => s.key === shiftKey)
}

export function getAvailableShiftsForCrewDay(c: Crew, dow: number): ShiftItem[] {
  const pool = isCafeCrewMember(c) ? CAFE_SHIFTS : STUDIO_SHIFTS
  return pool.filter((s) => s.days.includes(dow))
}

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const SHORT_DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

export interface DresscodeInfo {
  label: string
  swatch: string
  bordered?: boolean
}

export function getDresscodeForDow(dow: number): DresscodeInfo {
  switch (dow) {
    case 1:
      return { label: 'Maroon', swatch: '#7A232D' }
    case 2:
      return { label: 'Hitam', swatch: '#18181B', bordered: true }
    case 3:
      return { label: 'Putih', swatch: '#FFFFFF', bordered: true }
    case 4:
      return { label: 'Coklat', swatch: '#7C4D2B' }
    case 5:
      return {
        label: 'Batik/Motif',
        swatch: 'conic-gradient(#7A232D 0 90deg, #D49B45 90deg 180deg, #3E2723 180deg 270deg, #E8D5B7 270deg)',
      }
    case 6:
    case 0:
    default:
      return { label: 'Hitam', swatch: '#18181B', bordered: true }
  }
}

// ── WIB Date Helpers ──────────────────────────────────────────
export function getTodayWibISO(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  return wib.toISOString().slice(0, 10)
}

export function parseWibDateISO(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`)
}

export function addDaysISO(dateISO: string, days: number): string {
  const d = parseWibDateISO(dateISO)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Returns Monday YYYY-MM-DD of the week containing `dateISO` (Mon–Sun week). */
export function getMondayOfWeekISO(dateISO: string): string {
  const d = parseWibDateISO(dateISO)
  const dow = d.getUTCDay()
  const offset = dow === 0 ? -6 : 1 - dow
  return addDaysISO(dateISO, offset)
}

export function isoToWibDateAndDow(clockInISO: string): { dateISO: string; dow: number } {
  const ms = new Date(clockInISO).getTime() + 7 * 60 * 60 * 1000
  const d = new Date(ms)
  return {
    dateISO: d.toISOString().slice(0, 10),
    dow: d.getUTCDay(),
  }
}

export function formatShortDateID(dateISO: string): string {
  const d = parseWibDateISO(dateISO)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`
}

export function formatWeekRangeID(weekStartISO: string): string {
  const endISO = addDaysISO(weekStartISO, 6)
  const s = parseWibDateISO(weekStartISO)
  const e = parseWibDateISO(endISO)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  if (s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear()) {
    return `${s.getUTCDate()}–${e.getUTCDate()} ${months[e.getUTCMonth()]} ${e.getUTCFullYear()}`
  }
  return `${s.getUTCDate()} ${months[s.getUTCMonth()]} – ${e.getUTCDate()} ${months[e.getUTCMonth()]} ${e.getUTCFullYear()}`
}

function isFeeRow(shiftType: string | null | undefined): boolean {
  return (shiftType || '').trim().toLowerCase().startsWith('fee ')
}

function normalizeShiftKey(rawShift: string, team: ScheduleTeam, dow: number): ShiftKey | null {
  const exact = ALL_SHIFTS.find((s) => s.key === rawShift)
  if (exact) {
    if (team === 'cafe' && CAFE_SHIFTS.some((cs) => cs.key === exact.key)) return exact.key
    if (team !== 'cafe' && STUDIO_SHIFTS.some((ss) => ss.key === exact.key) && exact.days.includes(dow)) {
      return exact.key
    }
  }
  const lower = (rawShift || '').toLowerCase()
  if (team === 'cafe') {
    if (lower.includes('full')) return 'Méra Hause Full Time'
    if (lower.includes('shift 2') || lower.includes('s2')) return 'Cafe Shift 2'
    if (lower.includes('shift 1') || lower.includes('s1')) return 'Cafe Shift 1'
    return null
  }
  const isWeekend = dow === 0 || dow === 5 || dow === 6
  if (!isWeekend) return 'Weekday Full Time'
  if (lower.includes('full')) return 'Weekend Full Time'
  if (lower.includes('shift 2') || lower.includes('s2')) return 'Weekend Shift 2'
  if (lower.includes('shift 1') || lower.includes('s1')) return 'Weekend Shift 1'
  return null
}

// ── Core Schedule Generator from Historical Attendance ────────
// Business Rules:
// 1. Gabungan crew Studio (PRO + Magang) dan crew Méra Hause.
// 2. Setiap orang mendapat jatah libur 1 hari dalam seminggu (DILARANG weekend Sabtu–Minggu;
//    jatah libur di hari kerja Senin–Kamis / Jumat untuk yang tidak kebagian FT Jumat).
// 3. Weekend Studio (Jumat–Minggu) untuk PRO (Feby & Satria):
//    - 1 hari di Jumat–Minggu ada yang Full Time (dipilih pada Jumat agar Sabtu–Minggu tetap
//      berbagi shift dan tidak ada yang libur di Sabtu–Minggu).
//    - 2 hari lainnya (Sabtu & Minggu) Feby dan Satria berbagi shift (Shift 1 & Shift 2).
// 4. Jadwal Piket: 1 hari 1 PIC — Senin–Jumat oleh crew Studio, Sabtu–Minggu oleh crew Hause.
export function generateWeeklyScheduleFromHistory(params: {
  crews: Crew[]
  history: Attendance[]
  weekStartISO: string
  historyDaysUsed?: number
}): WeeklySchedule {
  const { crews, history, weekStartISO, historyDaysUsed = 56 } = params

  const crewMap = new Map<string, Crew>()
  crews.forEach((c) => crewMap.set(c.id, c))

  const studioPros = crews
    .filter((c) => getCrewTeam(c) === 'studio_pro')
    .sort((a, b) => a.nama.localeCompare(b.nama))
  const studioInterns = crews
    .filter((c) => getCrewTeam(c) === 'studio_intern')
    .sort((a, b) => a.nama.localeCompare(b.nama))
  const cafeCrews = crews
    .filter((c) => getCrewTeam(c) === 'cafe')
    .sort((a, b) => a.nama.localeCompare(b.nama))

  // 1. Clean & deduplicate historical records (1 record per crew per WIB date)
  const refMs = Date.now()
  interface CleanRec {
    crewId: string
    team: ScheduleTeam
    dateISO: string
    dow: number
    shiftKey: ShiftKey
    weight: number
  }
  const dedupMap = new Map<string, CleanRec>()
  for (const row of history) {
    if (!row.clock_in || isFeeRow(row.shift_type)) continue
    const crew = crewMap.get(row.crew_id)
    if (!crew) continue
    const team = getCrewTeam(crew)
    const { dateISO, dow } = isoToWibDateAndDow(row.clock_in)
    const shiftKey = normalizeShiftKey(row.shift_type, team, dow)
    if (!shiftKey) continue
    const rowMs = new Date(row.clock_in).getTime()
    const weeksAgo = Math.max(0, Math.floor((refMs - rowMs) / (7 * 86_400_000)))
    const weight = 1 / (1 + weeksAgo * 0.25)
    const key = `${crew.id}::${dateISO}`
    if (!dedupMap.has(key)) {
      dedupMap.set(key, { crewId: crew.id, team, dateISO, dow, shiftKey, weight })
    }
  }
  const cleanRecords = Array.from(dedupMap.values())

  // 2. Per-team observed dates by DOW
  const observedDatesByTeamDow: Record<ScheduleTeam, Record<number, Map<string, number>>> = {
    studio_pro: { 0: new Map(), 1: new Map(), 2: new Map(), 3: new Map(), 4: new Map(), 5: new Map(), 6: new Map() },
    studio_intern: { 0: new Map(), 1: new Map(), 2: new Map(), 3: new Map(), 4: new Map(), 5: new Map(), 6: new Map() },
    cafe: { 0: new Map(), 1: new Map(), 2: new Map(), 3: new Map(), 4: new Map(), 5: new Map(), 6: new Map() },
  }

  for (const rec of cleanRecords) {
    observedDatesByTeamDow[rec.team][rec.dow].set(rec.dateISO, rec.weight)
  }

  const crewDowWeight = new Map<string, Record<number, number>>()
  const crewDowCount = new Map<string, Record<number, number>>()
  const crewDowShiftWeight = new Map<string, Record<number, Record<string, number>>>()
  const crewDowShiftCount = new Map<string, Record<number, Record<string, number>>>()

  for (const c of crews) {
    crewDowWeight.set(c.id, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 })
    crewDowCount.set(c.id, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 })
    crewDowShiftWeight.set(c.id, { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} })
    crewDowShiftCount.set(c.id, { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} })
  }

  for (const rec of cleanRecords) {
    crewDowWeight.get(rec.crewId)![rec.dow] += rec.weight
    crewDowCount.get(rec.crewId)![rec.dow] += 1
    const sw = crewDowShiftWeight.get(rec.crewId)![rec.dow]
    sw[rec.shiftKey] = (sw[rec.shiftKey] || 0) + rec.weight
    const sc = crewDowShiftCount.get(rec.crewId)![rec.dow]
    sc[rec.shiftKey] = (sc[rec.shiftKey] || 0) + 1
  }

  const getPresenceRate = (crewId: string, team: ScheduleTeam, dow: number): number => {
    const obs = observedDatesByTeamDow[team][dow]
    let totalW = 0
    obs.forEach((w) => {
      totalW += w
    })
    if (totalW === 0) return 0
    return Math.min(1, (crewDowWeight.get(crewId)?.[dow] || 0) / totalW)
  }

  const getShiftAffinity = (crewId: string, team: ScheduleTeam, dow: number, shiftKey: ShiftKey): number => {
    const obs = observedDatesByTeamDow[team][dow]
    let totalW = 0
    obs.forEach((w) => {
      totalW += w
    })
    if (totalW === 0) return 0
    return Math.min(1, (crewDowShiftWeight.get(crewId)?.[dow]?.[shiftKey] || 0) / totalW)
  }

  const getBasisText = (crewId: string, team: ScheduleTeam, dow: number, shiftKey: ShiftKey): string => {
    const obsCount = observedDatesByTeamDow[team][dow].size
    const shiftCnt = crewDowShiftCount.get(crewId)?.[dow]?.[shiftKey] || 0
    const dayCnt = crewDowCount.get(crewId)?.[dow] || 0
    if (obsCount === 0) return 'Rotasi otomatis'
    if (shiftCnt > 0) return `${shiftCnt}× shift ini di ${SHORT_DAY_NAMES[dow]}`
    if (dayCnt > 0) return `${dayCnt}× hadir di ${SHORT_DAY_NAMES[dow]}`
    return 'Rotasi seimbang'
  }

  // Deterministic week index for fair week-to-week rotation on ties
  const weekIndex = Math.floor(parseWibDateISO(weekStartISO).getTime() / (7 * 86_400_000))

  // Helper: pick 1 weekday off (Mon=1..Thu=4) for each crew in a group, minimizing historical presence
  // and avoiding duplicate off days within the same group when possible.
  const pickWeekdayOffs = (group: Crew[], team: ScheduleTeam, allowedDows: number[] = [1, 2, 3, 4]): Map<string, number> => {
    const result = new Map<string, number>()
    const usedDows = new Set<number>()
    // Order group deterministically (rotating slightly each week on ties)
    const ordered = [...group]
    for (const c of ordered) {
      const candidates = allowedDows.map((dow) => ({
        dow,
        rate: getPresenceRate(c.id, team, dow),
        used: usedDows.has(dow) ? 1 : 0,
      }))
      // Prefer unused weekday first, then lowest historical presence rate
      candidates.sort((a, b) => {
        if (a.used !== b.used) return a.used - b.used
        if (Math.abs(a.rate - b.rate) > 0.04) return a.rate - b.rate
        return ((a.dow + weekIndex) % 4) - ((b.dow + weekIndex) % 4)
      })
      const chosenDow = candidates[0].dow
      result.set(c.id, chosenDow)
      usedDows.add(chosenDow)
    }
    return result
  }

  // Build Mon..Sun (7 days)
  const days: DaySchedule[] = Array.from({ length: 7 }, (_, idx) => {
    const dateISO = addDaysISO(weekStartISO, idx)
    const dow = parseWibDateISO(dateISO).getUTCDay()
    return {
      dateISO,
      dow,
      dayName: DAY_NAMES[dow],
      shortDayName: SHORT_DAY_NAMES[dow],
      entries: [],
      piketCrewId: null,
      piketUnit: dow === 0 || dow === 6 ? 'cafe' : 'studio',
    }
  })

  // ── 3A. Schedule Studio PRO (Feby & Satria) ──────────────────
  // Rule:
  // - Weekday (Senin–Kamis): HANYA 1 crew PRO per hari (Feby ATAU Satria, tidak keduanya)
  //   agar total di studio maksimal 3 orang bersama anak magang.
  //   4 hari kerja dibagi adil (2 hari Feby, 2 hari Satria) sesuai pola historis masing-masing.
  // - Weekend (Jumat–Minggu): 1 hari Full Time (Jumat) + 2 hari berbagi shift (Sabtu & Minggu S1/S2).
  // - Tidak ada yang libur di Sabtu–Minggu.
  if (studioPros.length >= 2) {
    // 1) Choose who takes Weekend Full Time on Jumat (dow=5)
    const rankedForFriFT = [...studioPros].sort((a, b) => {
      const scoreA =
        getShiftAffinity(a.id, 'studio_pro', 5, 'Weekend Full Time') * 1.4 +
        getPresenceRate(a.id, 'studio_pro', 5) * 0.5
      const scoreB =
        getShiftAffinity(b.id, 'studio_pro', 5, 'Weekend Full Time') * 1.4 +
        getPresenceRate(b.id, 'studio_pro', 5) * 0.5
      if (Math.abs(scoreB - scoreA) > 0.08) return scoreB - scoreA
      return (weekIndex % 2 === 0 ? 1 : -1) * a.nama.localeCompare(b.nama)
    })
    const friFtCrew = rankedForFriFT[0]
    const extraPros = rankedForFriFT.slice(2)

    // 2) Assign EXACTLY 1 PRO crew per weekday (Mon=1, Tue=2, Wed=3, Thu=4)
    //    Split 4 weekdays evenly: 2 days for studioPros[0], 2 days for studioPros[1]
    //    by maximizing total historical presence affinity across all 6 possible 2-2 splits.
    const [proA, proB] = [studioPros[0], studioPros[1]]
    const weekdays = [1, 2, 3, 4]
    const splits: number[][] = [
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 3],
      [2, 4],
      [3, 4],
    ]
    let bestProADays = new Set<number>([1, 4])
    let bestSplitScore = -999
    for (const aDays of splits) {
      const aSet = new Set(aDays)
      let score = 0
      for (const d of weekdays) {
        score += aSet.has(d)
          ? getPresenceRate(proA.id, 'studio_pro', d)
          : getPresenceRate(proB.id, 'studio_pro', d)
      }
      if (score > bestSplitScore) {
        bestSplitScore = score
        bestProADays = aSet
      }
    }

    // Track Shift 1 count for Sat & Sun alternation
    let lastSatS1CrewId: string | null = null

    for (const day of days) {
      const dow = day.dow
      if (dow >= 1 && dow <= 4) {
        // Weekday (Mon–Thu): ONLY 1 PRO crew per day
        const chosen = bestProADays.has(dow) ? proA : proB
        const shiftKey: ShiftKey = 'Weekday Full Time'
        day.entries.push({
          crewId: chosen.id,
          shiftKey,
          team: 'studio_pro',
          confidence: getPresenceRate(chosen.id, 'studio_pro', dow),
          basisText: getBasisText(chosen.id, 'studio_pro', dow, shiftKey),
        })
      } else if (dow === 5) {
        // Jumat: 1 PRO works Weekend Full Time
        const shiftKey: ShiftKey = 'Weekend Full Time'
        day.entries.push({
          crewId: friFtCrew.id,
          shiftKey,
          team: 'studio_pro',
          confidence: Math.max(
            getShiftAffinity(friFtCrew.id, 'studio_pro', 5, shiftKey),
            getPresenceRate(friFtCrew.id, 'studio_pro', 5)
          ),
          basisText: getBasisText(friFtCrew.id, 'studio_pro', 5, shiftKey),
        })
        for (const ep of extraPros) {
          day.entries.push({
            crewId: ep.id,
            shiftKey: 'Weekend Shift 2',
            team: 'studio_pro',
            confidence: getPresenceRate(ep.id, 'studio_pro', 5),
            basisText: getBasisText(ep.id, 'studio_pro', 5, 'Weekend Shift 2'),
          })
        }
      } else {
        // Sabtu (6) & Minggu (0): Feby & Satria berbagi shift (Shift 1 & Shift 2)
        const [p1, p2] = [studioPros[0], studioPros[1]]
        let s1Crew: Crew
        let s2Crew: Crew
        if (dow === 6) {
          const score12 =
            getShiftAffinity(p1.id, 'studio_pro', 6, 'Weekend Shift 1') +
            getShiftAffinity(p2.id, 'studio_pro', 6, 'Weekend Shift 2')
          const score21 =
            getShiftAffinity(p2.id, 'studio_pro', 6, 'Weekend Shift 1') +
            getShiftAffinity(p1.id, 'studio_pro', 6, 'Weekend Shift 2')
          if (Math.abs(score12 - score21) > 0.05) {
            ;[s1Crew, s2Crew] = score12 >= score21 ? [p1, p2] : [p2, p1]
          } else {
            ;[s1Crew, s2Crew] = weekIndex % 2 === 0 ? [p1, p2] : [p2, p1]
          }
          lastSatS1CrewId = s1Crew.id
        } else {
          ;[s1Crew, s2Crew] = lastSatS1CrewId === p1.id ? [p2, p1] : [p1, p2]
        }

        day.entries.push({
          crewId: s1Crew.id,
          shiftKey: 'Weekend Shift 1',
          team: 'studio_pro',
          confidence: Math.max(
            getShiftAffinity(s1Crew.id, 'studio_pro', dow, 'Weekend Shift 1'),
            getPresenceRate(s1Crew.id, 'studio_pro', dow)
          ),
          basisText: getBasisText(s1Crew.id, 'studio_pro', dow, 'Weekend Shift 1'),
        })
        day.entries.push({
          crewId: s2Crew.id,
          shiftKey: 'Weekend Shift 2',
          team: 'studio_pro',
          confidence: Math.max(
            getShiftAffinity(s2Crew.id, 'studio_pro', dow, 'Weekend Shift 2'),
            getPresenceRate(s2Crew.id, 'studio_pro', dow)
          ),
          basisText: getBasisText(s2Crew.id, 'studio_pro', dow, 'Weekend Shift 2'),
        })
      }
    }
  } else if (studioPros.length === 1) {
    const solo = studioPros[0]
    const offDow = pickWeekdayOffs([solo], 'studio_pro', [1, 2, 3, 4]).get(solo.id)
    for (const day of days) {
      if (day.dow === offDow) continue
      const isWeekend = day.dow === 0 || day.dow === 5 || day.dow === 6
      const shiftKey: ShiftKey = isWeekend ? 'Weekend Full Time' : 'Weekday Full Time'
      day.entries.push({
        crewId: solo.id,
        shiftKey,
        team: 'studio_pro',
        confidence: getPresenceRate(solo.id, 'studio_pro', day.dow),
        basisText: getBasisText(solo.id, 'studio_pro', day.dow, shiftKey),
      })
    }
  }

  // ── 3B. Schedule Studio Interns (Farisa & Naya) ──────────────
  // Each intern gets exactly 1 weekday off (Mon–Thu, never weekend Fri–Sun).
  // Mon–Thu working days: Weekday Full Time.
  // Fri–Sun: both work, splitting Weekend Shift 1 & Weekend Shift 2 by historical preference.
  if (studioInterns.length > 0) {
    const internOffMap = pickWeekdayOffs(studioInterns, 'studio_intern', [1, 2, 3, 4])

    for (const day of days) {
      const dow = day.dow
      const isWeekend = dow === 0 || dow === 5 || dow === 6
      const activeInterns = studioInterns.filter((c) => internOffMap.get(c.id) !== dow)
      if (activeInterns.length === 0) continue

      if (!isWeekend) {
        for (const intern of activeInterns) {
          const shiftKey: ShiftKey = 'Weekday Full Time'
          day.entries.push({
            crewId: intern.id,
            shiftKey,
            team: 'studio_intern',
            confidence: getPresenceRate(intern.id, 'studio_intern', dow),
            basisText: getBasisText(intern.id, 'studio_intern', dow, shiftKey),
          })
        }
      } else if (activeInterns.length === 2) {
        const [a, b] = activeInterns
        const scoreAB =
          getShiftAffinity(a.id, 'studio_intern', dow, 'Weekend Shift 1') +
          getShiftAffinity(b.id, 'studio_intern', dow, 'Weekend Shift 2')
        const scoreBA =
          getShiftAffinity(b.id, 'studio_intern', dow, 'Weekend Shift 1') +
          getShiftAffinity(a.id, 'studio_intern', dow, 'Weekend Shift 2')
        const [s1Crew, s2Crew] = scoreAB >= scoreBA ? [a, b] : [b, a]
        day.entries.push({
          crewId: s1Crew.id,
          shiftKey: 'Weekend Shift 1',
          team: 'studio_intern',
          confidence: Math.max(
            getShiftAffinity(s1Crew.id, 'studio_intern', dow, 'Weekend Shift 1'),
            getPresenceRate(s1Crew.id, 'studio_intern', dow)
          ),
          basisText: getBasisText(s1Crew.id, 'studio_intern', dow, 'Weekend Shift 1'),
        })
        day.entries.push({
          crewId: s2Crew.id,
          shiftKey: 'Weekend Shift 2',
          team: 'studio_intern',
          confidence: Math.max(
            getShiftAffinity(s2Crew.id, 'studio_intern', dow, 'Weekend Shift 2'),
            getPresenceRate(s2Crew.id, 'studio_intern', dow)
          ),
          basisText: getBasisText(s2Crew.id, 'studio_intern', dow, 'Weekend Shift 2'),
        })
      } else {
        for (const intern of activeInterns) {
          const s1 = getShiftAffinity(intern.id, 'studio_intern', dow, 'Weekend Shift 1')
          const s2 = getShiftAffinity(intern.id, 'studio_intern', dow, 'Weekend Shift 2')
          const shiftKey: ShiftKey = s1 >= s2 ? 'Weekend Shift 1' : 'Weekend Shift 2'
          day.entries.push({
            crewId: intern.id,
            shiftKey,
            team: 'studio_intern',
            confidence: Math.max(s1, s2, getPresenceRate(intern.id, 'studio_intern', dow)),
            basisText: getBasisText(intern.id, 'studio_intern', dow, shiftKey),
          })
        }
      }
    }
  }

  // ── 3C. Schedule Méra Hause / Cafe (Izza & Nona) ─────────────
  // Each barista gets exactly 1 weekday off (Mon–Thu, never weekend Fri–Sun), staggered.
  // Solo day (when the other is off): Méra Hause Full Time (11.00–23.00).
  // 2-barista days (all other 5 days including Fri–Sun): Cafe Shift 1 & Cafe Shift 2 balanced.
  if (cafeCrews.length > 0) {
    const cafeOffMap = pickWeekdayOffs(cafeCrews, 'cafe', [1, 2, 3, 4])
    const cafeS1Count = new Map<string, number>()
    cafeCrews.forEach((c) => cafeS1Count.set(c.id, 0))

    for (const day of days) {
      const dow = day.dow
      const activeBaristas = cafeCrews.filter((c) => cafeOffMap.get(c.id) !== dow)
      if (activeBaristas.length === 0) continue

      if (activeBaristas.length === 1) {
        const solo = activeBaristas[0]
        const shiftKey: ShiftKey = 'Méra Hause Full Time'
        day.entries.push({
          crewId: solo.id,
          shiftKey,
          team: 'cafe',
          confidence: Math.max(
            getShiftAffinity(solo.id, 'cafe', dow, shiftKey),
            getPresenceRate(solo.id, 'cafe', dow)
          ),
          basisText: getBasisText(solo.id, 'cafe', dow, shiftKey),
        })
      } else {
        let bestPair: [Crew, Crew] = [activeBaristas[0], activeBaristas[1]]
        let bestScore = -999
        for (const c1 of activeBaristas) {
          for (const c2 of activeBaristas) {
            if (c1.id === c2.id) continue
            const s1Aff = getShiftAffinity(c1.id, 'cafe', dow, 'Cafe Shift 1')
            const s2Aff = getShiftAffinity(c2.id, 'cafe', dow, 'Cafe Shift 2')
            const balance = -((cafeS1Count.get(c1.id) || 0) * 0.18)
            const score = s1Aff * 1.2 + s2Aff * 1.2 + balance
            if (score > bestScore) {
              bestScore = score
              bestPair = [c1, c2]
            }
          }
        }
        const [s1Crew, s2Crew] = bestPair
        day.entries.push({
          crewId: s1Crew.id,
          shiftKey: 'Cafe Shift 1',
          team: 'cafe',
          confidence: Math.max(
            getShiftAffinity(s1Crew.id, 'cafe', dow, 'Cafe Shift 1'),
            getPresenceRate(s1Crew.id, 'cafe', dow)
          ),
          basisText: getBasisText(s1Crew.id, 'cafe', dow, 'Cafe Shift 1'),
        })
        day.entries.push({
          crewId: s2Crew.id,
          shiftKey: 'Cafe Shift 2',
          team: 'cafe',
          confidence: Math.max(
            getShiftAffinity(s2Crew.id, 'cafe', dow, 'Cafe Shift 2'),
            getPresenceRate(s2Crew.id, 'cafe', dow)
          ),
          basisText: getBasisText(s2Crew.id, 'cafe', dow, 'Cafe Shift 2'),
        })
        cafeS1Count.set(s1Crew.id, (cafeS1Count.get(s1Crew.id) || 0) + 1)

        // Any extra baristas beyond 2
        for (const extra of activeBaristas) {
          if (extra.id === s1Crew.id || extra.id === s2Crew.id) continue
          day.entries.push({
            crewId: extra.id,
            shiftKey: 'Cafe Shift 2',
            team: 'cafe',
            confidence: getPresenceRate(extra.id, 'cafe', dow),
            basisText: getBasisText(extra.id, 'cafe', dow, 'Cafe Shift 2'),
          })
        }
      }
    }
  }

  // ── 4. Jadwal Piket (1 Hari = 1 PIC, WAJIB Shift 1 / Opening) ─
  // Senin–Kamis (dow 1..4): crew Studio yang masuk Weekday Full Time (opening 11.30).
  // Jumat (dow 5): crew Studio yang masuk Weekend Shift 1 (atau Weekend Full Time 08.30; DILARANG Shift 2).
  // Sabtu–Minggu (dow 6, 0): WAJIB crew Méra Hause yang masuk Cafe Shift 1 (fallback Full Time; DILARANG Shift 2).
  const piketCount = new Map<string, number>()
  crews.forEach((c) => piketCount.set(c.id, 0))
  let prevPiketId: string | null = null

  const allStudioCrews = [...studioPros, ...studioInterns]

  for (let i = 0; i < days.length; i++) {
    const day = days[i]
    const isSatSun = day.dow === 0 || day.dow === 6
    const unitPool = isSatSun ? cafeCrews : allStudioCrews

    const shiftByCrew = new Map<string, ShiftKey>()
    day.entries.forEach((e) => shiftByCrew.set(e.crewId, e.shiftKey))

    // Strict Shift 1 / opening filter (never Shift 2)
    let eligible: Crew[] = []
    if (isSatSun) {
      // Sabtu–Minggu: WAJIB Cafe Shift 1 (fallback Méra Hause Full Time jika solo)
      eligible = unitPool.filter((c) => shiftByCrew.get(c.id) === 'Cafe Shift 1')
      if (eligible.length === 0) {
        eligible = unitPool.filter((c) => shiftByCrew.get(c.id) === 'Méra Hause Full Time')
      }
    } else if (day.dow === 5) {
      // Jumat: Studio Shift 1 (prioritas) atau Weekend Full Time (buka 08.30), dilarang Shift 2
      eligible = unitPool.filter((c) => shiftByCrew.get(c.id) === 'Weekend Shift 1')
      if (eligible.length === 0) {
        eligible = unitPool.filter((c) => shiftByCrew.get(c.id) === 'Weekend Full Time')
      }
    } else {
      // Senin–Kamis: Studio Weekday Full Time (opening)
      eligible = unitPool.filter((c) => shiftByCrew.get(c.id) === 'Weekday Full Time')
    }

    const candidates = eligible.length > 0 ? eligible : unitPool

    if (candidates.length > 0) {
      const sorted = [...candidates].sort((a, b) => {
        const cntDiff = (piketCount.get(a.id) || 0) - (piketCount.get(b.id) || 0)
        if (cntDiff !== 0) return cntDiff
        const aPrev = a.id === prevPiketId ? 1 : 0
        const bPrev = b.id === prevPiketId ? 1 : 0
        if (aPrev !== bPrev) return aPrev - bPrev
        const idxA = (unitPool.findIndex((x) => x.id === a.id) + weekIndex + i) % Math.max(1, unitPool.length)
        const idxB = (unitPool.findIndex((x) => x.id === b.id) + weekIndex + i) % Math.max(1, unitPool.length)
        return idxA - idxB
      })
      const chosen = sorted[0]
      day.piketCrewId = chosen.id
      day.piketUnit = isSatSun ? 'cafe' : 'studio'
      piketCount.set(chosen.id, (piketCount.get(chosen.id) || 0) + 1)
      prevPiketId = chosen.id
    }
  }

  return {
    weekStartISO,
    generatedAt: new Date().toISOString(),
    historyDaysUsed,
    historyRecordsUsed: cleanRecords.length,
    isEdited: false,
    days,
  }
}

// ── Local Persistence (unified across Studio & Hause per week) ──
const STORAGE_PREFIX = 'mera_weekly_schedule_v4'

export function loadSavedSchedule(weekStartISO: string): WeeklySchedule | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${weekStartISO}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WeeklySchedule
    if (!parsed || !Array.isArray(parsed.days) || parsed.days.length !== 7) return null
    return parsed
  } catch {
    return null
  }
}

export function saveWeeklySchedule(schedule: WeeklySchedule): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}:${schedule.weekStartISO}`, JSON.stringify(schedule))
  } catch {
    // ignore storage quota errors
  }
}

export function clearSavedSchedule(weekStartISO: string): void {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}:${weekStartISO}`)
  } catch {
    // ignore
  }
}

// ── WhatsApp Share Formatter ──────────────────────────────────
export function formatScheduleForWhatsApp(schedule: WeeklySchedule, crews: Crew[]): string {
  const crewMap = new Map(crews.map((c) => [c.id, c]))
  const lines: string[] = [
    '*JADWAL SHIFT & PIKET MÉRA SELFSTUDIO + MÉRA HAUSE*',
    `Periode: ${formatWeekRangeID(schedule.weekStartISO)}`,
    '',
  ]

  for (const day of schedule.days) {
    const piketCrew = day.piketCrewId ? crewMap.get(day.piketCrewId) : null
    const dc = getDresscodeForDow(day.dow)
    const piketTag = piketCrew
      ? ` · Piket: ${piketCrew.nama}`
      : ''
    lines.push(`*${day.dayName}, ${formatShortDateID(day.dateISO)}* · Dresscode: ${dc.label}${piketTag}`)

    if (day.entries.length === 0) {
      lines.push('  • Belum ada jadwal')
    } else {
      const sorted = [...day.entries].sort((a, b) => {
        const order = { studio_pro: 0, studio_intern: 1, cafe: 2 }
        if (order[a.team] !== order[b.team]) return order[a.team] - order[b.team]
        return a.shiftKey.localeCompare(b.shiftKey)
      })
      for (const e of sorted) {
        const c = crewMap.get(e.crewId)
        if (!c) continue
        const meta = getShiftMeta(e.shiftKey)
        const tag = e.team === 'studio_intern' ? ' (Magang)' : e.team === 'cafe' ? ' (Hause)' : ''
        const hrs = meta ? ` (${meta.hours})` : ''
        lines.push(`  • ${c.nama}${tag} — ${meta?.shortLabel ?? e.shiftKey}${hrs}`)
      }
    }

    // List who is off today
    const workingIds = new Set(day.entries.map((e) => e.crewId))
    const offNames = crews.filter((c) => !workingIds.has(c.id)).map((c) => c.nama)
    if (offNames.length > 0) {
      lines.push(`  _Libur: ${offNames.join(', ')}_`)
    }
    lines.push('')
  }

  lines.push('_Disusun otomatis dari pola absensi sebelumnya · Méra OS_')
  return lines.join('\n')
}
