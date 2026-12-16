-- ============================================================================
-- Migration 033: Méra Member Card Ecosystem v2.1
--
-- Renames existing tables in-place (preserving 100% of existing data):
--   - public.mpc_members      -> public.mera_members
--   - public.mpc_redemptions  -> public.mera_member_redemptions
--   - public.mpc_stamp_claims -> public.mera_member_stamp_claims
--
-- Adds PRD v2.1 columns, updates benefit_type check constraint, ensures
-- Realtime & RLS policies (compatible with public.is_pos_client()), and
-- provisions bucket `mera-member-avatars` (keeping `member-avatars` readable
-- for any previously uploaded images).
-- ============================================================================

-- ── 1. Rename Existing Tables In-Place (Idempotent) ─────────────────────────
DO $$
BEGIN
    IF to_regclass('public.mpc_members') IS NOT NULL
       AND to_regclass('public.mera_members') IS NULL THEN
        ALTER TABLE public.mpc_members RENAME TO mera_members;
    END IF;

    IF to_regclass('public.mpc_redemptions') IS NOT NULL
       AND to_regclass('public.mera_member_redemptions') IS NULL THEN
        ALTER TABLE public.mpc_redemptions RENAME TO mera_member_redemptions;
    END IF;

    IF to_regclass('public.mpc_stamp_claims') IS NOT NULL
       AND to_regclass('public.mera_member_stamp_claims') IS NULL THEN
        ALTER TABLE public.mpc_stamp_claims RENAME TO mera_member_stamp_claims;
    END IF;
END $$;

-- ── 2. Add PRD v2.1 Columns to public.mera_members ──────────────────────────
ALTER TABLE public.mera_members
    ADD COLUMN IF NOT EXISTS membership_tier_type TEXT NOT NULL DEFAULT 'new'
        CHECK (membership_tier_type IN ('new', 'early_renewal', 'renewal')),
    ADD COLUMN IF NOT EXISTS activated_by TEXT,
    ADD COLUMN IF NOT EXISTS has_official_photo BOOLEAN NOT NULL DEFAULT false;

-- ── 3. Update benefit_type CHECK Constraint on mera_member_redemptions ──────
UPDATE public.mera_member_redemptions
SET benefit_type = 'weekday_free_5min'
WHERE benefit_type = 'weekday_free_5min_or_print';

DO $$
DECLARE
    c_name TEXT;
BEGIN
    FOR c_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.mera_member_redemptions'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%benefit_type%'
    LOOP
        EXECUTE format('ALTER TABLE public.mera_member_redemptions DROP CONSTRAINT %I', c_name);
    END LOOP;
END $$;

ALTER TABLE public.mera_member_redemptions
    ADD CONSTRAINT mera_member_redemptions_benefit_type_check CHECK (
        benefit_type IN (
            'signup_free_5min',
            'weekday_free_5min',
            'weekday_free_print',
            'weekend_free_print',
            'birthday_treat',
            'special_event_treat',
            'review_follow_print',
            'hause_stamp_add',
            'hause_stamp_remove',
            'studio_stamp_add',
            'studio_stamp_remove',
            'hause_milestone_5_weekday_drink',
            'hause_milestone_10',
            'studio_milestone_3',
            'studio_milestone_5',
            'membership_early_renewal_30k',
            'membership_renewal_35k'
        )
    );

-- ── 4. Refresh RLS Policies on Renamed Tables ───────────────────────────────
ALTER TABLE public.mera_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mera_member_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mera_member_stamp_claims ENABLE ROW LEVEL SECURITY;

-- 4a. mera_members
DROP POLICY IF EXISTS "mpc_members_public_select" ON public.mera_members;
DROP POLICY IF EXISTS "mpc_members_public_register_insert" ON public.mera_members;
DROP POLICY IF EXISTS "mpc_members_admin_update" ON public.mera_members;
DROP POLICY IF EXISTS "mpc_members_admin_delete" ON public.mera_members;
DROP POLICY IF EXISTS "mera_members_public_select" ON public.mera_members;
DROP POLICY IF EXISTS "mera_members_public_insert" ON public.mera_members;
DROP POLICY IF EXISTS "mera_members_admin_update" ON public.mera_members;
DROP POLICY IF EXISTS "mera_members_admin_delete" ON public.mera_members;

CREATE POLICY "mera_members_public_select"
    ON public.mera_members FOR SELECT
    USING (true);

CREATE POLICY "mera_members_public_insert"
    ON public.mera_members FOR INSERT
    WITH CHECK (
        (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
        OR (
            status = 'pending_payment'
            AND valid_from IS NULL
            AND valid_until IS NULL
            AND hause_stamps = 2
            AND studio_stamps = 1
            AND has_vip_badge = false
        )
    );

CREATE POLICY "mera_members_admin_update"
    ON public.mera_members FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

CREATE POLICY "mera_members_admin_delete"
    ON public.mera_members FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- 4b. mera_member_redemptions
DROP POLICY IF EXISTS "mpc_redemptions_public_select" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mpc_redemptions_admin_insert" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mpc_redemptions_admin_update" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mpc_redemptions_admin_delete" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mera_member_redemptions_public_select" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mera_member_redemptions_admin_insert" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mera_member_redemptions_admin_update" ON public.mera_member_redemptions;
DROP POLICY IF EXISTS "mera_member_redemptions_admin_delete" ON public.mera_member_redemptions;

CREATE POLICY "mera_member_redemptions_public_select"
    ON public.mera_member_redemptions FOR SELECT
    USING (true);

CREATE POLICY "mera_member_redemptions_admin_insert"
    ON public.mera_member_redemptions FOR INSERT
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

CREATE POLICY "mera_member_redemptions_admin_update"
    ON public.mera_member_redemptions FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

CREATE POLICY "mera_member_redemptions_admin_delete"
    ON public.mera_member_redemptions FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- 4c. mera_member_stamp_claims
DROP POLICY IF EXISTS "mpc_stamp_claims_public_select" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mpc_stamp_claims_public_insert" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mpc_stamp_claims_admin_update" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mpc_stamp_claims_admin_delete" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mera_member_stamp_claims_public_select" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mera_member_stamp_claims_public_insert" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mera_member_stamp_claims_admin_update" ON public.mera_member_stamp_claims;
DROP POLICY IF EXISTS "mera_member_stamp_claims_admin_delete" ON public.mera_member_stamp_claims;

CREATE POLICY "mera_member_stamp_claims_public_select"
    ON public.mera_member_stamp_claims FOR SELECT
    USING (true);

CREATE POLICY "mera_member_stamp_claims_public_insert"
    ON public.mera_member_stamp_claims FOR INSERT
    WITH CHECK (
        (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
        OR approval_status = 'pending'
    );

CREATE POLICY "mera_member_stamp_claims_admin_update"
    ON public.mera_member_stamp_claims FOR UPDATE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    WITH CHECK (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

CREATE POLICY "mera_member_stamp_claims_admin_delete"
    ON public.mera_member_stamp_claims FOR DELETE
    USING (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client());

-- ── 5. Storage Bucket: mera-member-avatars (Public Read + Public Upload) ────
INSERT INTO storage.buckets (id, name, public)
VALUES ('mera-member-avatars', 'mera-member-avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "mera_member_avatars_public_select" ON storage.objects;
CREATE POLICY "mera_member_avatars_public_select"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'mera-member-avatars');

DROP POLICY IF EXISTS "mera_member_avatars_public_insert" ON storage.objects;
CREATE POLICY "mera_member_avatars_public_insert"
    ON storage.objects FOR INSERT
    TO public
    WITH CHECK (
        bucket_id = 'mera-member-avatars'
        AND (
            (storage.foldername(name))[1] IN ('avatars', 'receipts')
            OR auth.role() IN ('service_role', 'authenticated')
            OR public.is_pos_client()
        )
    );

DROP POLICY IF EXISTS "mera_member_avatars_admin_update" ON storage.objects;
CREATE POLICY "mera_member_avatars_admin_update"
    ON storage.objects FOR UPDATE
    TO public
    USING (
        bucket_id = 'mera-member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    )
    WITH CHECK (
        bucket_id = 'mera-member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    );

DROP POLICY IF EXISTS "mera_member_avatars_admin_delete" ON storage.objects;
CREATE POLICY "mera_member_avatars_admin_delete"
    ON storage.objects FOR DELETE
    TO public
    USING (
        bucket_id = 'mera-member-avatars'
        AND (auth.role() IN ('service_role', 'authenticated') OR public.is_pos_client())
    );
