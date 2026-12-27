import html2canvas from 'html2canvas'
import type { Attendance, Crew } from '@mera/supabase'

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`
}

function fmtShortWibDate(iso: string): string {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  })
}

export function isFeeEntry(a: Pick<Attendance, 'shift_type'>): boolean {
  return (a.shift_type || '').trim().toLowerCase().startsWith('fee ')
}

function cleanFeeLabel(shiftType: string): string {
  // e.g. "Fee Event (26 Nov – 25 Des)" -> "Fee Event"
  return shiftType.replace(/\s*\([^)]*\)\s*$/, '').trim() || shiftType
}

export interface PayslipInput {
  crew: Crew
  isHause: boolean
  periodLabel: string
  fileSuffix: string
  crewAtt: Attendance[]
  shifts: number
  totalBase: number
  totalLate: number
  totalPenalty: number
  totalBonus: number
  net: number
}

export async function downloadPayslipPng(
  input: PayslipInput,
  mountEl?: HTMLDivElement | null
): Promise<void> {
  const { crew, isHause, periodLabel, fileSuffix, crewAtt, shifts, totalBase, totalLate, totalPenalty, net } = input
  const isIntern = crew.status_gaji === 'INTERN'

  // Split bonus into: (1) Daily omset bonuses per shift date, (2) Custom Fee entries (Fee Event, Fee Konten, etc.)
  const sortedAtt = [...crewAtt].sort(
    (a, b) => new Date(a.clock_in).getTime() - new Date(b.clock_in).getTime()
  )
  const omsetBonusRows = isIntern
    ? []
    : sortedAtt.filter((a) => !isFeeEntry(a) && Number(a.bonus_amount || 0) > 0)
  const feeRows = isIntern
    ? []
    : sortedAtt.filter((a) => isFeeEntry(a) && Number(a.bonus_amount || 0) > 0)

  const totalOmsetBonus = omsetBonusRows.reduce((s, a) => s + Number(a.bonus_amount || 0), 0)

  const bonusDetailHtml =
    omsetBonusRows.length > 0
      ? `
        <tr>
          <td colspan="2" style="padding:4px 0 8px 0;border-bottom:1px solid #eee;">
            <div style="background:#F7FAF8;border:1px solid #E3F0E6;border-radius:8px;padding:7px 10px;">
              ${omsetBonusRows
                .map(
                  (a) => `
                  <div style="display:flex;justify-content:space-between;font-size:11px;line-height:1.65;color:#4A5568;">
                    <span>• ${escapeHtml(fmtShortWibDate(a.clock_in))} <span style="color:#888;">(${escapeHtml(a.shift_type)})</span></span>
                    <span style="font-weight:600;color:#2E7D32;">+${fmtRp(Number(a.bonus_amount || 0))}</span>
                  </div>`
                )
                .join('')}
            </div>
          </td>
        </tr>`
      : ''

  const feeRowsHtml = feeRows
    .map(
      (f) => `
        <tr style="border-bottom:1px solid #eee;">
          <td style="padding:8px 0;color:#666;">${escapeHtml(cleanFeeLabel(f.shift_type))}</td>
          <td style="padding:8px 0;text-align:right;font-weight:600;color:#2E7D32;">+${fmtRp(Number(f.bonus_amount || 0))}</td>
        </tr>`
    )
    .join('')

  let tempEl: HTMLDivElement | null = null
  const target = mountEl ?? (() => {
    tempEl = document.createElement('div')
    tempEl.style.position = 'fixed'
    tempEl.style.left = '-9999px'
    tempEl.style.top = '-9999px'
    document.body.appendChild(tempEl)
    return tempEl
  })()

  target.innerHTML = `
    <div style="width:420px;padding:30px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#fff;color:#1C1C1E;">
      <div style="text-align:center;margin-bottom:18px;">
        <img src="${isHause ? '/mera%20hause%20logo.png' : '/mera-logo-black.png'}" style="height:${isHause ? '38px' : '32px'};margin-bottom:8px;" />
        <h2 style="margin:0;font-size:16px;font-weight:700;">Slip Gaji · ${isHause ? 'Méra Hause' : 'Méra Self Studio'}</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#888;">${escapeHtml(periodLabel)}</p>
      </div>
      <div style="border-top:2px solid #622128;padding-top:16px;">
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;">${escapeHtml(crew.nama)}${
          isIntern
            ? ' <span style="font-size:10px;color:#3B82F6;background:rgba(59,130,246,0.12);padding:2px 8px;border-radius:10px;margin-left:8px;">INTERN</span>'
            : ''
        }</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tr style="border-bottom:1px solid #eee;">
            <td style="padding:8px 0;color:#666;">Total Shift</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${shifts} shift</td>
          </tr>
          <tr style="border-bottom:1px solid #eee;">
            <td style="padding:8px 0;color:#666;">Gaji Pokok</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${fmtRp(totalBase)}</td>
          </tr>
          <tr style="border-bottom:1px solid #eee;">
            <td style="padding:8px 0;color:#666;">Keterlambatan</td>
            <td style="padding:8px 0;text-align:right;color:${totalLate > 0 ? '#B8860B' : '#aaa'};">${totalLate} menit</td>
          </tr>
          <tr style="border-bottom:1px solid #eee;">
            <td style="padding:8px 0;color:#666;">Potongan Telat</td>
            <td style="padding:8px 0;text-align:right;color:${totalPenalty > 0 ? '#C00' : '#aaa'};">${totalPenalty > 0 ? '−' + fmtRp(totalPenalty) : '—'}</td>
          </tr>
          <tr style="${omsetBonusRows.length > 0 ? '' : 'border-bottom:1px solid #eee;'}">
            <td style="padding:8px 0 ${omsetBonusRows.length > 0 ? '4px' : '8px'} 0;color:#666;">Bonus Target Omset</td>
            <td style="padding:8px 0 ${omsetBonusRows.length > 0 ? '4px' : '8px'} 0;text-align:right;font-weight:600;color:${totalOmsetBonus > 0 ? '#2E7D32' : '#aaa'};">${totalOmsetBonus > 0 ? '+' + fmtRp(totalOmsetBonus) : '—'}</td>
          </tr>
          ${bonusDetailHtml}
          ${feeRowsHtml}
          <tr>
            <td style="padding:14px 0 6px 0;font-weight:700;font-size:14px;">Total Diterima</td>
            <td style="padding:14px 0 6px 0;text-align:right;font-weight:700;font-size:17px;color:#622128;">${fmtRp(net)}</td>
          </tr>
        </table>
      </div>
      <div style="margin-top:18px;padding-top:12px;border-top:1px solid #eee;text-align:center;">
        <p style="margin:0;font-size:10px;color:#aaa;">Dicetak oleh Méra OS · ${new Date().toLocaleDateString('id-ID')}</p>
      </div>
    </div>`

  try {
    const canvas = await html2canvas(target, {
      backgroundColor: '#ffffff',
      scale: 3,
      useCORS: true,
      logging: false,
    })
    const link = document.createElement('a')
    link.download = `slip-gaji-${crew.nama.replace(/\s+/g, '-').toLowerCase()}-${fileSuffix}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  } finally {
    target.innerHTML = ''
    if (tempEl && tempEl.parentNode) {
      tempEl.parentNode.removeChild(tempEl)
    }
  }
}
