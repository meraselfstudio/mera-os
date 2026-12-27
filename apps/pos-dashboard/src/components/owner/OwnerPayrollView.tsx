import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Award,
  Camera,
  ChevronRight,
  Clock3,
  Coffee,
  Download,
  Film,
  Loader2,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react'
import { createPOSClient } from '@mera/supabase'
import type { Attendance, Crew } from '@mera/supabase'
import { isCafeCrew } from '../AttendanceBoard'
import CrewAttendanceDetailModal from '../CrewAttendanceDetailModal'
import { fmtRp, fmtWibShortDate } from './ownerUtils'
import { downloadPayslipPng, isFeeEntry } from './payslipGenerator'
import { downloadShiftRecapVideo } from './shiftRecapVideoGenerator'

const supabase = createPOSClient()

type PayrollPeriodKey = 'current_cycle' | 'prev_cycle' | 'this_month'
type TeamFilterKey = 'all' | 'studio' | 'hause'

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

  // Current cycle: 26th -> 25th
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

export const OwnerPayrollView: React.FC = () => {
  const [period, setPeriod] = useState<PayrollPeriodKey>('current_cycle')
  const [teamFilter, setTeamFilter] = useState<TeamFilterKey>('all')
  const [loading, setLoading] = useState(true)
  const [crews, setCrews] = useState<Crew[]>([])
  const [attendances, setAttendances] = useState<Attendance[]>([])
  const [selectedCrew, setSelectedCrew] = useState<Crew | null>(null)
  const [downloadingCrewId, setDownloadingCrewId] = useState<string | null>(null)
  const [downloadStatus, setDownloadStatus] = useState<string>('')

  const range = useMemo(() => getPayrollRange(period), [period])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [crewRes, attRes] = await Promise.all([
        supabase.from('crew').select('*').order('nama', { ascending: true }),
        supabase
          .from('attendance')
          .select('*')
          .gte('clock_in', range.startIso)
          .lte('clock_in', range.endIso)
          .order('clock_in', { ascending: false }),
      ])
      setCrews((crewRes.data || []) as Crew[])
      setAttendances((attRes.data || []) as Attendance[])
    } catch (err) {
      console.error('OwnerPayroll load error:', err)
    } finally {
      setLoading(false)
    }
  }, [range.endIso, range.startIso])

  useEffect(() => {
    loadData()
  }, [loadData])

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
        const bonusTotal = isIntern
          ? 0
          : crewAtt.reduce((s, a) => s + Number(a.bonus_amount || 0), 0)
        const netPay = Math.max(0, baseTotal - penaltyTotal) + bonusTotal
        const lateShifts = crewAtt.filter((a) => (a.late_minutes || 0) > 10).length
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
      .filter((r) => r.crew.is_active || r.shifts > 0)
      .sort((a, b) => b.netPay - a.netPay)
  }, [crews, attendances, teamFilter])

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

  return (
    <div>
      <div className="owner-subtabs-bar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <div className="owner-segmented">
            {(
              [
                ['current_cycle', 'Siklus Berjalan'],
                ['prev_cycle', 'Siklus Lalu'],
                ['this_month', 'Bulan Ini'],
              ] as Array<[PayrollPeriodKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`owner-seg-btn ${period === key ? 'active' : ''}`}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="owner-segmented">
            {(
              [
                ['all', 'Semua Tim'],
                ['studio', 'Studio'],
                ['hause', 'Méra Hause'],
              ] as Array<[TeamFilterKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`owner-seg-btn ${teamFilter === key ? 'active' : ''}`}
                onClick={() => setTeamFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="owner-icon-btn" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Payroll KPIs */}
      <div className="owner-kpi-grid">
        <div className="owner-kpi-card hero">
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Estimasi Payroll</span>
            <Wallet size={16} />
          </div>
          <div className="owner-kpi-value">{fmtRp(totals.net)}</div>
          <div className="owner-kpi-sub">{range.label}</div>
        </div>

        <div className="owner-kpi-card">
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Shift Tercatat</span>
            <Clock3 size={16} style={{ color: 'var(--mera-info)' }} />
          </div>
          <div className="owner-kpi-value">{totals.shifts} shift</div>
          <div className="owner-kpi-sub">{rows.length} kru aktif / bekerja</div>
        </div>

        <div className="owner-kpi-card">
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Bonus</span>
            <Award size={16} style={{ color: 'var(--mera-success)' }} />
          </div>
          <div className="owner-kpi-value">{fmtRp(totals.bonus)}</div>
          <div className="owner-kpi-sub">Target omzet & performa</div>
        </div>

        <div className="owner-kpi-card">
          <div className="owner-kpi-head">
            <span className="owner-kpi-label">Total Potongan Telat</span>
            <AlertTriangle size={16} style={{ color: 'var(--mera-error)' }} />
          </div>
          <div className="owner-kpi-value">{fmtRp(totals.penalty)}</div>
          <div className="owner-kpi-sub">Otomatis bypass untuk Intern</div>
        </div>
      </div>

      {/* Per-crew Payroll Table */}
      <div className="owner-card">
        <div className="owner-section-head">
          <div className="owner-section-title">
            <Users size={15} /> Rekap Gaji & Absensi Per Kru
          </div>
          <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
            Klik nama kru untuk lihat detail foto & jam absensi
          </span>
        </div>

        <div className="owner-table-wrap">
          <table className="owner-table">
            <thead>
              <tr>
                <th>Kru</th>
                <th>Tim</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Shift</th>
                <th style={{ textAlign: 'right' }}>Base Rate</th>
                <th style={{ textAlign: 'right' }}>Bonus</th>
                <th style={{ textAlign: 'right' }}>Potongan</th>
                <th style={{ textAlign: 'right' }}>Net Pay</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: 'var(--mera-text-secondary)' }}>
                    Belum ada data absensi di periode ini.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr
                    key={r.crew.id}
                    className="clickable"
                    onClick={() => setSelectedCrew(r.crew)}
                  >
                    <td style={{ fontWeight: 600 }}>{r.crew.nama}</td>
                    <td>
                      <span className={`owner-pill ${r.isCafe ? 'hause' : 'studio'}`}>
                        {r.isCafe ? <Coffee size={11} /> : <Camera size={11} />}
                        {r.isCafe ? 'Méra Hause' : 'Studio'}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: 12, color: 'var(--mera-text-secondary)' }}>
                        {r.crew.role} · {r.crew.status_gaji}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {r.shifts}
                      {r.lateShifts > 0 && (
                        <span style={{ color: 'var(--mera-error)', fontSize: 11, marginLeft: 4 }}>
                          ({r.lateShifts} telat)
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {fmtRp(r.baseTotal)}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--mera-success)', fontVariantNumeric: 'tabular-nums' }}>
                      {r.bonusTotal > 0 ? `+${fmtRp(r.bonusTotal)}` : '—'}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--mera-error)', fontVariantNumeric: 'tabular-nums' }}>
                      {r.penaltyTotal > 0 ? `-${fmtRp(r.penaltyTotal)}` : '—'}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      {fmtRp(r.netPay)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        disabled={downloadingCrewId !== null}
                        title="Download Paket Bulanan: Slip Gaji + Video Shift Recap 4:5"
                        onClick={async (e) => {
                          e.stopPropagation()
                          if (downloadingCrewId) return
                          setDownloadingCrewId(r.crew.id)
                          setDownloadStatus('Slip gaji…')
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
                            const res = await downloadShiftRecapVideo({
                              crew: r.crew,
                              crewAtt: r.crewAtt,
                              fileSuffix: suffix,
                              onProgress: (msg) => setDownloadStatus(msg),
                            })
                            if (res.photoCount === 0) {
                              window.alert(`Slip gaji ${r.crew.nama} terunduh. Belum ada foto absensi di periode ini untuk membuat video Shift Recap.`)
                            }
                          } catch (err: any) {
                            console.error('Monthly package download error:', err)
                            window.alert(`Gagal membuat video Shift Recap: ${err?.message || 'Error'}`)
                          } finally {
                            setDownloadingCrewId(null)
                            setDownloadStatus('')
                          }
                        }}
                        style={{
                          background: downloadingCrewId === r.crew.id ? 'var(--mera-accent)' : 'var(--mera-surface-raised)',
                          border: `1px solid ${downloadingCrewId === r.crew.id ? 'var(--mera-accent)' : 'var(--mera-border)'}`,
                          borderRadius: 8,
                          padding: '5px 10px',
                          cursor: downloadingCrewId !== null ? 'wait' : 'pointer',
                          color: downloadingCrewId === r.crew.id ? '#FFF' : 'var(--mera-text-primary)',
                          fontSize: 11.5,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          verticalAlign: 'middle',
                          marginRight: 6,
                          opacity: downloadingCrewId && downloadingCrewId !== r.crew.id ? 0.5 : 1,
                        }}
                      >
                        {downloadingCrewId === r.crew.id ? (
                          <>
                            <Loader2 size={12} className="animate-spin" />
                            <span>{downloadStatus || 'Memproses…'}</span>
                          </>
                        ) : (
                          <>
                            <Film size={12} />
                            <Download size={12} />
                            <span>Recap + Slip</span>
                          </>
                        )}
                      </button>
                      <ChevronRight size={15} style={{ color: 'var(--mera-text-tertiary)', verticalAlign: 'middle' }} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
