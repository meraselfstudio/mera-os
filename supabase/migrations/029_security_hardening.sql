-- ============================================================
-- Migration 029: Security & RLS Hardening
--
-- 1. Replaces wide-open `registrations_anon_update` with a scoped
--    SECURITY DEFINER RPC `public.self_checkin(p_session_id text)`
--    that only updates `checked_in_at` on active bookings.
-- 2. Restricts direct UPDATE on `registrations` to POS/service_role.
-- 3. Restricts `cafe_ingredients`, `cafe_recipes`, and
--    `cafe_stock_mutations` (if present) to POS/service_role.
-- 4. Restricts INSERT/UPDATE on `attendance-photos` storage bucket
--    to POS/service_role.
-- ============================================================

-- ── 1. Registrations: Remove wide-open anon UPDATE ──────────
DROP POLICY IF EXISTS "registrations_anon_update" ON public.registrations;

DROP POLICY IF EXISTS "registrations_pos_update" ON public.registrations;
CREATE POLICY "registrations_pos_update" ON public.registrations
    FOR UPDATE
    USING (auth.role() = 'service_role' OR public.is_pos_client())
    WITH CHECK (auth.role() = 'service_role' OR public.is_pos_client());

-- ── 2. Scoped self check-in RPC for Customer Portal ─────────
CREATE OR REPLACE FUNCTION public.self_checkin(p_session_id TEXT)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reg RECORD;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF p_session_id IS NULL OR LENGTH(TRIM(p_session_id)) = 0 THEN
        RAISE EXCEPTION 'Session ID tidak valid';
    END IF;

    SELECT id, status, checked_in_at
    INTO v_reg
    FROM public.registrations
    WHERE session_id = UPPER(TRIM(p_session_id))
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan';
    END IF;

    IF v_reg.status IN ('EXPIRED', 'COMPLETED') THEN
        RAISE EXCEPTION 'Booking berstatus % tidak dapat melakukan check-in', v_reg.status;
    END IF;

    IF v_reg.checked_in_at IS NOT NULL THEN
        RETURN v_reg.checked_in_at;
    END IF;

    UPDATE public.registrations
    SET checked_in_at = v_now
    WHERE id = v_reg.id;

    RETURN v_now;
END;
$$;

GRANT EXECUTE ON FUNCTION public.self_checkin(TEXT) TO anon, authenticated;

-- ── 2b. Scoped self reschedule RPC for Customer Portal ──────
CREATE OR REPLACE FUNCTION public.self_reschedule(
    p_id UUID DEFAULT NULL,
    p_session_id TEXT DEFAULT NULL,
    p_preferred_date TEXT DEFAULT NULL,
    p_preferred_time TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reg RECORD;
BEGIN
    IF p_preferred_date IS NULL OR p_preferred_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'Format tanggal tidak valid (YYYY-MM-DD)';
    END IF;
    IF p_preferred_time IS NULL OR p_preferred_time !~ '^\d{2}:\d{2}$' THEN
        RAISE EXCEPTION 'Format jam tidak valid (HH:MM)';
    END IF;

    IF p_id IS NOT NULL THEN
        SELECT id, status INTO v_reg FROM public.registrations WHERE id = p_id LIMIT 1;
    ELSIF p_session_id IS NOT NULL AND LENGTH(TRIM(p_session_id)) > 0 THEN
        SELECT id, status INTO v_reg FROM public.registrations WHERE session_id = UPPER(TRIM(p_session_id)) LIMIT 1;
    ELSE
        RAISE EXCEPTION 'Booking ID atau Session ID wajib diisi';
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan';
    END IF;

    IF v_reg.status IN ('PROCESSED', 'COMPLETED', 'EXPIRED') THEN
        RAISE EXCEPTION 'Booking berstatus % tidak dapat dijadwal ulang', v_reg.status;
    END IF;

    UPDATE public.registrations
    SET preferred_date = p_preferred_date,
        preferred_time = p_preferred_time
    WHERE id = v_reg.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.self_reschedule(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;

-- ── 3. Cafe inventory tables (if present): restrict to POS ──
DO $$
BEGIN
    IF to_regclass('public.cafe_ingredients') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Allow all on cafe_ingredients" ON public.cafe_ingredients;
        DROP POLICY IF EXISTS "cafe_ingredients_pos_all" ON public.cafe_ingredients;
        CREATE POLICY "cafe_ingredients_pos_all" ON public.cafe_ingredients
            FOR ALL
            USING (auth.role() = 'service_role' OR public.is_pos_client())
            WITH CHECK (auth.role() = 'service_role' OR public.is_pos_client());
    END IF;

    IF to_regclass('public.cafe_recipes') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Allow all on cafe_recipes" ON public.cafe_recipes;
        DROP POLICY IF EXISTS "cafe_recipes_pos_all" ON public.cafe_recipes;
        CREATE POLICY "cafe_recipes_pos_all" ON public.cafe_recipes
            FOR ALL
            USING (auth.role() = 'service_role' OR public.is_pos_client())
            WITH CHECK (auth.role() = 'service_role' OR public.is_pos_client());
    END IF;

    IF to_regclass('public.cafe_stock_mutations') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Allow all on cafe_stock_mutations" ON public.cafe_stock_mutations;
        DROP POLICY IF EXISTS "cafe_stock_mutations_pos_all" ON public.cafe_stock_mutations;
        CREATE POLICY "cafe_stock_mutations_pos_all" ON public.cafe_stock_mutations
            FOR ALL
            USING (auth.role() = 'service_role' OR public.is_pos_client())
            WITH CHECK (auth.role() = 'service_role' OR public.is_pos_client());
    END IF;
END $$;

-- ── 4. Storage: restrict attendance-photos writes to POS ────
DROP POLICY IF EXISTS "Allow public upload to attendance-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow public update to attendance-photos" ON storage.objects;
DROP POLICY IF EXISTS "attendance_photos_pos_insert" ON storage.objects;
DROP POLICY IF EXISTS "attendance_photos_pos_update" ON storage.objects;

CREATE POLICY "attendance_photos_pos_insert"
    ON storage.objects FOR INSERT
    TO public
    WITH CHECK (
        bucket_id = 'attendance-photos'
        AND (auth.role() = 'service_role' OR public.is_pos_client())
    );

CREATE POLICY "attendance_photos_pos_update"
    ON storage.objects FOR UPDATE
    TO public
    USING (
        bucket_id = 'attendance-photos'
        AND (auth.role() = 'service_role' OR public.is_pos_client())
    )
    WITH CHECK (
        bucket_id = 'attendance-photos'
        AND (auth.role() = 'service_role' OR public.is_pos_client())
    );
