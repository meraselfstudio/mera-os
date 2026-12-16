-- ============================================================================
-- Migration 031: Méra Member Card Ecosystem Schema, Storage & RLS
--
-- Tables:
--   1. public.mpc_members       — Data member, masa aktif, dual-stamp & milestone
--   2. public.mpc_redemptions   — Log klaim benefit harian, stamp & milestone
--   3. public.mpc_stamp_claims  — Antrean klaim stamp kafe via foto struk OCR
--
-- Storage:
--   - Bucket `member-avatars` (public read):
--       /avatars/*  — foto profil member (upload oleh admin/POS)
--       /receipts/* — foto struk FreeKasir (upload oleh member / admin/POS)
--
-- Security:
--   - Selaras dengan migrasi 014 & 029: operasi admin/kru memakai
--     `public.is_pos_client()` (header `x-mera-pos-key`) atau `service_role` / `authenticated`.
-- ============================================================================

-- ── 1. Tabel Utama Member ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mpc_members (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_code TEXT UNIQUE NOT NULL, -- Format: MERA-26-XXXX
    full_name TEXT NOT NULL,
    instagram_handle TEXT UNIQUE NOT NULL, -- Normalized lowercase tanpa '@'
    birth_date DATE NOT NULL,
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'active', 'expired')),
    valid_from TIMESTAMPTZ,
    valid_until TIMESTAMPTZ,
    hause_stamps INT NOT NULL DEFAULT 2 CHECK (hause_stamps BETWEEN 0 AND 10),
    studio_stamps INT NOT NULL DEFAULT 1 CHECK (studio_stamps BETWEEN 0 AND 5),
    has_vip_badge BOOLEAN NOT NULL DEFAULT false,
    hause_5_claimed BOOLEAN NOT NULL DEFAULT false,
    hause_10_claimed BOOLEAN NOT NULL DEFAULT false,
    studio_3_claimed BOOLEAN NOT NULL DEFAULT false,
    studio_5_claimed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── 2. Tabel Log Klaim Benefit & Penambahan Stamp ───────────────────────────
CREATE TABLE IF NOT EXISTS public.mpc_redemptions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_id UUID NOT NULL REFERENCES public.mpc_members(id) ON DELETE CASCADE,
    benefit_type TEXT NOT NULL CHECK (
        benefit_type IN (
            'signup_free_5min',
            'weekday_free_5min_or_print',
            'weekend_free_print',
            'birthday_treat',
            'special_event_treat',
            'review_follow_print',
            'hause_stamp_add',
            'studio_stamp_add',
            'hause_milestone_5_weekday_drink',
            'hause_milestone_10',
            'studio_milestone_3',
            'studio_milestone_5'
        )
    ),
    notes TEXT,
    staff_name TEXT,
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── 3. Tabel Antrean Klaim Stamp via Foto Struk FreeKasir ───────────────────
CREATE TABLE IF NOT EXISTS public.mpc_stamp_claims (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_id UUID NOT NULL REFERENCES public.mpc_members(id) ON DELETE CASCADE,
    receipt_image_url TEXT NOT NULL,
    receipt_number TEXT UNIQUE, -- Anti-duplikasi struk
    receipt_date DATE NOT NULL,
    detected_total NUMERIC NOT NULL DEFAULT 0,
    day_type TEXT NOT NULL CHECK (day_type IN ('weekday', 'weekend')),
    calculated_stamps INT NOT NULL DEFAULT 1 CHECK (calculated_stamps IN (1, 2)),
    ocr_status TEXT NOT NULL DEFAULT 'verified'
        CHECK (ocr_status IN ('verified', 'manual_review')),
    approval_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── 4. Indexes ──────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_mpc_members_status
    ON public.mpc_members (status);

CREATE INDEX IF NOT EXISTS idx_mpc_members_valid_until
    ON public.mpc_members (valid_until);

CREATE INDEX IF NOT EXISTS idx_mpc_redemptions_member_redeemed
    ON public.mpc_redemptions (member_id, redeemed_at DESC);

CREATE INDEX IF NOT EXISTS idx_mpc_stamp_claims_member_date
    ON public.mpc_stamp_claims (member_id, receipt_date DESC);

CREATE INDEX IF NOT EXISTS idx_mpc_stamp_claims_approval_created
    ON public.mpc_stamp_claims (approval_status, created_at DESC);

-- ── 5. Row Level Security (RLS) ─────────────────────────────────────────────
ALTER TABLE public.mpc_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mpc_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mpc_stamp_claims ENABLE ROW LEVEL SECURITY;

-- 5a. mpc_members
DROP POLICY IF EXISTS "mpc_members_public_select" ON public.mpc_members;
CREATE POLICY "mpc_members_public_select"
    ON public.mpc_members FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "mpc_members_public_register_insert" ON public.mpc_members;
CREATE POLICY "mpc_members_public_register_insert"
    ON public.mpc_members FOR INSERT
    WITH CHECK (
        (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
        OR (
            status = 'pending_payment'
            AND valid_from IS NULL
            AND valid_until IS NULL
            AND hause_stamps = 2
            AND studio_stamps = 1
            AND has_vip_badge = false
            AND hause_5_claimed = false
            AND hause_10_claimed = false
            AND studio_3_claimed = false
            AND studio_5_claimed = false
        )
    );

DROP POLICY IF EXISTS "mpc_members_admin_update" ON public.mpc_members;
CREATE POLICY "mpc_members_admin_update"
    ON public.mpc_members FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

DROP POLICY IF EXISTS "mpc_members_admin_delete" ON public.mpc_members;
CREATE POLICY "mpc_members_admin_delete"
    ON public.mpc_members FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- 5b. mpc_redemptions
DROP POLICY IF EXISTS "mpc_redemptions_public_select" ON public.mpc_redemptions;
CREATE POLICY "mpc_redemptions_public_select"
    ON public.mpc_redemptions FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "mpc_redemptions_admin_insert" ON public.mpc_redemptions;
CREATE POLICY "mpc_redemptions_admin_insert"
    ON public.mpc_redemptions FOR INSERT
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

DROP POLICY IF EXISTS "mpc_redemptions_admin_update" ON public.mpc_redemptions;
CREATE POLICY "mpc_redemptions_admin_update"
    ON public.mpc_redemptions FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

DROP POLICY IF EXISTS "mpc_redemptions_admin_delete" ON public.mpc_redemptions;
CREATE POLICY "mpc_redemptions_admin_delete"
    ON public.mpc_redemptions FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- 5c. mpc_stamp_claims
DROP POLICY IF EXISTS "mpc_stamp_claims_public_select" ON public.mpc_stamp_claims;
CREATE POLICY "mpc_stamp_claims_public_select"
    ON public.mpc_stamp_claims FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "mpc_stamp_claims_public_insert" ON public.mpc_stamp_claims;
CREATE POLICY "mpc_stamp_claims_public_insert"
    ON public.mpc_stamp_claims FOR INSERT
    WITH CHECK (
        (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
        OR approval_status = 'pending'
    );

DROP POLICY IF EXISTS "mpc_stamp_claims_admin_update" ON public.mpc_stamp_claims;
CREATE POLICY "mpc_stamp_claims_admin_update"
    ON public.mpc_stamp_claims FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

DROP POLICY IF EXISTS "mpc_stamp_claims_admin_delete" ON public.mpc_stamp_claims;
CREATE POLICY "mpc_stamp_claims_admin_delete"
    ON public.mpc_stamp_claims FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- ── 6. Storage Bucket: member-avatars (Public Read) ─────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('member-avatars', 'member-avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "member_avatars_public_select" ON storage.objects;
CREATE POLICY "member_avatars_public_select"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'member-avatars');

DROP POLICY IF EXISTS "member_avatars_receipts_and_admin_insert" ON storage.objects;
CREATE POLICY "member_avatars_receipts_and_admin_insert"
    ON storage.objects FOR INSERT
    TO public
    WITH CHECK (
        bucket_id = 'member-avatars'
        AND (
            (storage.foldername(name))[1] = 'receipts'
            OR auth.role() IN ('service_role', 'authenticated')
            OR public.is_pos_client()
        )
    );

DROP POLICY IF EXISTS "member_avatars_admin_update" ON storage.objects;
CREATE POLICY "member_avatars_admin_update"
    ON storage.objects FOR UPDATE
    TO public
    USING (
        bucket_id = 'member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    )
    WITH CHECK (
        bucket_id = 'member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    );

DROP POLICY IF EXISTS "member_avatars_admin_delete" ON storage.objects;
CREATE POLICY "member_avatars_admin_delete"
    ON storage.objects FOR DELETE
    TO public
    USING (
        bucket_id = 'member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    );

-- ── 7. Supabase Realtime Publication ────────────────────────────────────────
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'mpc_members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.mpc_members;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'mpc_redemptions'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.mpc_redemptions;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'mpc_stamp_claims'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.mpc_stamp_claims;
    END IF;
END $$;
