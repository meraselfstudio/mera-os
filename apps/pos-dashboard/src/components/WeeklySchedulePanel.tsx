import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPOSClient } from '@mera/supabase'
import type { Attendance, Crew } from '@mera/supabase'
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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
const HISTORY_LOOKBACK_DAYS = 56 // 8 weeks of historical attendance

interface WeeklySchedulePanelProps {
  crews: Crew[]
  /** Optional pre-loaded history to avoid duplicate queries */
  externalHistory?: Attendance[]
  onScheduleReady?: (todayScheduleByCrew: Map<string, ScheduleEntry>) => void
}

function shiftBadgeStyle(shiftKey: string): { bg: string; color: string; border: string } {
  const k = shiftKey.toLowerCase()
  if (k.includes('full time')) {
    return {
      bg: 'rgba(122, 35, 45, 0.16)',
      color: 'var(--mera-accent-bright)',
      border: 'rgba(122, 35, 45, 0.34)',
    }
  }
  if (k.includes('shift 1')) {
    return {
      bg: 'rgba(16, 185, 129, 0.13)',
      color: 'var(--mera-success)',
      border: 'rgba(16, 185, 129, 0.32)',
    }
  }
  if (k.includes('shift 2')) {
    return {
      bg: 'rgba(245, 158, 11, 0.14)',
      color: 'var(--mera-warning)',
      border: 'rgba(245, 158, 11, 0.32)',
    }
  }
  return {
    bg: 'var(--mera-surface-raised)',
    color: 'var(--mera-text-primary)',
    border: 'var(--mera-border)',
  }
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
  const [history, setHistory] = useState<Attendance[]>(externalHistory ?? [])
  const [loadingHistory, setLoadingHistory] = useState<boolean>(!externalHistory)
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null)
  const [copied, setCopied] = useState(false)

  // Modal states for editing a shift cell or piket PIC / checklist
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

  // Sort ALL active crews together: Studio PRO -> Studio Magang -> Méra Hause
  const allOrderedCrews = useMemo(() => {
    const order = { studio_pro: 0, studio_intern: 1, cafe: 2 }
    return [...crews].sort((a, b) => {
      const diff = order[getCrewTeam(a)] - order[getCrewTeam(b)]
      return diff !== 0 ? diff : a.nama.localeCompare(b.nama)
    })
  }, [crews])

  const crewMap = useMemo(() => new Map(allOrderedCrews.map((c) => [c.id, c])), [allOrderedCrews])

  // Build or load unified schedule for selected week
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

  // Notify parent of today's scheduled shifts
  useEffect(() => {
    if (!onScheduleReady || !schedule || weekStartISO !== currentWeekMonday) return
    const todayDay = schedule.days.find((d) => d.dateISO === todayISO)
    const map = new Map<string, ScheduleEntry>()
    todayDay?.entries.forEach((e) => map.set(e.crewId, e))
    onScheduleReady(map)
  }, [onScheduleReady, schedule, weekStartISO, currentWeekMonday, todayISO])

  // Map actual attendance in the displayed week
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
      if (!newShiftKey) return { ...d, entries: filtered }
      const newEntry: ScheduleEntry = {
        crewId: crew.id,
        shiftKey: newShiftKey,
        team: getCrewTeam(crew),
        confidence: 1,
        basisText: 'Diatur manual',
      }
      return { ...d, entries: [...filtered, newEntry] }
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
      window.setTimeout(() => setCopied(false), 2200)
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
          background: 'var(--mera-surface)',
          borderRadius: 16,
          border: '1px solid var(--mera-border)',
        }}
      >
        <Sparkles size={20} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
        <p style={{ fontSize: 13 }}>Menyusun jadwal mingguan &amp; piket dari riwayat absensi…</p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* ── Section Header + Week Switcher + Actions ──────────── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: 'var(--mera-surface)',
          border: '1px solid var(--mera-border)',
          borderRadius: 14,
          padding: '12px 14px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={15} color="var(--mera-accent-bright)" />
            <h3 style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--mera-text-primary)', margin: 0 }}>
              Jadwal Shift &amp; Piket Mingguan (Studio + Méra Hause)
            </h3>
            {schedule.isEdited && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.16)',
                  color: 'var(--mera-warning)',
                }}
              >
                Diedit manual
              </span>
            )}
          </div>
          <p style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', margin: 0 }}>
            Otomatis dari {schedule.historyRecordsUsed} data absensi · Weekday Studio 1 crew PRO (maks 3 org dgn magang) · 1 hari libur/org · Piket 1 PIC/hari (klik nama PIC untuk checklist &amp; foto).
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Week Navigator */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              background: 'var(--mera-surface-raised)',
              border: '1px solid var(--mera-border)',
              borderRadius: 10,
              padding: 3,
            }}
          >
            <button
              type="button"
              onClick={() => setWeekStartISO((w) => addDaysISO(w, -7))}
              title="Minggu sebelumnya"
              style={{
                width: 26,
                height: 26,
                borderRadius: 7,
                border: 'none',
                background: 'transparent',
                color: 'var(--mera-text-primary)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={14} />
            </button>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--mera-text-primary)',
                padding: '0 7px',
                whiteSpace: 'nowrap',
              }}
            >
              {formatWeekRangeID(weekStartISO)}
            </span>
            <button
              type="button"
              onClick={() => setWeekStartISO((w) => addDaysISO(w, 7))}
              title="Minggu berikutnya"
              style={{
                width: 26,
                height: 26,
                borderRadius: 7,
                border: 'none',
                background: 'transparent',
                color: 'var(--mera-text-primary)',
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
            onClick={() =>
              setWeekStartISO(weekStartISO === currentWeekMonday ? nextWeekMonday : currentWeekMonday)
            }
            style={{
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: 600,
              borderRadius: 9,
              cursor: 'pointer',
              border: '1px solid var(--mera-border-strong)',
              background: 'var(--mera-surface-raised)',
              color: 'var(--mera-text-primary)',
            }}
          >
            {weekStartISO === currentWeekMonday ? 'Minggu Depan →' : '← Minggu Ini'}
          </button>

          <button
            type="button"
            onClick={handleRegenerate}
            title="Hitung ulang jadwal berdasarkan riwayat absensi terbaru"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: 600,
              borderRadius: 9,
              border: '1px solid var(--mera-border-strong)',
              background: 'var(--mera-surface-raised)',
              color: 'var(--mera-text-primary)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={12} />
            Generate Ulang
          </button>

          <button
            type="button"
            onClick={handleCopyWA}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 11px',
              fontSize: 11.5,
              fontWeight: 700,
              borderRadius: 9,
              border: 'none',
              background: copied ? '#059669' : 'var(--mera-accent)',
              color: '#FFF',
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={12.5} /> : <Copy size={12.5} />}
            {copied ? 'Tersalin!' : 'Salin WA'}
          </button>
        </div>
      </div>

      {/* ── Unified Schedule & Piket Matrix (Studio + Hause) ──── */}
      <div
        style={{
          background: 'var(--mera-surface)',
          border: '1px solid var(--mera-border)',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              minWidth: 760,
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
            }}
          >
            <thead>
              <tr style={{ borderBottom: '1px solid var(--mera-border)' }}>
                <th
                  style={{
                    width: 165,
                    textAlign: 'left',
                    padding: '10px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--mera-text-tertiary)',
                  }}
                >
                  Kru (Studio &amp; Hause)
                </th>
                {schedule.days.map((day) => {
                  const isToday = day.dateISO === todayISO
                  const isWeekend = day.dow === 0 || day.dow === 5 || day.dow === 6
                  return (
                    <th
                      key={day.dateISO}
                      style={{
                        padding: '9px 6px',
                        textAlign: 'center',
                        background: isToday
                          ? 'var(--mera-accent-light)'
                          : isWeekend
                          ? 'rgba(245, 158, 11, 0.04)'
                          : 'transparent',
                        borderLeft: '1px solid var(--mera-border)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          color: isToday ? 'var(--mera-accent-bright)' : 'var(--mera-text-primary)',
                        }}
                      >
                        {day.shortDayName}
                        {isToday && (
                          <span
                            style={{
                              marginLeft: 4,
                              fontSize: 9,
                              padding: '1px 5px',
                              borderRadius: 999,
                              background: 'var(--mera-accent)',
                              color: '#FFF',
                              verticalAlign: '1px',
                            }}
                          >
                            Hari ini
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', fontWeight: 500, marginTop: 1 }}>
                        {formatShortDateID(day.dateISO)}
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>

            <tbody>
              {/* ── Dedicated Jadwal Piket Row (1 Hari = 1 PIC) ── */}
              <tr
                style={{
                  borderBottom: '1.5px solid var(--mera-border-strong)',
                  background: 'rgba(212, 155, 69, 0.07)',
                }}
              >
                <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 9,
                        background: 'rgba(212, 155, 69, 0.18)',
                        border: '1px solid rgba(212, 155, 69, 0.38)',
                        color: 'var(--mera-gold)',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <ShieldCheck size={15} />
                    </div>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--mera-text-primary)' }}>
                        Piket (PIC)
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--mera-text-secondary)' }}>
                        Sen–Jum Studio · Sab–Min Hause
                      </div>
                    </div>
                  </div>
                </td>

                {schedule.days.map((day) => {
                  const pic = day.piketCrewId ? crewMap.get(day.piketCrewId) : null
                  const isHauseDay = day.dow === 0 || day.dow === 6
                  // Recompute checklist progress whenever checklistVersion increments
                  void checklistVersion
                  const prog = getPiketProgress(day.dateISO)
                  const isComplete = prog.done === prog.total && prog.total > 0
                  return (
                    <td
                      key={day.dateISO}
                      style={{
                        padding: 5,
                        borderLeft: '1px solid var(--mera-border)',
                        verticalAlign: 'middle',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setEditingPiketDay(day)}
                        title={`Klik untuk buka checklist piket & foto ${day.dayName}`}
                        style={{
                          width: '100%',
                          minHeight: 40,
                          padding: '6px 6px',
                          borderRadius: 9,
                          cursor: 'pointer',
                          border: isComplete
                            ? '1px solid rgba(16, 185, 129, 0.45)'
                            : isHauseDay
                            ? '1px solid rgba(217, 119, 6, 0.36)'
                            : '1px solid rgba(16, 185, 129, 0.34)',
                          background: isComplete
                            ? 'rgba(16, 185, 129, 0.16)'
                            : isHauseDay
                            ? 'rgba(217, 119, 6, 0.12)'
                            : 'rgba(16, 185, 129, 0.1)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 800,
                            color: 'var(--mera-text-primary)',
                            lineHeight: 1.15,
                          }}
                        >
                          {pic ? pic.nama : '—'}
                        </span>
                        {prog.done > 0 && (
                          <span
                            style={{
                              fontSize: 9.5,
                              fontWeight: 700,
                              color: isComplete ? '#10B981' : 'var(--mera-text-secondary)',
                            }}
                          >
                            {isComplete ? `✓ ${prog.done}/${prog.total}` : `${prog.done}/${prog.total} cek`}
                          </span>
                        )}
                      </button>
                    </td>
                  )
                })}
              </tr>

              {/* ── Combined Crew Rows (Studio PRO, Studio Magang, Méra Hause) ── */}
              {allOrderedCrews.map((crew) => {
                const isIntern = (crew as any).status_gaji === 'INTERN'
                const isCafe = isCafeCrewMember(crew)
                const totalWorkDays = schedule.days.reduce(
                  (acc, d) => acc + (d.entries.some((e) => e.crewId === crew.id) ? 1 : 0),
                  0
                )
                const totalOffDays = 7 - totalWorkDays

                return (
                  <tr key={crew.id} style={{ borderBottom: '1px solid var(--mera-border)' }}>
                    {/* Crew Info Column */}
                    <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 9,
                            background: 'var(--mera-surface-raised)',
                            border: '1px solid var(--mera-border)',
                            display: 'grid',
                            placeItems: 'center',
                            fontSize: 11.5,
                            fontWeight: 800,
                            color: 'var(--mera-text-primary)',
                            flexShrink: 0,
                          }}
                        >
                          {crew.nama.slice(0, 2).toUpperCase()}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--mera-text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {crew.nama}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: 9.5,
                                fontWeight: 700,
                                padding: '1px 5px',
                                borderRadius: 999,
                                background: isIntern
                                  ? 'rgba(59,130,246,0.14)'
                                  : isCafe
                                  ? 'rgba(217,119,6,0.14)'
                                  : 'rgba(16,185,129,0.14)',
                                color: isIntern ? '#3B82F6' : isCafe ? '#D97706' : '#10B981',
                              }}
                            >
                              {isIntern ? 'Magang' : isCafe ? 'Hause' : 'Studio'}
                            </span>
                            <span style={{ fontSize: 10, color: 'var(--mera-text-tertiary)' }}>
                              {totalWorkDays} kerja · {totalOffDays} libur
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 7 Day Cells */}
                    {schedule.days.map((day) => {
                      const entry = day.entries.find((e) => e.crewId === crew.id) ?? null
                      const actual = actualByCrewDate.get(`${crew.id}::${day.dateISO}`) ?? null
                      const meta = entry ? getShiftMeta(entry.shiftKey) : null
                      const badge = entry ? shiftBadgeStyle(entry.shiftKey) : null
                      const isToday = day.dateISO === todayISO

                      return (
                        <td
                          key={day.dateISO}
                          style={{
                            padding: 5,
                            borderLeft: '1px solid var(--mera-border)',
                            background: isToday ? 'rgba(122, 35, 45, 0.04)' : 'transparent',
                            verticalAlign: 'middle',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setEditingCell({ crew, day, currentEntry: entry })}
                            title={
                              entry
                                ? `${entry.shiftKey} (${meta?.hours ?? ''}) · ${entry.basisText}`
                                : `Libur · Klik untuk ubah shift ${crew.nama}`
                            }
                            style={{
                              width: '100%',
                              minHeight: 54,
                              padding: '6px 5px',
                              borderRadius: 9,
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 2,
                              transition: 'all 0.15s',
                              border: entry
                                ? `1px solid ${badge!.border}`
                                : '1px dashed var(--mera-border)',
                              background: entry ? badge!.bg : 'transparent',
                            }}
                          >
                            {entry ? (
                              <>
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 800,
                                    color: badge!.color,
                                    lineHeight: 1.15,
                                  }}
                                >
                                  {meta?.shortLabel ?? entry.shiftKey}
                                </span>
                                <span
                                  style={{
                                    fontSize: 9.5,
                                    color: 'var(--mera-text-secondary)',
                                    fontWeight: 500,
                                  }}
                                >
                                  {meta?.hours ?? ''}
                                </span>
                                {actual && (
                                  <span
                                    style={{
                                      fontSize: 9,
                                      fontWeight: 700,
                                      color: actual.status === 'ACTIVE' ? '#10B981' : '#3B82F6',
                                      marginTop: 1,
                                    }}
                                  >
                                    {actual.status === 'ACTIVE' ? '● Bertugas' : '✓ Hadir'}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <span style={{ fontSize: 10.5, color: 'var(--mera-text-tertiary)', fontWeight: 600 }}>
                                  Libur
                                </span>
                                {actual && (
                                  <span style={{ fontSize: 9, fontWeight: 700, color: '#10B981' }}>
                                    ✓ Hadir
                                  </span>
                                )}
                              </>
                            )}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>

            {/* Daily Headcount Footer */}
            <tfoot>
              <tr style={{ background: 'var(--mera-surface-raised)' }}>
                <td
                  style={{
                    padding: '8px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--mera-text-secondary)',
                  }}
                >
                  Total Kru / Hari
                </td>
                {schedule.days.map((day) => {
                  const studioCnt = day.entries.filter((e) => e.team !== 'cafe').length
                  const hauseCnt = day.entries.filter((e) => e.team === 'cafe').length
                  return (
                    <td
                      key={day.dateISO}
                      style={{
                        padding: '8px 4px',
                        textAlign: 'center',
                        borderLeft: '1px solid var(--mera-border)',
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: 'var(--mera-text-primary)',
                      }}
                    >
                      {studioCnt} St · {hauseCnt} Hs
                    </td>
                  )
                })}
              </tr>
            </tfoot>
          </table>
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
              background: 'rgba(0,0,0,0.72)',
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
                maxWidth: 360,
                background: 'var(--mera-surface)',
                border: '1px solid var(--mera-border-strong)',
                borderRadius: 18,
                padding: 18,
                boxShadow: 'var(--mera-shadow-xl)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <h4 style={{ fontSize: 15, fontWeight: 800, color: 'var(--mera-text-primary)', margin: 0 }}>
                    Atur Shift — {crew.nama}
                  </h4>
                  <p style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                    {day.dayName}, {formatShortDateID(day.dateISO)}
                    {currentEntry?.basisText ? ` · ${currentEntry.basisText}` : ''}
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
                  <X size={15} />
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
                        padding: '10px 12px',
                        borderRadius: 11,
                        cursor: 'pointer',
                        border: `1.5px solid ${selected ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                        background: selected ? 'var(--mera-accent-light)' : 'var(--mera-surface-raised)',
                      }}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--mera-text-primary)' }}>
                        {opt.label}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 1 }}>
                        {opt.desc}
                      </div>
                    </button>
                  )
                })}

                <button
                  type="button"
                  onClick={() => handleUpdateCell(crew, day.dateISO, null)}
                  style={{
                    marginTop: 4,
                    padding: '9px 12px',
                    borderRadius: 11,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 700,
                    border: `1.5px solid ${!currentEntry ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                    background: 'transparent',
                    color: 'var(--mera-text-secondary)',
                  }}
                >
                  Set Libur / Off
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
