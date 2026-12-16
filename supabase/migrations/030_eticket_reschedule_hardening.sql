-- ============================================================
-- Migration 030: E-Ticket Check-In & Reschedule RPC Hardening
--
-- Hardens `public.self_checkin` and `public.self_reschedule`:
-- 1. `self_checkin`: also rejects ONLINE_KEEPSLOT bookings whose
--    6-hour `expires_at` has already passed (even before POS sweep).
-- 2. `self_reschedule`: also rejects bookings that are already
--    checked in, expired ONLINE_KEEPSLOT bookings, and target
--    date/time slots that are already in the past in WIB (UTC+7).
-- ============================================================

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

    SELECT id, status, booking_type, expires_at, checked_in_at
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

    IF v_reg.booking_type = 'ONLINE_KEEPSLOT'
       AND v_reg.status = 'PENDING'
       AND v_reg.expires_at IS NOT NULL
       AND v_reg.expires_at < v_now THEN
        RAISE EXCEPTION 'Booking Keep Slot sudah kedaluwarsa (melewati batas 6 jam)';
    END IF;

    UPDATE public.registrations
    SET checked_in_at = v_now
    WHERE id = v_reg.id;

    RETURN v_now;
END;
$$;

GRANT EXECUTE ON FUNCTION public.self_checkin(TEXT) TO anon, authenticated;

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
    v_now TIMESTAMPTZ := NOW();
    v_wib_now TIMESTAMP := NOW() AT TIME ZONE 'Asia/Jakarta';
    v_target_wib TIMESTAMP;
BEGIN
    IF p_preferred_date IS NULL OR p_preferred_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'Format tanggal tidak valid (YYYY-MM-DD)';
    END IF;
    IF p_preferred_time IS NULL OR p_preferred_time !~ '^\d{2}:\d{2}$' THEN
        RAISE EXCEPTION 'Format jam tidak valid (HH:MM)';
    END IF;

    v_target_wib := (p_preferred_date || ' ' || p_preferred_time || ':00')::TIMESTAMP;
    IF v_target_wib <= v_wib_now THEN
        RAISE EXCEPTION 'Slot tanggal/jam tujuan sudah lewat (WIB)';
    END IF;

    IF p_id IS NOT NULL THEN
        SELECT id, status, booking_type, expires_at, checked_in_at
        INTO v_reg
        FROM public.registrations
        WHERE id = p_id
        LIMIT 1;
    ELSIF p_session_id IS NOT NULL AND LENGTH(TRIM(p_session_id)) > 0 THEN
        SELECT id, status, booking_type, expires_at, checked_in_at
        INTO v_reg
        FROM public.registrations
        WHERE session_id = UPPER(TRIM(p_session_id))
        LIMIT 1;
    ELSE
        RAISE EXCEPTION 'Booking ID atau Session ID wajib diisi';
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan';
    END IF;

    IF v_reg.status IN ('PROCESSED', 'COMPLETED', 'EXPIRED') THEN
        RAISE EXCEPTION 'Booking berstatus % tidak dapat dijadwal ulang', v_reg.status;
    END IF;

    IF v_reg.checked_in_at IS NOT NULL THEN
        RAISE EXCEPTION 'Booking yang sudah check-in tidak dapat dijadwal ulang';
    END IF;

    IF v_reg.booking_type = 'ONLINE_KEEPSLOT'
       AND v_reg.status = 'PENDING'
       AND v_reg.expires_at IS NOT NULL
       AND v_reg.expires_at < v_now THEN
        RAISE EXCEPTION 'Booking Keep Slot sudah kedaluwarsa dan tidak dapat dijadwal ulang';
    END IF;

    UPDATE public.registrations
    SET preferred_date = p_preferred_date,
        preferred_time = p_preferred_time
    WHERE id = v_reg.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.self_reschedule(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
