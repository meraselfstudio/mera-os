import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPOSClient } from '@mera/supabase'
import type { Attendance, Crew } from '@mera/supabase'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  addDaysISO,
  clearSavedSchedule,
  formatScheduleForWhatsApp,
  formatShortDateID,
  formatWeekRangeID,
  generateWeeklyScheduleFromHistory,
  getAvailableShiftsForCrewDay,
  getCrewTeam,
  getDresscodeForDow,
  getMondayOfWeekISO,
  getShiftMeta,
  getTodayWibISO,
  isCafeCrewMember,
  isoToWibDateAndDow,
  loadSavedSchedule,
  saveWeeklySchedule,
  type DaySchedule,
  type ScheduleEntry,
  type ShiftKey,
  type WeeklySchedule,
} from './weeklyScheduleEngine'
import PiketChecklistModal, { getPiketProgress } from './PiketChecklistModal'

const supabase = createPOSClient()
const HISTORY_LOOKBACK_DAYS = 56

interface WeeklySchedulePanelProps {
  crews: Crew[]
  externalHistory?: Attendance[]
  onScheduleReady?: (todayScheduleByCrew: Map<string, ScheduleEntry>) => void
}

function getCleanShiftLabel(shiftKey: string): string {
  const k = shiftKey.toLowerCase()
  if (k.includes('full time')) return 'Full Time'
  if (k.includes('shift 1')) return 'Shift 1'
  if (k.includes('shift 2')) return 'Shift 2'
  return shiftKey
}

function getCompactHours(shiftKey: string): string {
  const m = getShiftMeta(shiftKey)
  if (!m) return ''
  return m.hours.replace(':00', '').replace(/\.00/g, '')
}

export default function WeeklySchedulePanel({
  crews,
  externalHistory,
  onScheduleReady,
}: WeeklySchedulePanelProps) {
  const todayISO = useMemo(() => getTodayWibISO(), [])
  const currentWeekMonday = useMemo(() => getMondayOfWeekISO(todayISO), [todayISO])
  const nextWeekMonday = useMemo(() => addDaysISO(currentWeekMonday, 7), [currentWeekMonday])

  const [weekStartISO, setWeekStartISO] = useState<string>(currentWeekMonday)
  const [focusCrewId, setFocusCrewId] = useState<string>('all')
  const [history, setHistory] = useState<Attendance[]>(externalHistory ?? [])
  const [loadingHistory, setLoadingHistory] = useState<boolean>(!externalHistory)
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null)
  const [copied, setCopied] = useState(false)

  const [editingCell, setEditingCell] = useState<{
    crew: Crew
    day: DaySchedule
    currentEntry: ScheduleEntry | null
  } | null>(null)
  const [editingPiketDay, setEditingPiketDay] = useState<DaySchedule | null>(null)
  const [checklistVersion, setChecklistVersion] = useState(0)

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    const sinceDate = addDaysISO(todayISO, -HISTORY_LOOKBACK_DAYS)
    const isoStart = `${sinceDate}T00:00:00+07:00`
    const { data, error } = await (supabase.from('attendance') as any)
      .select('id,crew_id,clock_in,clock_out,shift_type,status')
      .gte('clock_in', isoStart)
      .order('clock_in', { ascending: false })
      .limit(1000)

    if (!error && Array.isArray(data)) {
      setHistory(data as Attendance[])
    } else if (error) {
      console.error('[WeeklySchedule] Gagal memuat riwayat absensi:', error)
    }
    setLoadingHistory(false)
  }, [todayISO])

  useEffect(() => {
    if (externalHistory) {
      setHistory(externalHistory)
      setLoadingHistory(false)
      return
    }
    void loadHistory()
  }, [externalHistory, loadHistory])

  const allOrderedCrews = useMemo(() => {
    const order = { studio_pro: 0, studio_intern: 1, cafe: 2 }
    return [...crews].sort((a, b) => {
      const diff = order[getCrewTeam(a)] - order[getCrewTeam(b)]
      return diff !== 0 ? diff : a.nama.localeCompare(b.nama)
    })
  }, [crews])

  const studioCrews = useMemo(
    () => allOrderedCrews.filter((c) => !isCafeCrewMember(c)),
    [allOrderedCrews]
  )
  const hauseCrews = useMemo(
    () => allOrderedCrews.filter((c) => isCafeCrewMember(c)),
    [allOrderedCrews]
  )
  const crewMap = useMemo(() => new Map(allOrderedCrews.map((c) => [c.id, c])), [allOrderedCrews])

  useEffect(() => {
    if (loadingHistory || allOrderedCrews.length === 0) return
    const saved = loadSavedSchedule(weekStartISO)
    if (saved) {
      setSchedule(saved)
      return
    }
    const generated = generateWeeklyScheduleFromHistory({
      crews: allOrderedCrews,
      history,
      weekStartISO,
      historyDaysUsed: HISTORY_LOOKBACK_DAYS,
    })
    setSchedule(generated)
  }, [loadingHistory, allOrderedCrews, history, weekStartISO])

  useEffect(() => {
    if (!onScheduleReady || !schedule || weekStartISO !== currentWeekMonday) return
    const todayDay = schedule.days.find((d) => d.dateISO === todayISO)
    const map = new Map<string, ScheduleEntry>()
    todayDay?.entries.forEach((e) => map.set(e.crewId, e))
    onScheduleReady(map)
  }, [onScheduleReady, schedule, weekStartISO, currentWeekMonday, todayISO])

  const actualByCrewDate = useMemo(() => {
    const map = new Map<string, { status: string; shift_type: string }>()
    const weekEndISO = addDaysISO(weekStartISO, 6)
    for (const a of history) {
      if (!a.clock_in || (a.shift_type || '').trim().toLowerCase().startsWith('fee ')) continue
      const { dateISO } = isoToWibDateAndDow(a.clock_in)
      if (dateISO >= weekStartISO && dateISO <= weekEndISO) {
        map.set(`${a.crew_id}::${dateISO}`, { status: a.status, shift_type: a.shift_type })
      }
    }
    return map
  }, [history, weekStartISO])

  const handleRegenerate = () => {
    clearSavedSchedule(weekStartISO)
    const fresh = generateWeeklyScheduleFromHistory({
      crews: allOrderedCrews,
      history,
      weekStartISO,
      historyDaysUsed: HISTORY_LOOKBACK_DAYS,
    })
    setSchedule(fresh)
  }

  const handleUpdateCell = (crew: Crew, dateISO: string, newShiftKey: ShiftKey | null) => {
    if (!schedule) return
    const nextDays = schedule.days.map((d) => {
      if (d.dateISO !== dateISO) return d
      const filtered = d.entries.filter((e) => e.crewId !== crew.id)
      const nextEntries = !newShiftKey
        ? filtered
        : [
            ...filtered,
            {
              crewId: crew.id,
              shiftKey: newShiftKey,
              team: getCrewTeam(crew),
              confidence: 1,
              basisText: 'Diatur manual',
            } as ScheduleEntry,
          ]

      const isHauseDay = d.dow === 0 || d.dow === 6
      const isEligiblePicEntry = (e: ScheduleEntry) => {
        if (isHauseDay) return e.team === 'cafe' && (e.shiftKey === 'Cafe Shift 1' || e.shiftKey === 'Méra Hause Full Time')
        if (d.dow === 5) return e.team !== 'cafe' && (e.shiftKey === 'Weekend Shift 1' || e.shiftKey === 'Weekend Full Time')
        return e.team !== 'cafe' && e.shiftKey === 'Weekday Full Time'
      }
      const currentPicStillValid = nextEntries.some((e) => e.crewId === d.piketCrewId && isEligiblePicEntry(e))
      let nextPiketCrewId = d.piketCrewId
      if (!currentPicStillValid) {
        const replacement = nextEntries.find(isEligiblePicEntry)
        if (replacement) nextPiketCrewId = replacement.crewId
      }

      return { ...d, entries: nextEntries, piketCrewId: nextPiketCrewId }
    })
    const updated: WeeklySchedule = {
      ...schedule,
      isEdited: true,
      days: nextDays,
    }
    setSchedule(updated)
    saveWeeklySchedule(updated)
    setEditingCell(null)
  }

  const handleUpdatePiket = (dateISO: string, crewId: string | null) => {
    if (!schedule) return
    const nextDays = schedule.days.map((d) =>
      d.dateISO === dateISO ? { ...d, piketCrewId: crewId } : d
    )
    const updated: WeeklySchedule = {
      ...schedule,
      isEdited: true,
      days: nextDays,
    }
    setSchedule(updated)
    saveWeeklySchedule(updated)
    setEditingPiketDay((prev) => (prev && prev.dateISO === dateISO ? { ...prev, piketCrewId: crewId } : prev))
  }

  const handleCopyWA = async () => {
    if (!schedule) return
    const text = formatScheduleForWhatsApp(schedule, allOrderedCrews)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Salin jadwal untuk WhatsApp:', text)
    }
  }

  if (loadingHistory || !schedule) {
    return (
      <div
        style={{
          padding: 32,
          textAlign: 'center',
          color: 'var(--mera-text-tertiary)',
          fontSize: 13,
        }}
      >
        Memuat jadwal…
      </div>
    )
  }

  const focusDay = schedule.days.find((d) => d.dateISO === todayISO) ?? schedule.days[0]
  const focusPic = focusDay.piketCrewId ? crewMap.get(focusDay.piketCrewId) : null
  void checklistVersion
  const focusProg = getPiketProgress(focusDay.dateISO)
  const isFilteringPerson = focusCrewId !== 'all'

  const renderDesktopRow = (crew: Crew) => {
    const isIntern = (crew as any).status_gaji === 'INTERN'
    const isFocused = focusCrewId === crew.id
    const isDimmed = isFilteringPerson && !isFocused

    return (
      <tr
        key={crew.id}
        style={{
          borderBottom: '1px solid var(--mera-border)',
          opacity: isDimmed ? 0.28 : 1,
          background: isFocused ? 'var(--mera-surface-raised)' : 'transparent',
          transition: 'opacity 0.16s ease, background 0.16s ease',
        }}
      >
        {/* Clean Name Cell */}
        <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: 13.5,
                fontWeight: isFocused ? 800 : 600,
                color: 'var(--mera-text-primary)',
                whiteSpace: 'nowrap',
              }}
            >
              {crew.nama}
            </span>
            {isIntern && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 500,
                  color: 'var(--mera-text-tertiary)',
                }}
              >
                Magang
              </span>
            )}
          </div>
        </td>

        {/* 7 Monochrome Day Cells */}
        {schedule.days.map((day) => {
          const entry = day.entries.find((e) => e.crewId === crew.id) ?? null
          const actual = actualByCrewDate.get(`${crew.id}::${day.dateISO}`) ?? null
          const isToday = day.dateISO === todayISO

          return (
            <td
              key={day.dateISO}
              style={{
                padding: 0,
                borderLeft: '1px solid var(--mera-border)',
                background: isToday ? 'rgba(122, 35, 45, 0.035)' : 'transparent',
                verticalAlign: 'middle',
              }}
            >
              <button
                type="button"
                className="mera-sched-cell"
                onClick={() => setEditingCell({ crew, day, currentEntry: entry })}
                style={{
                  width: '100%',
                  minHeight: 54,
                  padding: '8px 4px',
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                }}
              >
                {entry ? (
                  <>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--mera-text-primary)',
                        letterSpacing: '-0.01em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {getCleanShiftLabel(entry.shiftKey)}
                      {actual && (
                        <span
                          title={actual.status === 'ACTIVE' ? 'Sedang bertugas' : 'Sudah hadir'}
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: '50%',
                            background: 'var(--mera-success)',
                          }}
                        />
                      )}
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 400,
                        color: 'var(--mera-text-tertiary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {getCompactHours(entry.shiftKey)}
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize: 13, color: 'var(--mera-text-tertiary)', opacity: 0.45 }}>
                    —
                  </span>
                )}
              </button>
            </td>
          )
        })}
      </tr>
    )
  }

  const isFocusPiketDone = focusProg.done === focusProg.total && focusProg.total > 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
      {/* ── Highlighted Piket Hari Ini (Di Atas Section Jadwal Mingguan) ── */}
      <button
        type="button"
        onClick={() => setEditingPiketDay(focusDay)}
        style={{
          width: '100%',
          textAlign: 'left',
          padding: '13px 16px',
          borderRadius: 14,
          cursor: 'pointer',
          background: isFocusPiketDone
            ? 'rgba(16, 185, 129, 0.08)'
            : 'var(--mera-accent-light)',
          border: isFocusPiketDone
            ? '1px solid rgba(16, 185, 129, 0.36)'
            : '1px solid rgba(122, 35, 45, 0.34)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: isFocusPiketDone ? 'rgba(16, 185, 129, 0.16)' : 'var(--mera-accent)',
              color: isFocusPiketDone ? '#10B981' : '#FFF',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <ClipboardCheck size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: isFocusPiketDone ? '#10B981' : 'var(--mera-accent-bright)',
              }}
            >
              Piket {focusDay.dateISO === todayISO ? 'Hari Ini' : focusDay.dayName} · {formatShortDateID(focusDay.dateISO)}
            </div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: 'var(--mera-text-primary)',
                marginTop: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>{focusPic ? focusPic.nama : '—'}</span>
              <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--mera-text-secondary)' }}>
                · {focusProg.done}/{focusProg.total} checklist
              </span>
            </div>
          </div>
        </div>

        <span
          style={{
            padding: '7px 12px',
            borderRadius: 9,
            fontSize: 12,
            fontWeight: 700,
            background: isFocusPiketDone ? '#10B981' : 'var(--mera-accent)',
            color: '#FFF',
            whiteSpace: 'nowrap',
          }}
        >
          {isFocusPiketDone ? '✓ Selesai' : 'Checklist & Foto →'}
        </span>
      </button>

      {/* ── Section Jadwal Mingguan (Notion / Apple Monochrome) ── */}
      <div
        style={{
          background: 'var(--mera-surface)',
          border: '1px solid var(--mera-border)',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
      {/* ── Top Bar: Clean Notion/Apple Header ──────────────── */}
      <div
        style={{
          padding: '14px 16px',
          borderBottom: '1px solid var(--mera-border)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        {/* Left: Week Title + Range */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3
            style={{
              margin: 0,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: 'var(--mera-text-primary)',
            }}
          >
            Jadwal Mingguan
          </h3>
          <span style={{ fontSize: 12.5, color: 'var(--mera-text-tertiary)', fontWeight: 500 }}>
            {formatWeekRangeID(weekStartISO)}
          </span>
        </div>

        {/* Right: Minimal Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {/* Quick Highlight Self Dropdown */}
          <select
            value={focusCrewId}
            onChange={(e) => setFocusCrewId(e.target.value)}
            aria-label="Sorot jadwal kru"
            style={{
              height: 32,
              padding: '0 10px',
              borderRadius: 8,
              border: '1px solid var(--mera-border)',
              background: 'var(--mera-surface-raised)',
              color: 'var(--mera-text-primary)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="all">Semua Kru</option>
            {allOrderedCrews.map((c) => (
              <option key={c.id} value={c.id}>
                Jadwal {c.nama}
              </option>
            ))}
          </select>

          {/* Week Switcher */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              height: 32,
              borderRadius: 8,
              border: '1px solid var(--mera-border)',
              background: 'var(--mera-surface-raised)',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setWeekStartISO((w) => addDaysISO(w, -7))}
              title="Minggu lalu"
              style={{
                width: 28,
                height: '100%',
                border: 'none',
                background: 'transparent',
                color: 'var(--mera-text-secondary)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                setWeekStartISO(weekStartISO === currentWeekMonday ? nextWeekMonday : currentWeekMonday)
              }
              style={{
                height: '100%',
                padding: '0 8px',
                border: 'none',
                borderLeft: '1px solid var(--mera-border)',
                borderRight: '1px solid var(--mera-border)',
                background: 'transparent',
                color: 'var(--mera-text-primary)',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {weekStartISO === currentWeekMonday ? 'Minggu Depan' : 'Minggu Ini'}
            </button>
            <button
              type="button"
              onClick={() => setWeekStartISO((w) => addDaysISO(w, 7))}
              title="Minggu depan"
              style={{
                width: 28,
                height: '100%',
                border: 'none',
                background: 'transparent',
                color: 'var(--mera-text-secondary)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRegenerate}
            title="Susun ulang dari data absensi"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              border: '1px solid var(--mera-border)',
              background: 'var(--mera-surface-raised)',
              color: 'var(--mera-text-secondary)',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13.5} />
          </button>

          <button
            type="button"
            onClick={handleCopyWA}
            style={{
              height: 32,
              padding: '0 11px',
              borderRadius: 8,
              border: 'none',
              background: copied ? 'var(--mera-success)' : 'var(--mera-accent)',
              color: '#FFF',
              fontSize: 12,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? 'Tersalin' : 'Salin WA'}
          </button>
        </div>
      </div>

      {/* ── DESKTOP / TABLET VIEW (>= 721px): Monochrome Notion Table, Zero Horizontal Scroll ── */}
      <div className="mera-sched-desktop">
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
          }}
        >
          <thead>
            <tr style={{ borderBottom: '1px solid var(--mera-border)' }}>
              <th
                style={{
                  width: 118,
                  textAlign: 'left',
                  padding: '10px 14px',
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--mera-text-tertiary)',
                }}
              >
                Kru
              </th>
              {schedule.days.map((day) => {
                const isToday = day.dateISO === todayISO
                const dc = getDresscodeForDow(day.dow)
                return (
                  <th
                    key={day.dateISO}
                    style={{
                      padding: '10px 4px',
                      textAlign: 'center',
                      borderLeft: '1px solid var(--mera-border)',
                      borderBottom: isToday ? '2px solid var(--mera-accent)' : 'none',
                      background: isToday ? 'rgba(122, 35, 45, 0.04)' : 'transparent',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: isToday ? 800 : 600,
                        color: isToday ? 'var(--mera-accent-bright)' : 'var(--mera-text-primary)',
                      }}
                    >
                      {day.shortDayName}
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 400,
                        color: 'var(--mera-text-tertiary)',
                        marginTop: 1,
                      }}
                    >
                      {formatShortDateID(day.dateISO)}
                    </div>
                    <div
                      style={{
                        marginTop: 5,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        fontSize: 9.5,
                        fontWeight: 600,
                        color: 'var(--mera-text-secondary)',
                      }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: dc.swatch,
                          border: dc.bordered ? '1px solid var(--mera-border-strong)' : 'none',
                          flexShrink: 0,
                        }}
                      />
                      <span>{dc.label}</span>
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>

          <tbody>
            {/* Section: Studio */}
            {studioCrews.length > 0 && (
              <>
                <tr>
                  <td
                    colSpan={8}
                    style={{
                      padding: '7px 14px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: 'var(--mera-text-tertiary)',
                      background: 'var(--mera-surface-raised)',
                      borderBottom: '1px solid var(--mera-border)',
                    }}
                  >
                    Studio
                  </td>
                </tr>
                {studioCrews.map(renderDesktopRow)}
              </>
            )}

            {/* Section: Méra Hause */}
            {hauseCrews.length > 0 && (
              <>
                <tr>
                  <td
                    colSpan={8}
                    style={{
                      padding: '7px 14px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: 'var(--mera-text-tertiary)',
                      background: 'var(--mera-surface-raised)',
                      borderBottom: '1px solid var(--mera-border)',
                    }}
                  >
                    Méra Hause
                  </td>
                </tr>
                {hauseCrews.map(renderDesktopRow)}
              </>
            )}

            {/* Section: Piket */}
            <tr style={{ background: 'var(--mera-surface-raised)' }}>
              <td
                style={{
                  padding: '12px 14px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--mera-text-primary)',
                  verticalAlign: 'middle',
                }}
              >
                Piket
              </td>
              {schedule.days.map((day) => {
                const pic = day.piketCrewId ? crewMap.get(day.piketCrewId) : null
                const prog = getPiketProgress(day.dateISO)
                const isDone = prog.done === prog.total && prog.total > 0
                const isFocusedPic = isFilteringPerson && day.piketCrewId === focusCrewId
                const isDimmedPic = isFilteringPerson && !isFocusedPic

                return (
                  <td
                    key={day.dateISO}
                    style={{
                      padding: 0,
                      borderLeft: '1px solid var(--mera-border)',
                      verticalAlign: 'middle',
                      opacity: isDimmedPic ? 0.3 : 1,
                    }}
                  >
                    <button
                      type="button"
                      className="mera-sched-cell"
                      onClick={() => setEditingPiketDay(day)}
                      title={`Buka checklist piket ${day.dayName}`}
                      style={{
                        width: '100%',
                        minHeight: 46,
                        padding: '8px 4px',
                        border: 'none',
                        background: isFocusedPic ? 'var(--mera-accent-light)' : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: isFocusedPic ? 800 : 700,
                          color: isDone ? 'var(--mera-success)' : 'var(--mera-text-primary)',
                        }}
                      >
                        {pic ? pic.nama : '—'}
                      </span>
                      {prog.done > 0 && (
                        <span
                          style={{
                            fontSize: 10,
                            color: isDone ? 'var(--mera-success)' : 'var(--mera-text-tertiary)',
                            fontWeight: 600,
                          }}
                        >
                          {isDone ? '✓ Selesai' : `${prog.done}/${prog.total}`}
                        </span>
                      )}
                    </button>
                  </td>
                )
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── MOBILE VIEW (<= 720px): Clean Stacked Monochrome Day List, Zero Horizontal Scroll ── */}
      <div className="mera-sched-mobile">
        {schedule.days.map((day, idx) => {
          const isToday = day.dateISO === todayISO
          const pic = day.piketCrewId ? crewMap.get(day.piketCrewId) : null
          const prog = getPiketProgress(day.dateISO)
          const isDone = prog.done === prog.total && prog.total > 0

          const visibleEntries = isFilteringPerson
            ? day.entries.filter((e) => e.crewId === focusCrewId)
            : day.entries

          return (
            <div
              key={day.dateISO}
              style={{
                padding: '12px 14px',
                borderBottom: idx < schedule.days.length - 1 ? '1px solid var(--mera-border)' : 'none',
                background: isToday ? 'rgba(122, 35, 45, 0.04)' : 'transparent',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              {/* Day Header Row + Dresscode + Piket Tap */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: isToday ? 'var(--mera-accent-bright)' : 'var(--mera-text-primary)',
                    }}
                  >
                    {day.dayName}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--mera-text-tertiary)' }}>
                    {formatShortDateID(day.dateISO)}
                  </span>
                  {(() => {
                    const dc = getDresscodeForDow(day.dow)
                    return (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11,
                          fontWeight: 500,
                          color: 'var(--mera-text-secondary)',
                        }}
                      >
                        ·
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: dc.swatch,
                            border: dc.bordered ? '1px solid var(--mera-border-strong)' : 'none',
                          }}
                        />
                        {dc.label}
                      </span>
                    )
                  })()}
                </div>

                <button
                  type="button"
                  onClick={() => setEditingPiketDay(day)}
                  style={{
                    border: '1px solid var(--mera-border)',
                    background: 'var(--mera-surface-raised)',
                    borderRadius: 7,
                    padding: '4px 9px',
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: isDone ? 'var(--mera-success)' : 'var(--mera-text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  Piket: {pic ? pic.nama : '—'}
                  {prog.done > 0 ? ` (${prog.done}/${prog.total})` : ''}
                </button>
              </div>

              {/* Clean Crew Rows for This Day */}
              {visibleEntries.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--mera-text-tertiary)' }}>Libur</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {visibleEntries.map((entry) => {
                    const c = crewMap.get(entry.crewId)
                    if (!c) return null
                    return (
                      <button
                        key={entry.crewId}
                        type="button"
                        onClick={() => setEditingCell({ crew: c, day, currentEntry: entry })}
                        style={{
                          width: '100%',
                          padding: '6px 0',
                          border: 'none',
                          borderTop: '1px solid var(--mera-border)',
                          background: 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mera-text-primary)' }}>
                          {c.nama}
                          {isCafeCrewMember(c) && (
                            <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 400, color: 'var(--mera-text-tertiary)' }}>
                              Hause
                            </span>
                          )}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                          <strong style={{ fontWeight: 600, color: 'var(--mera-text-primary)' }}>
                            {getCleanShiftLabel(entry.shiftKey)}
                          </strong>{' '}
                          · {getCompactHours(entry.shiftKey)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      </div>

      {/* ── Edit Shift Cell Modal ─────────────────────────────── */}
      {editingCell && (() => {
        const { crew, day, currentEntry } = editingCell
        const options = getAvailableShiftsForCrewDay(crew, day.dow)
        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(0,0,0,0.65)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
            onClick={() => setEditingCell(null)}
          >
            <div
              style={{
                width: '100%',
                maxWidth: 340,
                background: 'var(--mera-surface)',
                border: '1px solid var(--mera-border-strong)',
                borderRadius: 16,
                padding: 18,
                boxShadow: 'var(--mera-shadow-xl)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                <div>
                  <h4 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--mera-text-primary)', margin: 0 }}>
                    {crew.nama}
                  </h4>
                  <p style={{ fontSize: 12, color: 'var(--mera-text-tertiary)', marginTop: 2 }}>
                    {day.dayName}, {formatShortDateID(day.dateISO)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'var(--mera-surface-raised)',
                    color: 'var(--mera-text-primary)',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={14} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {options.map((opt) => {
                  const selected = currentEntry?.shiftKey === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleUpdateCell(crew, day.dateISO, opt.key)}
                      style={{
                        textAlign: 'left',
                        padding: '11px 13px',
                        borderRadius: 10,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        border: `1px solid ${selected ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                        background: selected ? 'var(--mera-accent-light)' : 'var(--mera-surface-raised)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                          {getCleanShiftLabel(opt.key)}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--mera-text-tertiary)', marginTop: 1 }}>
                          {opt.hours} WIB
                        </div>
                      </div>
                      {selected && <Check size={15} color="var(--mera-accent-bright)" />}
                    </button>
                  )
                })}

                <button
                  type="button"
                  onClick={() => handleUpdateCell(crew, day.dateISO, null)}
                  style={{
                    marginTop: 4,
                    padding: '10px 13px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    fontSize: 12.5,
                    fontWeight: 600,
                    border: `1px solid ${!currentEntry ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                    background: 'transparent',
                    color: 'var(--mera-text-secondary)',
                  }}
                >
                  Set Libur
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Piket Checklist + Photo Upload & PIC Selector Modal ── */}
      {editingPiketDay && (
        <PiketChecklistModal
          day={editingPiketDay}
          allCrews={allOrderedCrews}
          onChangePic={(crewId) => handleUpdatePiket(editingPiketDay.dateISO, crewId)}
          onChecklistUpdated={() => setChecklistVersion((v) => v + 1)}
          onClose={() => setEditingPiketDay(null)}
        />
      )}
    </div>
  )
}
