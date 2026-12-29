import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Award,
  Camera,
  Check,
  ChevronRight,
  Clock3,
  Coffee,
  FileText,
  Film,
  Gift,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Attendance, Crew, CrewRole, StatusGaji } from '@mera/supabase'
import AttendanceBoard, { isCafeCrew } from '../AttendanceBoard'
import CrewAttendanceDetailModal from '../CrewAttendanceDetailModal'
import {
  fetchCrewRulesFromDb,
  loadCrewRules,
  resetCrewRulesInDb,
  saveCrewRulesToDb,
  type CrewSalaryRules,
} from './crewRulesConfig'
import { fmtRp, fmtWibShortDate, getWibToday } from './ownerUtils'
import { downloadPayslipPng, isFeeEntry } from './payslipGenerator'
import { downloadShiftRecapVideo } from './shiftRecapVideoGenerator'

const supabase = createPOSClient()

type CrewMgmtSection = 'payroll' | 'absensi' | 'roster' | 'rules'
type PayrollPeriodKey = 'current_cycle' | 'prev_cycle' | 'this_month'
type TeamFilterKey = 'all' | 'studio' | 'hause'

interface OwnerPayrollViewProps {
  initialSection?: CrewMgmtSection
  onLogout?: () => void
}

const FEE_PRESETS = [
  'Fee Event',
  'Fee Konten',
  'Fee Lembur',
  'Fee Transport',
  'Fee Bonus Performa',
  'Fee Tambahan',
] as const

function getPayrollRange(period: PayrollPeriodKey): {
  startDate: string
  endDate: string
  startIso: string
  endIso: string
  label: string
} {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
  const y = nowWib.getUTCFullYear()
  const m = nowWib.getUTCMonth()
  const d = nowWib.getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${y}-${pad(m + 1)}-${pad(d)}`

  if (period === 'this_month') {
    const startDate = `${y}-${pad(m + 1)}-01`
    return {
      startDate,
      endDate: today,
      startIso: `${startDate}T00:00:00+07:00`,
      endIso: `${today}T23:59:59+07:00`,
      label: `Bulan Ini (${fmtWibShortDate(startDate)} – ${fmtWibShortDate(today)})`,
    }
  }

  const curStart = d >= 26 ? new Date(Date.UTC(y, m, 26)) : new Date(Date.UTC(y, m - 1, 26))
  const curEnd = d >= 26 ? new Date(Date.UTC(y, m + 1, 25)) : new Date(Date.UTC(y, m, 25))

  const targetStart =
    period === 'current_cycle'
      ? curStart
      : new Date(Date.UTC(curStart.getUTCFullYear(), curStart.getUTCMonth() - 1, 26))
  const targetEnd =
    period === 'current_cycle'
      ? curEnd
      : new Date(Date.UTC(curEnd.getUTCFullYear(), curEnd.getUTCMonth() - 1, 25))

  const startDate = `${targetStart.getUTCFullYear()}-${pad(targetStart.getUTCMonth() + 1)}-${pad(targetStart.getUTCDate())}`
  const endDate = `${targetEnd.getUTCFullYear()}-${pad(targetEnd.getUTCMonth() + 1)}-${pad(targetEnd.getUTCDate())}`

  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00+07:00`,
    endIso: `${endDate}T23:59:59+07:00`,
    label: `Siklus ${fmtWibShortDate(startDate)} – ${fmtWibShortDate(endDate)}`,
  }
}

export const OwnerPayrollView: React.FC<OwnerPayrollViewProps> = ({
  initialSection = 'payroll',
  onLogout,
}) => {
  const [section, setSection] = useState<CrewMgmtSection>(initialSection)
  const [period, setPeriod] = useState<PayrollPeriodKey>('current_cycle')
  const [teamFilter, setTeamFilter] = useState<TeamFilterKey>('all')
  const [loading, setLoading] = useState(true)
  const [crews, setCrews] = useState<Crew[]>([])
  const [attendances, setAttendances] = useState<Attendance[]>([])
  const [selectedCrew, setSelectedCrew] = useState<Crew | null>(null)

  // Download states
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null)
  const [downloadStatus, setDownloadStatus] = useState<string>('')
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Bonus / Fee Modal state
  const [showBonusModal, setShowBonusModal] = useState(false)
  const [bonusCrewId, setBonusCrewId] = useState('')
  const [bonusPreset, setBonusPreset] = useState<string>(FEE_PRESETS[0])
  const [bonusCustomLabel, setBonusCustomLabel] = useState('')
  const [bonusAmountInput, setBonusAmountInput] = useState('')
  const [bonusDate, setBonusDate] = useState(() => getWibToday())
  const [savingBonus, setSavingBonus] = useState(false)

  // Roster Add / Edit state
  const [showAddCrew, setShowAddCrew] = useState(false)
  const [newCrewName, setNewCrewName] = useState('')
  const [newCrewRole, setNewCrewRole] = useState<CrewRole>('Crew')
  const [newCrewStatusGaji, setNewCrewStatusGaji] = useState<StatusGaji>('PRO')
  const [savingCrewId, setSavingCrewId] = useState<string | null>(null)

  // Penalty Adjustment Modal state
  const [penaltyModalCrew, setPenaltyModalCrew] = useState<Crew | null>(null)
  const [penaltyEdits, setPenaltyEdits] = useState<Record<string, string>>({})
  const [savingPenaltyId, setSavingPenaltyId] = useState<string | null>(null)

  // Salary & Fee Rules state
  const [rules, setRules] = useState<CrewSalaryRules>(() => loadCrewRules())
  const [rulesDirty, setRulesDirty] = useState(false)
  const [savingRules, setSavingRules] = useState(false)
  const [gpsLatInput, setGpsLatInput] = useState<string>(() =>
    rules.gpsLatitude !== null ? String(rules.gpsLatitude) : ''
  )
  const [gpsLngInput, setGpsLngInput] = useState<string>(() =>
    rules.gpsLongitude !== null ? String(rules.gpsLongitude) : ''
  )
  const [locatingGps, setLocatingGps] = useState(false)

  useEffect(() => {
    setSection(initialSection)
  }, [initialSection])

  const range = useMemo(() => getPayrollRange(period), [period])

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev))
    }, 3000)
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [crewRes, attRes, remoteRules] = await Promise.all([
        supabase.from('crew').select('*').order('nama', { ascending: true }),
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', range.startIso)
          .lte('clock_in', range.endIso)
          .order('clock_in', { ascending: false }),
        fetchCrewRulesFromDb(),
      ])
      const nextCrews = (crewRes.data || []) as Crew[]
      setCrews(nextCrews)
      setAttendances((attRes.data || []) as Attendance[])
      setRules(remoteRules)
      setGpsLatInput(remoteRules.gpsLatitude !== null ? String(remoteRules.gpsLatitude) : '')
      setGpsLngInput(remoteRules.gpsLongitude !== null ? String(remoteRules.gpsLongitude) : '')
      setRulesDirty(false)
      if (!bonusCrewId && nextCrews.length > 0) {
        const firstActive = nextCrews.find((c) => c.is_active) || nextCrews[0]
        setBonusCrewId(firstActive.id)
      }
    } catch (err) {
      console.error('OwnerPayroll load error:', err)
    } finally {
      setLoading(false)
    }
  }, [bonusCrewId, range.endIso, range.startIso])

  useEffect(() => {
    loadData()
  }, [loadData])

  const crewMap = useMemo(() => {
    const map = new Map<string, Crew>()
    crews.forEach((c) => map.set(c.id, c))
    return map
  }, [crews])

  const rows = useMemo(() => {
    return crews
      .filter((c) => {
        if (teamFilter === 'studio') return !isCafeCrew(c)
        if (teamFilter === 'hause') return isCafeCrew(c)
        return true
      })
      .map((crew) => {
        const crewAtt = attendances.filter((a) => a.crew_id === crew.id)
        const isIntern = crew.status_gaji === 'INTERN'
        const baseTotal = crewAtt.reduce((s, a) => s + Number(a.base_rate || 0), 0)
        const penaltyTotal = isIntern
          ? 0
          : crewAtt.reduce((s, a) => s + Number(a.penalty_amount || 0), 0)
        const omsetBonusTotal = isIntern
          ? 0
          : crewAtt.filter((a) => !isFeeEntry(a)).reduce((s, a) => s + Number(a.bonus_amount || 0), 0)
        const manualFeeTotal = crewAtt
          .filter((a) => isFeeEntry(a))
          .reduce((s, a) => s + Number(a.bonus_amount || 0), 0)
        const bonusTotal = omsetBonusTotal + manualFeeTotal
        const netPay = Math.max(0, baseTotal - penaltyTotal) + bonusTotal
        const lateShifts = crewAtt.filter((a) => (a.late_minutes || 0) > rules.graceMinutes).length
        const shiftCount = crewAtt.filter((a) => !isFeeEntry(a)).length
        const totalLate = crewAtt.reduce((s, a) => s + Number(a.late_minutes || 0), 0)
        return {
          crew,
          isCafe: isCafeCrew(crew),
          shifts: shiftCount,
          lateShifts,
          totalLate,
          baseTotal,
          penaltyTotal,
          bonusTotal,
          netPay,
          crewAtt,
        }
      })
      .filter((r) => r.crew.is_active || r.shifts > 0 || r.bonusTotal > 0)
      .sort((a, b) => b.netPay - a.netPay)
  }, [crews, attendances, teamFilter, rules.graceMinutes])

  const feeEntries = useMemo(() => {
    return attendances
      .filter((a) => isFeeEntry(a))
      .filter((a) => {
        const c = crewMap.get(a.crew_id)
        if (teamFilter === 'studio') return !isCafeCrew(c)
        if (teamFilter === 'hause') return isCafeCrew(c)
        return true
      })
  }, [attendances, crewMap, teamFilter])

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.net += r.netPay
        acc.shifts += r.shifts
        acc.bonus += r.bonusTotal
        acc.penalty += r.penaltyTotal
        return acc
      },
      { net: 0, shifts: 0, bonus: 0, penalty: 0 }
    )
  }, [rows])

  // ── Download Handlers ──
  const handleDownloadSlip = async (r: (typeof rows)[number]) => {
    const key = `slip-${r.crew.id}`
    if (busyActionKey) return
    setBusyActionKey(key)
    setDownloadStatus('Slip…')
    try {
      const suffix = `${range.startDate}_${range.endDate}`
      await downloadPayslipPng({
        crew: r.crew,
        isHause: r.isCafe,
        periodLabel: range.label,
        fileSuffix: suffix,
        crewAtt: r.crewAtt,
        shifts: r.shifts,
        totalBase: r.baseTotal,
        totalLate: r.totalLate,
        totalPenalty: r.penaltyTotal,
        totalBonus: r.bonusTotal,
        net: r.netPay,
      })
      showToast('ok', `Slip gaji ${r.crew.nama} terunduh`)
    } catch (err: any) {
      showToast('err', `Gagal download slip: ${err?.message || 'Error'}`)
    } finally {
      setBusyActionKey(null)
      setDownloadStatus('')
    }
  }

  const handleDownloadShiftRecap = async (r: (typeof rows)[number]) => {
    const key = `recap-${r.crew.id}`
    if (busyActionKey) return
    setBusyActionKey(key)
    setDownloadStatus('Render…')
    try {
      const suffix = `${range.startDate}_${range.endDate}`
      const res = await downloadShiftRecapVideo({
        crew: r.crew,
        crewAtt: r.crewAtt,
        fileSuffix: suffix,
        onProgress: (msg) => setDownloadStatus(msg),
      })
      if (res.photoCount === 0) {
        showToast('err', `Belum ada foto absensi ${r.crew.nama} di periode ini.`)
      } else {
        showToast('ok', `Shift Recap ${r.crew.nama} (${res.photoCount} foto) terunduh`)
      }
    } catch (err: any) {
      showToast('err', `Gagal render Shift Recap: ${err?.message || 'Error'}`)
    } finally {
      setBusyActionKey(null)
      setDownloadStatus('')
    }
  }

  // ── Bonus / Fee Handlers ──
  const openBonusModal = (crewId?: string) => {
    if (crewId) setBonusCrewId(crewId)
    else if (!bonusCrewId && crews.length > 0) {
      setBonusCrewId((crews.find((c) => c.is_active) || crews[0]).id)
    }
    setBonusPreset(FEE_PRESETS[0])
    setBonusCustomLabel('')
    setBonusAmountInput('')
    setBonusDate(getWibToday())
    setShowBonusModal(true)
  }

  const handleSaveBonusFee = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bonusCrewId) return
    const amount = parseInt(bonusAmountInput.replace(/\D/g, ''), 10)
    if (!amount || amount <= 0) {
      showToast('err', 'Masukkan nominal bonus/fee yang valid.')
      return
    }
    const rawLabel = bonusCustomLabel.trim() || bonusPreset
    const shiftType = rawLabel.toLowerCase().startsWith('fee ') ? rawLabel : `Fee ${rawLabel}`

    setSavingBonus(true)
    try {
      const iso = `${bonusDate}T12:00:00+07:00`
      const { error } = await (supabase.from('attendance') as any).insert({
        crew_id: bonusCrewId,
        clock_in: iso,
        clock_out: iso,
        shift_type: shiftType,
        base_rate: 0,
        late_minutes: 0,
        penalty_amount: 0,
        bonus_amount: amount,
        photo_in_url: null,
        status: 'COMPLETED',
      })
      if (error) throw new Error(error.message)
      const crewName = crewMap.get(bonusCrewId)?.nama || 'Kru'
      setShowBonusModal(false)
      showToast('ok', `${shiftType} (${fmtRp(amount)}) ditambahkan untuk ${crewName}`)
      await loadData()
    } catch (err: any) {
      showToast('err', `Gagal menyimpan bonus/fee: ${err?.message || 'Error'}`)
    } finally {
      setSavingBonus(false)
    }
  }

  const handleDeleteFeeEntry = async (entry: Attendance) => {
    if (!window.confirm(`Hapus ${entry.shift_type} (${fmtRp(Number(entry.bonus_amount || 0))})?`)) return
    try {
      const { error } = await (supabase.from('attendance') as any).delete().eq('id', entry.id)
      if (error) throw new Error(error.message)
      setAttendances((prev) => prev.filter((a) => a.id !== entry.id))
      showToast('ok', 'Catatan bonus/fee dihapus')
    } catch (err: any) {
      showToast('err', `Gagal menghapus: ${err?.message || 'Error'}`)
    }
  }

  // ── Late Penalty Waive / Reduce Handlers ──
  const openPenaltyModal = (crew: Crew, crewAtt: Attendance[]) => {
    const edits: Record<string, string> = {}
    crewAtt.forEach((a) => {
      if ((a.late_minutes || 0) > 0 || Number(a.penalty_amount || 0) > 0) {
        edits[a.id] = String(Math.round(Number(a.penalty_amount || 0)))
      }
    })
    setPenaltyEdits(edits)
    setPenaltyModalCrew(crew)
  }

  const handleSaveSinglePenalty = async (att: Attendance) => {
    const raw = penaltyEdits[att.id] ?? '0'
    const nextPenalty = Math.max(0, parseInt(raw.replace(/\D/g, ''), 10) || 0)
    const nextLate = nextPenalty === 0 ? 0 : att.late_minutes
    setSavingPenaltyId(att.id)
    try {
      const { error } = await (supabase.from('attendance') as any)
        .update({ penalty_amount: nextPenalty, late_minutes: nextLate })
        .eq('id', att.id)
      if (error) throw new Error(error.message)
      setAttendances((prev) =>
        prev.map((a) =>
          a.id === att.id ? { ...a, penalty_amount: nextPenalty, late_minutes: nextLate } : a
        )
      )
      showToast('ok', `Potongan telat diperbarui menjadi ${fmtRp(nextPenalty)}`)
    } catch (err: any) {
      showToast('err', `Gagal update potongan: ${err?.message || 'Error'}`)
    } finally {
      setSavingPenaltyId(null)
    }
  }

  const handleWaiveSinglePenalty = async (att: Attendance) => {
    setSavingPenaltyId(att.id)
    try {
      const { error } = await (supabase.from('attendance') as any)
        .update({ late_minutes: 0, penalty_amount: 0 })
        .eq('id', att.id)
      if (error) throw new Error(error.message)
      setAttendances((prev) =>
        prev.map((a) => (a.id === att.id ? { ...a, late_minutes: 0, penalty_amount: 0 } : a))
      )
      setPenaltyEdits((prev) => ({ ...prev, [att.id]: '0' }))
      showToast('ok', 'Hitungan telat & potongan shift dihapus (Rp 0)')
    } catch (err: any) {
      showToast('err', `Gagal menghapus potongan: ${err?.message || 'Error'}`)
    } finally {
      setSavingPenaltyId(null)
    }
  }

  const handleWaiveAllCrewPenalties = async (crew: Crew, lateEntries: Attendance[]) => {
    if (lateEntries.length === 0) return
    if (!window.confirm(`Hapus semua hitungan telat & potongan ${crew.nama} (${lateEntries.length} shift) di periode ini?`)) {
      return
    }
    const ids = lateEntries.map((a) => a.id)
    setSavingPenaltyId('all')
    try {
      const { error } = await (supabase.from('attendance') as any)
        .update({ late_minutes: 0, penalty_amount: 0 })
        .in('id', ids)
      if (error) throw new Error(error.message)
      const idSet = new Set(ids)
      setAttendances((prev) =>
        prev.map((a) => (idSet.has(a.id) ? { ...a, late_minutes: 0, penalty_amount: 0 } : a))
      )
      setPenaltyModalCrew(null)
      showToast('ok', `Semua potongan telat ${crew.nama} dihapus`)
    } catch (err: any) {
      showToast('err', `Gagal menghapus semua potongan: ${err?.message || 'Error'}`)
    } finally {
      setSavingPenaltyId(null)
    }
  }

  // ── Roster Handlers ──
  const handleAddCrew = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = newCrewName.trim()
    if (!cleanName) return
    setSavingCrewId('new')
    try {
      const { data, error } = await (supabase.from('crew') as any)
        .insert({
          nama: cleanName,
          role: newCrewRole,
          status_gaji: newCrewStatusGaji,
          is_active: true,
        })
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      setCrews((prev) => [...prev, data as Crew].sort((a, b) => a.nama.localeCompare(b.nama)))
      setNewCrewName('')
      setShowAddCrew(false)
      showToast('ok', `Kru ${cleanName} berhasil ditambahkan`)
    } catch (err: any) {
      showToast('err', `Gagal tambah kru: ${err?.message || 'Error'}`)
    } finally {
      setSavingCrewId(null)
    }
  }

  const handleUpdateCrewField = async (
    crew: Crew,
    patch: Partial<Pick<Crew, 'role' | 'status_gaji' | 'is_active'>>
  ) => {
    setSavingCrewId(crew.id)
    try {
      const { error } = await (supabase.from('crew') as any).update(patch).eq('id', crew.id)
      if (error) throw new Error(error.message)
      setCrews((prev) => prev.map((c) => (c.id === crew.id ? { ...c, ...patch } : c)))
      showToast('ok', `Data ${crew.nama} diperbarui`)
    } catch (err: any) {
      showToast('err', `Gagal update kru: ${err?.message || 'Error'}`)
    } finally {
      setSavingCrewId(null)
    }
  }

  // ── Rules Handlers ──
  const updateRule = (field: keyof CrewSalaryRules, raw: string) => {
    const num = parseInt(raw.replace(/\D/g, ''), 10)
    setRules((prev) => ({ ...prev, [field]: Number.isNaN(num) ? 0 : num }))
    setRulesDirty(true)
  }

  const handleCoordInput = (axis: 'lat' | 'lng', raw: string) => {
    const cleaned = raw.replace(',', '.')
    if (axis === 'lat') setGpsLatInput(cleaned)
    else setGpsLngInput(cleaned)
    const trimmed = cleaned.trim()
    const parsed = trimmed === '' ? null : Number(trimmed)
    const valid =
      parsed === null
        ? null
        : Number.isFinite(parsed) &&
          (axis === 'lat' ? parsed >= -90 && parsed <= 90 : parsed >= -180 && parsed <= 180)
        ? Math.round(parsed * 1_000_000) / 1_000_000
        : null
    setRules((prev) => ({
      ...prev,
      ...(axis === 'lat' ? { gpsLatitude: valid } : { gpsLongitude: valid }),
    }))
    setRulesDirty(true)
  }

  const handleDetectCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('err', 'Browser/perangkat ini tidak mendukung GPS.')
      return
    }
    setLocatingGps(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000
        const lng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000
        setGpsLatInput(String(lat))
        setGpsLngInput(String(lng))
        setRules((prev) => ({ ...prev, gpsLatitude: lat, gpsLongitude: lng }))
        setRulesDirty(true)
        setLocatingGps(false)
        showToast('ok', `Koordinat lokasi terdeteksi (${lat}, ${lng}). Klik Simpan & Sinkron.`)
      },
      (err) => {
        setLocatingGps(false)
        showToast('err', err.code === 1 ? 'Izin lokasi GPS ditolak.' : 'Gagal mendeteksi lokasi GPS.')
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    )
  }

  const handleSaveRules = async () => {
    setSavingRules(true)
    const res = await saveCrewRulesToDb(rules)
    setSavingRules(false)
    if (res.ok) {
      setRulesDirty(false)
      showToast('ok', 'Aturan gaji & GPS tersimpan & sinkron ke POS Studio + Méra Hause')
    } else {
      showToast('err', `Gagal sinkron aturan: ${res.error || 'Error'}`)
    }
  }

  const handleResetRules = async () => {
    setSavingRules(true)
    const res = await resetCrewRulesInDb()
    setSavingRules(false)
    setRules(res.rules)
    setGpsLatInput(res.rules.gpsLatitude !== null ? String(res.rules.gpsLatitude) : '')
    setGpsLngInput(res.rules.gpsLongitude !== null ? String(res.rules.gpsLongitude) : '')
    setRulesDirty(false)
    if (res.ok) {
      showToast('ok', 'Aturan gaji dikembalikan ke default & disinkronkan')
    } else {
      showToast('err', `Gagal reset di server: ${res.error || 'Error'}`)
    }
  }

  const previewBonusPerCrew = useMemo(() => {
    const sampleOmset = Math.max(rules.bonusTargetOmset + 500_000, 1_500_000)
    if (sampleOmset < rules.bonusTargetOmset) return 0
    const step = Math.max(1_000, rules.bonusStepOmset)
    const total =
      rules.bonusBaseAmount + Math.floor((sampleOmset - rules.bonusTargetOmset) / step) * rules.bonusStepAmount
    return Math.floor(total / 2)
  }, [rules])

  return (
    <div>
      {/* ONE clean 4-column top switcher (no double-nested sub-tabs) */}
      <div className="owner-crew-nav-wrap">
        <div className="owner-segmented owner-crew-nav">
          <button
            type="button"
            className={`owner-seg-btn ${section === 'payroll' ? 'active' : ''}`}
            onClick={() => setSection('payroll')}
          >
            <Wallet size={13} />
            <span>Payroll</span>
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${section === 'absensi' ? 'active' : ''}`}
            onClick={() => setSection('absensi')}
          >
            <Clock3 size={13} />
            <span>Absensi</span>
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${section === 'roster' ? 'active' : ''}`}
            onClick={() => setSection('roster')}
          >
            <Users size={13} />
            <span>Kru</span>
          </button>
          <button
            type="button"
            className={`owner-seg-btn ${section === 'rules' ? 'active' : ''}`}
            onClick={() => setSection('rules')}
          >
            <Sliders size={13} />
            <span>Aturan</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 12,
            fontSize: 12.5,
            fontWeight: 600,
            background: toast.type === 'ok' ? 'var(--mera-success-bg)' : 'var(--mera-error-bg)',
            color: toast.type === 'ok' ? 'var(--mera-success)' : 'var(--mera-error)',
          }}
        >
          {toast.text}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* 1. PAYROLL (Minimalist Hero + Per-Crew Cards)       */}
      {/* ═══════════════════════════════════════════════════ */}
      {section === 'payroll' && (
        <>
          {/* Compact 1-Row Filter + Action Toolbar */}
          <div className="owner-crew-toolbar">
            <div className="owner-crew-filters">
              <select
                className="owner-select"
                value={period}
                onChange={(e) => setPeriod(e.target.value as PayrollPeriodKey)}
                aria-label="Pilih periode payroll"
              >
                <option value="current_cycle">Siklus Berjalan (26–25)</option>
                <option value="prev_cycle">Siklus Lalu</option>
                <option value="this_month">Bulan Ini</option>
              </select>

              <select
                className="owner-select"
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value as TeamFilterKey)}
                aria-label="Filter tim"
              >
                <option value="all">Semua Tim</option>
                <option value="studio">Méra Studio</option>
                <option value="hause">Méra Hause</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="owner-btn-primary"
                style={{ padding: '8px 13px', fontSize: 12.5 }}
                onClick={() => openBonusModal()}
              >
                <Gift size={14} />
                <span>Input Bonus / Fee</span>
              </button>
              <button
                type="button"
                className="owner-icon-btn"
                style={{ padding: '8px 9px' }}
                onClick={loadData}
                disabled={loading}
                title="Refresh data"
              >
                <RefreshCw size={14} className={loading ? 'spin' : undefined} />
              </button>
            </div>
          </div>

          {/* Single Clean Summary Hero Card */}
          <div className="owner-payroll-hero">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,0.78)' }}>
                Total Estimasi Payroll · {range.label}
              </span>
              <Wallet size={17} style={{ opacity: 0.85 }} />
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
              {fmtRp(totals.net)}
            </div>
            <div className="owner-payroll-hero-stats">
              <span><strong>{rows.length}</strong> kru · <strong>{totals.shifts}</strong> shift</span>
              <span>Bonus &amp; Fee: <strong>+{fmtRp(totals.bonus)}</strong></span>
              <span>Potongan Telat: <strong>-{fmtRp(totals.penalty)}</strong></span>
            </div>
          </div>

          {/* Per-Crew Cards Grid */}
          {rows.length === 0 ? (
            <div className="owner-card" style={{ textAlign: 'center', padding: 28, color: 'var(--mera-text-secondary)', fontSize: 13 }}>
              Belum ada data absensi di periode ini.
            </div>
          ) : (
            <div className="owner-crew-cards-grid">
              {rows.map((r) => {
                const slipBusy = busyActionKey === `slip-${r.crew.id}`
                const recapBusy = busyActionKey === `recap-${r.crew.id}`
                return (
                  <div key={r.crew.id} className="owner-crew-card">
                    {/* Header: Name + Badges + Net Pay */}
                    <div className="owner-crew-card-top" onClick={() => setSelectedCrew(r.crew)}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 15, fontWeight: 700 }}>{r.crew.nama}</span>
                          <ChevronRight size={14} style={{ color: 'var(--mera-text-tertiary)' }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                          <span className={`owner-pill ${r.isCafe ? 'hause' : 'studio'}`}>
                            {r.isCafe ? <Coffee size={10} /> : <Camera size={10} />}
                            {r.isCafe ? 'Hause' : 'Studio'}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>
                            {r.crew.role} · {r.crew.status_gaji}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                          {fmtRp(r.netPay)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                          {r.shifts} shift
                          {r.lateShifts > 0 && (
                            <span style={{ color: 'var(--mera-error)', marginLeft: 4 }}>
                              ({r.lateShifts} telat)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Breakdown Strip */}
                    <div className="owner-crew-card-meta" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px' }}>
                        <span>Base: <strong style={{ color: 'var(--mera-text-primary)' }}>{fmtRp(r.baseTotal)}</strong></span>
                        <span>
                          Bonus:{' '}
                          <strong style={{ color: r.bonusTotal > 0 ? 'var(--mera-success)' : 'var(--mera-text-tertiary)' }}>
                            {r.bonusTotal > 0 ? `+${fmtRp(r.bonusTotal)}` : '—'}
                          </strong>
                        </span>
                        <span>
                          Potongan:{' '}
                          <strong style={{ color: r.penaltyTotal > 0 ? 'var(--mera-error)' : 'var(--mera-text-tertiary)' }}>
                            {r.penaltyTotal > 0 ? `-${fmtRp(r.penaltyTotal)}` : '—'}
                          </strong>
                        </span>
                      </div>
                      {(r.penaltyTotal > 0 || r.totalLate > 0) && (
                        <button
                          type="button"
                          className="owner-pill danger"
                          style={{ border: 'none', cursor: 'pointer', padding: '3px 9px' }}
                          onClick={() => openPenaltyModal(r.crew, r.crewAtt)}
                          title={`Kurangi atau hapus potongan telat ${r.crew.nama}`}
                        >
                          Atur Telat
                        </button>
                      )}
                    </div>

                    {/* 3 Equal Thumb-Friendly Action Buttons */}
                    <div className="owner-crew-card-actions">
                      <button
                        type="button"
                        className="owner-icon-btn"
                        onClick={() => openBonusModal(r.crew.id)}
                      >
                        <Plus size={13} />
                        <span>Bonus</span>
                      </button>

                      <button
                        type="button"
                        className="owner-icon-btn"
                        disabled={busyActionKey !== null}
                        onClick={() => void handleDownloadSlip(r)}
                      >
                        {slipBusy ? <Loader2 size={13} className="spin" /> : <FileText size={13} />}
                        <span>{slipBusy ? downloadStatus : 'Slip Gaji'}</span>
                      </button>

                      <button
                        type="button"
                        className="owner-btn-primary"
                        disabled={busyActionKey !== null}
                        onClick={() => void handleDownloadShiftRecap(r)}
                      >
                        {recapBusy ? <Loader2 size={13} className="spin" /> : <Film size={13} />}
                        <span>{recapBusy ? downloadStatus : 'Shift Recap'}</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Manual Bonus & Fee History */}
          {feeEntries.length > 0 && (
            <div className="owner-card">
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <Gift size={15} /> Riwayat Bonus &amp; Fee ({feeEntries.length})
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>{range.label}</span>
              </div>
              <div>
                {feeEntries.map((fe) => {
                  const c = crewMap.get(fe.crew_id)
                  return (
                    <div key={fe.id} className="owner-feed-item">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {c?.nama || 'Kru'} · {fe.shift_type}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                          {fmtWibShortDate(fe.clock_in.slice(0, 10))}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--mera-success)', fontVariantNumeric: 'tabular-nums' }}>
                          +{fmtRp(Number(fe.bonus_amount || 0))}
                        </span>
                        <button
                          type="button"
                          className="owner-icon-btn danger"
                          style={{ padding: 6 }}
                          title="Hapus"
                          onClick={() => void handleDeleteFeeEntry(fe)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* 2. PAPAN ABSENSI LIVE                               */}
      {/* ═══════════════════════════════════════════════════ */}
      {section === 'absensi' && (
        <AttendanceBoard isOwnerView onLogout={onLogout} defaultTeamFilter="all" />
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* 3. DAFTAR KRU (Clean List Cards)                    */}
      {/* ═══════════════════════════════════════════════════ */}
      {section === 'roster' && (
        <div className="owner-card">
          <div className="owner-section-head">
            <div className="owner-section-title">
              <Users size={15} /> Daftar Kru ({crews.length})
            </div>
            <button
              type="button"
              className="owner-btn-primary"
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={() => setShowAddCrew((v) => !v)}
            >
              {showAddCrew ? <X size={13} /> : <UserPlus size={13} />}
              <span>{showAddCrew ? 'Tutup' : 'Tambah Kru'}</span>
            </button>
          </div>

          {showAddCrew && (
            <form
              onSubmit={handleAddCrew}
              style={{
                padding: 14,
                borderRadius: 13,
                background: 'var(--mera-surface-raised)',
                border: '1px solid var(--mera-border)',
                marginBottom: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 10,
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                  Nama Kru
                </label>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Contoh: Dinda"
                  value={newCrewName}
                  onChange={(e) => setNewCrewName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                  Tim / Role
                </label>
                <select
                  className="owner-select"
                  value={newCrewRole}
                  onChange={(e) => setNewCrewRole(e.target.value as CrewRole)}
                >
                  <option value="Crew">Studio (Crew)</option>
                  <option value="Cafe">Méra Hause (Cafe)</option>
                  <option value="Intern">Intern</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--mera-text-secondary)', marginBottom: 4 }}>
                  Status Gaji
                </label>
                <select
                  className="owner-select"
                  value={newCrewStatusGaji}
                  onChange={(e) => setNewCrewStatusGaji(e.target.value as StatusGaji)}
                >
                  <option value="PRO">PRO</option>
                  <option value="INTERN">INTERN</option>
                </select>
              </div>
              <button
                type="submit"
                className="owner-btn-primary"
                disabled={savingCrewId === 'new' || !newCrewName.trim()}
                style={{ height: 39 }}
              >
                <Check size={14} />
                <span>{savingCrewId === 'new' ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </form>
          )}

          <div>
            {crews.map((c) => {
              const cafe = isCafeCrew(c)
              const busy = savingCrewId === c.id
              return (
                <div key={c.id} className="owner-roster-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 140 }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{c.nama}</span>
                    <span className={`owner-pill ${cafe ? 'hause' : 'studio'}`}>
                      {cafe ? 'Hause' : 'Studio'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <select
                      className="owner-select"
                      style={{ width: 'auto', padding: '6px 9px', fontSize: 12 }}
                      disabled={busy}
                      value={c.role}
                      onChange={(e) =>
                        void handleUpdateCrewField(c, { role: e.target.value as CrewRole })
                      }
                    >
                      <option value="Crew">Crew</option>
                      <option value="Cafe">Cafe</option>
                      <option value="Intern">Intern</option>
                      <option value="Admin">Admin</option>
                    </select>

                    <select
                      className="owner-select"
                      style={{ width: 'auto', padding: '6px 9px', fontSize: 12 }}
                      disabled={busy}
                      value={c.status_gaji}
                      onChange={(e) =>
                        void handleUpdateCrewField(c, { status_gaji: e.target.value as StatusGaji })
                      }
                    >
                      <option value="PRO">PRO</option>
                      <option value="INTERN">INTERN</option>
                    </select>

                    <button
                      type="button"
                      className={`owner-pill ${c.is_active ? 'success' : 'danger'}`}
                      style={{ border: 'none', cursor: 'pointer', padding: '6px 11px' }}
                      disabled={busy}
                      onClick={() => void handleUpdateCrewField(c, { is_active: !c.is_active })}
                    >
                      {c.is_active ? (
                        <>
                          <Check size={11} /> Aktif
                        </>
                      ) : (
                        'Nonaktif'
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* 4. ATURAN GAJI & FEE (iOS Grouped Settings Style)   */}
      {/* ═══════════════════════════════════════════════════ */}
      {section === 'rules' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="owner-grid-2" style={{ marginBottom: 0 }}>
            <div className="owner-card">
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <Camera size={15} /> Base Gaji Méra Studio
                </div>
                <span className="owner-pill studio">Rp / Shift</span>
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Weekday Full Time</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Sen–Kam · 11.30–21.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.studioWeekdayFull}
                  onChange={(e) => updateRule('studioWeekdayFull', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Weekend Shift 1</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Jum–Min · 08.30–15.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.studioWeekendShift1}
                  onChange={(e) => updateRule('studioWeekendShift1', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Weekend Shift 2</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Jum–Min · 14.30–21.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.studioWeekendShift2}
                  onChange={(e) => updateRule('studioWeekendShift2', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Weekend Full Time / Solo</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Jum–Min · 08.30–21.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.studioWeekendFull}
                  onChange={(e) => updateRule('studioWeekendFull', e.target.value)}
                />
              </div>
            </div>

            <div className="owner-card">
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <Coffee size={15} /> Base Gaji Méra Hause
                </div>
                <span className="owner-pill hause">Rp / Shift</span>
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Shift 1</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>11.00–20.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseShift1}
                  onChange={(e) => updateRule('hauseShift1', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Shift 2</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>15.00–23.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseShift2}
                  onChange={(e) => updateRule('hauseShift2', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Full Time / Solo Shift</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>11.00–23.00</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseFullTime}
                  onChange={(e) => updateRule('hauseFullTime', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Bonus Tembus Target (Flat)</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Tidak berlaku kelipatan</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseBonusFlatAmount}
                  onChange={(e) => updateRule('hauseBonusFlatAmount', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Target Omzet Weekday</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Senin – Jumat</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseBonusWeekdayTarget}
                  onChange={(e) => updateRule('hauseBonusWeekdayTarget', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Target Omzet Weekend</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Sabtu – Minggu</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.hauseBonusWeekendTarget}
                  onChange={(e) => updateRule('hauseBonusWeekendTarget', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="owner-grid-2" style={{ marginBottom: 0 }}>
            <div className="owner-card">
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <AlertTriangle size={15} /> Aturan Keterlambatan
                </div>
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Toleransi Telat</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Dalam menit</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.graceMinutes}
                  onChange={(e) => updateRule('graceMinutes', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Potongan / 10 Menit</div>
                  <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Bypass otomatis untuk Intern</div>
                </div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.penaltyPer10Min}
                  onChange={(e) => updateRule('penaltyPer10Min', e.target.value)}
                />
              </div>
            </div>

            <div className="owner-card">
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <Award size={15} /> Rumus Bonus Omzet Harian
                </div>
              </div>

              <div className="owner-rule-row">
                <div style={{ fontWeight: 600, fontSize: 13 }}>Target Omzet Minimal</div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.bonusTargetOmset}
                  onChange={(e) => updateRule('bonusTargetOmset', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div style={{ fontWeight: 600, fontSize: 13 }}>Bonus Dasar</div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.bonusBaseAmount}
                  onChange={(e) => updateRule('bonusBaseAmount', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div style={{ fontWeight: 600, fontSize: 13 }}>Kelipatan Kelebihan Omzet</div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.bonusStepOmset}
                  onChange={(e) => updateRule('bonusStepOmset', e.target.value)}
                />
              </div>

              <div className="owner-rule-row">
                <div style={{ fontWeight: 600, fontSize: 13 }}>Tambahan per Kelipatan</div>
                <input
                  type="number"
                  className="owner-input"
                  value={rules.bonusStepAmount}
                  onChange={(e) => updateRule('bonusStepAmount', e.target.value)}
                />
              </div>

              <div
                style={{
                  marginTop: 12,
                  padding: '9px 11px',
                  borderRadius: 10,
                  background: 'var(--mera-surface-raised)',
                  border: '1px solid var(--mera-border)',
                  fontSize: 12,
                  color: 'var(--mera-text-secondary)',
                }}
              >
                Simulasi: Omzet <strong>{fmtRp(Math.max(rules.bonusTargetOmset + 500_000, 1_500_000))}</strong> (2 kru PRO) →{' '}
                <strong style={{ color: 'var(--mera-success)' }}>{fmtRp(previewBonusPerCrew)} / kru</strong>
              </div>
            </div>
          </div>

          {/* GPS Geofence Card */}
          <div className="owner-card">
            <div className="owner-section-head">
              <div className="owner-section-title">
                <MapPin size={15} /> Lokasi GPS Absensi (Radius 1 km)
              </div>
              <button
                type="button"
                className={`owner-pill ${rules.gpsEnabled ? 'success' : 'danger'}`}
                style={{ border: 'none', cursor: 'pointer', padding: '5px 11px' }}
                onClick={() => {
                  setRules((prev) => ({ ...prev, gpsEnabled: !prev.gpsEnabled }))
                  setRulesDirty(true)
                }}
              >
                {rules.gpsEnabled ? 'GPS Aktif' : 'GPS Nonaktif'}
              </button>
            </div>

            <div className="owner-rule-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Nama Lokasi</div>
                <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Ditampilkan saat kru verifikasi lokasi</div>
              </div>
              <input
                type="text"
                className="owner-input"
                style={{ maxWidth: 240 }}
                value={rules.gpsLocationName}
                onChange={(e) => {
                  setRules((prev) => ({ ...prev, gpsLocationName: e.target.value }))
                  setRulesDirty(true)
                }}
                placeholder="Méra SelfStudio & Méra Hause"
              />
            </div>

            <div className="owner-rule-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Radius Maksimal Absen (meter)</div>
                <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>
                  Default 1000 m (1 km) — kru di luar radius tidak bisa Clock In/Out
                </div>
              </div>
              <input
                type="number"
                className="owner-input"
                value={rules.gpsMaxRadiusMeters}
                onChange={(e) => updateRule('gpsMaxRadiusMeters', e.target.value)}
              />
            </div>

            <div className="owner-rule-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Latitude</div>
                <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Contoh: -7.472600</div>
              </div>
              <input
                type="text"
                inputMode="decimal"
                className="owner-input"
                placeholder="-7.472600"
                value={gpsLatInput}
                onChange={(e) => handleCoordInput('lat', e.target.value)}
              />
            </div>

            <div className="owner-rule-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Longitude</div>
                <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)' }}>Contoh: 112.438100</div>
              </div>
              <input
                type="text"
                inputMode="decimal"
                className="owner-input"
                placeholder="112.438100"
                value={gpsLngInput}
                onChange={(e) => handleCoordInput('lng', e.target.value)}
              />
            </div>

            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="owner-icon-btn"
                disabled={locatingGps}
                onClick={handleDetectCurrentGps}
              >
                {locatingGps ? <Loader2 size={13} className="spin" /> : <Navigation size={13} />}
                <span>{locatingGps ? 'Mendeteksi GPS...' : 'Ambil Lokasi Saat Ini'}</span>
              </button>

              {rules.gpsLatitude !== null && rules.gpsLongitude !== null ? (
                <a
                  href={`https://www.google.com/maps?q=${rules.gpsLatitude},${rules.gpsLongitude}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 12, fontWeight: 600, color: 'var(--mera-accent-bright)', textDecoration: 'none' }}
                >
                  Cek Pin di Google Maps ↗
                </a>
              ) : (
                <span style={{ fontSize: 11.5, color: 'var(--mera-warning)' }}>
                  Klik &quot;Ambil Lokasi Saat Ini&quot; saat berada di studio untuk mengaktifkan batas 1 km.
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="owner-icon-btn" onClick={() => void handleResetRules()} disabled={savingRules}>
              <RotateCcw size={14} />
              <span>Reset Default</span>
            </button>
            <button
              type="button"
              className="owner-btn-primary"
              onClick={() => void handleSaveRules()}
              disabled={!rulesDirty || savingRules}
            >
              <Save size={14} />
              <span>{savingRules ? 'Menyimpan...' : 'Simpan & Sinkron'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* MODAL: INPUT BONUS / FEE                            */}
      {/* ═══════════════════════════════════════════════════ */}
      {showBonusModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.62)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000,
          }}
          onClick={() => setShowBonusModal(false)}
        >
          <div
            className="owner-card"
            style={{ width: '100%', maxWidth: 440, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="owner-section-head">
              <div className="owner-section-title">
                <Gift size={16} /> Input Bonus / Fee Kru
              </div>
              <button
                type="button"
                className="owner-icon-btn"
                style={{ padding: 6 }}
                onClick={() => setShowBonusModal(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveBonusFee} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Pilih Kru
                </label>
                <select
                  className="owner-select"
                  value={bonusCrewId}
                  onChange={(e) => setBonusCrewId(e.target.value)}
                  required
                >
                  {crews.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nama} ({isCafeCrew(c) ? 'Méra Hause' : 'Studio'} · {c.status_gaji})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Jenis Fee / Bonus
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {FEE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="owner-icon-btn"
                      style={{
                        padding: '5px 10px',
                        fontSize: 11.5,
                        background:
                          bonusPreset === preset && !bonusCustomLabel
                            ? 'var(--mera-accent-light)'
                            : undefined,
                        borderColor:
                          bonusPreset === preset && !bonusCustomLabel
                            ? 'var(--mera-accent-bright)'
                            : undefined,
                        color:
                          bonusPreset === preset && !bonusCustomLabel
                            ? 'var(--mera-text-primary)'
                            : undefined,
                      }}
                      onClick={() => {
                        setBonusPreset(preset)
                        setBonusCustomLabel('')
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="owner-input"
                  placeholder="Atau tulis keterangan khusus (opsional)..."
                  value={bonusCustomLabel}
                  onChange={(e) => setBonusCustomLabel(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    className="owner-input"
                    placeholder="Contoh: 50000"
                    value={bonusAmountInput}
                    onChange={(e) => setBonusAmountInput(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Tanggal
                  </label>
                  <input
                    type="date"
                    className="owner-input"
                    value={bonusDate}
                    onChange={(e) => setBonusDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="owner-icon-btn"
                  onClick={() => setShowBonusModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="owner-btn-primary" disabled={savingBonus}>
                  <Check size={14} />
                  <span>{savingBonus ? 'Menyimpan...' : 'Simpan Bonus / Fee'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════ */}
      {/* MODAL: ATUR / HAPUS POTONGAN TELAT PER KRU          */}
      {/* ═══════════════════════════════════════════════════ */}
      {penaltyModalCrew && (() => {
        const lateEntries = attendances.filter(
          (a) =>
            a.crew_id === penaltyModalCrew.id &&
            !isFeeEntry(a) &&
            ((a.late_minutes || 0) > 0 || Number(a.penalty_amount || 0) > 0)
        )
        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.62)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              zIndex: 1000,
            }}
            onClick={() => setPenaltyModalCrew(null)}
          >
            <div
              className="owner-card"
              style={{ width: '100%', maxWidth: 480, maxHeight: '85dvh', overflowY: 'auto', padding: 20 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="owner-section-head">
                <div className="owner-section-title">
                  <AlertTriangle size={16} style={{ color: 'var(--mera-error)' }} />
                  Atur Potongan Telat — {penaltyModalCrew.nama}
                </div>
                <button
                  type="button"
                  className="owner-icon-btn"
                  style={{ padding: 6 }}
                  onClick={() => setPenaltyModalCrew(null)}
                >
                  <X size={15} />
                </button>
              </div>

              {lateEntries.length === 0 ? (
                <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--mera-text-secondary)', fontSize: 13 }}>
                  Tidak ada catatan telat atau potongan untuk {penaltyModalCrew.nama} di periode ini.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {lateEntries.map((att) => {
                    const busy = savingPenaltyId === att.id || savingPenaltyId === 'all'
                    const curVal = penaltyEdits[att.id] ?? String(Math.round(Number(att.penalty_amount || 0)))
                    const isDirty = Number(curVal || 0) !== Number(att.penalty_amount || 0)
                    return (
                      <div key={att.id} className="owner-approval-card">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 13 }}>
                              {fmtWibShortDate(att.clock_in.slice(0, 10))} · {att.shift_type}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--mera-text-secondary)', marginTop: 2 }}>
                              Clock-in{' '}
                              {new Date(att.clock_in).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone: 'Asia/Jakarta',
                              })}{' '}
                              · Telat <strong style={{ color: 'var(--mera-error)' }}>{att.late_minutes} menit</strong>
                            </div>
                          </div>
                          <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--mera-error)', fontVariantNumeric: 'tabular-nums' }}>
                            -{fmtRp(Number(att.penalty_amount || 0))}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            className="owner-input"
                            style={{ flex: 1, minWidth: 120, padding: '7px 10px', fontSize: 12.5 }}
                            value={curVal}
                            disabled={busy}
                            onChange={(e) =>
                              setPenaltyEdits((prev) => ({ ...prev, [att.id]: e.target.value }))
                            }
                            placeholder="Potongan (Rp)"
                          />
                          {isDirty && (
                            <button
                              type="button"
                              className="owner-btn-primary"
                              style={{ padding: '7px 11px', fontSize: 12 }}
                              disabled={busy}
                              onClick={() => void handleSaveSinglePenalty(att)}
                            >
                              <Save size={12} />
                              <span>Simpan</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="owner-btn-reject"
                            style={{ padding: '7px 11px', fontSize: 12 }}
                            disabled={busy}
                            onClick={() => void handleWaiveSinglePenalty(att)}
                          >
                            <Trash2 size={12} />
                            <span>Hapus Telat (Rp 0)</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}

                  {lateEntries.length > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                      <button
                        type="button"
                        className="owner-btn-reject"
                        disabled={savingPenaltyId !== null}
                        onClick={() => void handleWaiveAllCrewPenalties(penaltyModalCrew, lateEntries)}
                      >
                        <Trash2 size={13} />
                        <span>Hapus Semua Potongan ({lateEntries.length} shift)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {selectedCrew && (
        <CrewAttendanceDetailModal
          crew={selectedCrew}
          allCrews={crews}
          onSelectCrew={(c) => setSelectedCrew(c)}
          currentPeriodAtt={attendances}
          periodLabel={range.label}
          onClose={() => setSelectedCrew(null)}
        />
      )}
    </div>
  )
}
