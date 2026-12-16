import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Payroll Constants ────────────────────────────────────────
const PENALTY_RATE = 5000  // IDR
const PENALTY_PER_10M = PENALTY_RATE  // per 10-minute block late

// ── CORS ─────────────────────────────────────────────────────
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-mera-pos-key',
}

function getNextDate(dateStr: string): string {
    const [y, m, d] = dateStr.split('-').map(Number)
    const next = new Date(Date.UTC(y, m - 1, d + 1))
    return next.toISOString().slice(0, 10)
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        // ── Auth guard (mandatory before using service_role) ─────
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const expectedPosSecret = Deno.env.get('POS_SECRET')
        const posKey = req.headers.get('x-mera-pos-key')
        const authHeader = req.headers.get('authorization')

        let authorized = false
        if (expectedPosSecret && posKey && posKey === expectedPosSecret) {
            authorized = true
        } else if (authHeader?.startsWith('Bearer ')) {
            const token = authHeader.slice(7).trim()
            if (token === serviceRoleKey) {
                authorized = true
            } else if (token) {
                const authClient = createClient(supabaseUrl, serviceRoleKey)
                const { data: userData, error: userErr } = await authClient.auth.getUser(token)
                if (!userErr && userData?.user) {
                    authorized = true
                }
            }
        }

        if (!authorized) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const url = new URL(req.url)
        const crew_id = url.searchParams.get('crew_id')
        const date = url.searchParams.get('date')  // YYYY-MM-DD (WIB)

        if (!crew_id) {
            return new Response(JSON.stringify({ error: 'crew_id is required' }), {
                status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return new Response(JSON.stringify({ error: 'Invalid date format. Expected YYYY-MM-DD' }), {
                status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // Admin client — bypasses RLS (only after auth check above)
        const supabase = createClient(supabaseUrl, serviceRoleKey)

        // ── 1. Fetch crew ────────────────────────────────────────
        const { data: crew, error: crewErr } = await supabase
            .from('crew')
            .select('id, nama, status_gaji, role')
            .eq('id', crew_id)
            .single()

        if (crewErr || !crew) {
            return new Response(JSON.stringify({ error: `Crew not found: ${crewErr?.message}` }), {
                status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── 2. INTERN BYPASS ─────────────────────────────────────
        // CRITICAL: INTERN hanya untuk log operasional.
        // Skip SEMUA kalkulasi penalti dan bonus.
        if (crew.status_gaji === 'INTERN') {
            return new Response(JSON.stringify({
                crew_id: crew.id,
                nama: crew.nama,
                status_gaji: 'INTERN',
                penalty_amount: 0,
                total_bonus: 0,
                net_pay: 0,
                note: 'INTERN: semua kalkulasi penalti dan bonus dilewati',
            }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }

        // ── 3. Fetch COMPLETED attendance records ────────────────
        let query = supabase
            .from('attendance')
            .select('id, clock_in, clock_out, shift_type, base_rate, late_minutes, penalty_amount, bonus_amount, status')
            .eq('crew_id', crew_id)
            .eq('status', 'COMPLETED')
            .order('clock_in', { ascending: false })

        // Filter by WIB (UTC+7) day boundaries if date provided
        if (date) {
            const nextDate = getNextDate(date)
            query = query
                .gte('clock_in', `${date}T00:00:00+07:00`)
                .lt('clock_in', `${nextDate}T00:00:00+07:00`)
        }

        const { data: records, error: attErr } = await query

        if (attErr) {
            return new Response(JSON.stringify({ error: `Attendance fetch failed: ${attErr.message}` }), {
                status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── 4. Aggregate payroll ─────────────────────────────────
        const totalLateMinutes = (records ?? []).reduce((s, r) => s + (r.late_minutes ?? 0), 0)
        const totalPenalty = (records ?? []).reduce((s, r) => s + (r.penalty_amount ?? 0), 0)
        const totalBonus = (records ?? []).reduce((s, r) => s + (r.bonus_amount ?? 0), 0)
        const totalBaseRate = (records ?? []).reduce((s, r) => s + (r.base_rate ?? 0), 0)
        const netPay = Math.max(0, totalBaseRate + totalBonus - totalPenalty)
        const penaltyBlocks = Math.round(totalPenalty / PENALTY_PER_10M)

        return new Response(JSON.stringify({
            crew_id: crew.id,
            nama: crew.nama,
            status_gaji: crew.status_gaji,
            records_count: (records ?? []).length,
            total_base_rate: totalBaseRate,
            total_bonus: totalBonus,
            total_late_minutes: totalLateMinutes,
            total_penalty: totalPenalty,
            net_pay: netPay,
            breakdown: {
                formula: `${totalBaseRate} (base) + ${totalBonus} (bonus) - ${totalPenalty} (penalty) = ${netPay} IDR`,
                penalty_detail: `${totalLateMinutes} menit terlambat → ${penaltyBlocks} blok × ${PENALTY_PER_10M} IDR`,
            },
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    } catch (err) {
        return new Response(JSON.stringify({ error: 'Internal error', detail: String(err) }), {
            status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
