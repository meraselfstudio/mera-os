import { createPOSClient } from '@mera/supabase'

const supabase = createPOSClient()

export const HAUSE_STAMP_TARGET = 10
export const STUDIO_STAMP_TARGET = 5
export const HAUSE_STAMP_1_MIN = 50_000
export const HAUSE_STAMP_2_MIN = 150_000

export function calcHauseStampReward(totalAmount: number): 0 | 1 | 2 {
  if (totalAmount >= HAUSE_STAMP_2_MIN) return 2
  if (totalAmount >= HAUSE_STAMP_1_MIN) return 1
  return 0
}

export interface PosMemberLite {
  id: string
  member_code: string
  full_name: string
  instagram_handle?: string | null
  status: string
  hause_stamps: number
  studio_stamps: number
  has_vip_badge?: boolean
  valid_until?: string | null
}

export async function fetchActiveHauseMembers(): Promise<PosMemberLite[]> {
  try {
    const { data, error } = await (supabase.from('mera_members') as any)
      .select('id, member_code, full_name, instagram_handle, status, hause_stamps, studio_stamps, has_vip_badge, valid_until')
      .eq('status', 'active')
      .order('full_name')
      .limit(200)
    if (error) throw error
    return (data || []) as PosMemberLite[]
  } catch (err) {
    console.error('[MemberSync] fetch active members failed:', err)
    return []
  }
}

export async function searchHauseMembers(query: string): Promise<PosMemberLite[]> {
  const q = query.trim()
  if (q.length < 2) return []
  try {
    const safe = q.replace(/[%_,]/g, '')
    const { data, error } = await (supabase.from('mera_members') as any)
      .select('id, member_code, full_name, instagram_handle, status, hause_stamps, studio_stamps, has_vip_badge, valid_until')
      .eq('status', 'active')
      .or(`full_name.ilike.%${safe}%,instagram_handle.ilike.%${safe}%,member_code.ilike.%${safe}%`)
      .order('full_name')
      .limit(8)
    if (error) throw error
    return (data || []) as PosMemberLite[]
  } catch (err) {
    console.error('[MemberSync] search failed:', err)
    return []
  }
}

export async function awardHauseStampForOrder(
  member: PosMemberLite,
  orderNumber: string,
  totalAmount: number,
  staffName = 'Kasir Méra Hause'
): Promise<{ nextStamps: number; gained: number; unlockedMilestone10: boolean }> {
  const cur = Number(member.hause_stamps) || 0
  const reward = calcHauseStampReward(totalAmount)
  if (reward <= 0) {
    return { nextStamps: cur, gained: 0, unlockedMilestone10: cur >= HAUSE_STAMP_TARGET }
  }

  const nextStamps = Math.min(HAUSE_STAMP_TARGET, cur + reward)
  const gained = nextStamps - cur

  if (gained <= 0) {
    return { nextStamps: cur, gained: 0, unlockedMilestone10: cur >= HAUSE_STAMP_TARGET }
  }

  try {
    const unlockVip =
      Boolean(member.has_vip_badge) ||
      (nextStamps >= HAUSE_STAMP_TARGET && (Number(member.studio_stamps) || 0) >= STUDIO_STAMP_TARGET)

    const { error: updErr } = await (supabase.from('mera_members') as any)
      .update({
        hause_stamps: nextStamps,
        has_vip_badge: unlockVip,
      })
      .eq('id', member.id)
    if (updErr) throw updErr

    await (supabase.from('mera_member_redemptions') as any).insert({
      member_id: member.id,
      benefit_type: 'hause_stamp_add',
      notes: `Auto +${gained} Stamp POS Méra Hause #${orderNumber} (Rp ${totalAmount.toLocaleString('id-ID')}, ${cur} → ${nextStamps})`,
      staff_name: staffName,
    })

    return {
      nextStamps,
      gained,
      unlockedMilestone10: nextStamps >= HAUSE_STAMP_TARGET,
    }
  } catch (err) {
    console.error('[MemberSync] award stamp failed:', err)
    return { nextStamps: cur, gained: 0, unlockedMilestone10: false }
  }
}
