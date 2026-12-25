-- ============================================================================
-- Migration 036: Méra Member Card Ecosystem v3.0 (Final Rules & 4 New Designs)
--
-- 1. Replaces legacy card designs ('identification', 'retro') with 4 new designs:
--    - 'minimalist_light'
--    - 'minimalist_dark'
--    - 'vintage_light'
--    - 'vintage_dark'
-- 2. Adds renewal carry-over stamp columns & full-collection merch claim flag:
--    - carry_hause_stamps, carry_studio_stamps, carry_hause_claimed, carry_studio_claimed
--    - full_collection_claimed, renewal_count
-- 3. Extends mera_member_redemptions.benefit_type CHECK constraint with:
--    - 'membership_renewal_40k'
--    - 'full_collection_vip_merch'
--    - 'carry_hause_milestone_10'
--    - 'carry_studio_milestone_5'
--    (retaining legacy values for historical audit rows)
-- ============================================================================

-- ── 1. Update card_design values & constraint ───────────────────────────────
DO $$
DECLARE
    c_name TEXT;
BEGIN
    FOR c_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.mera_members'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%card_design%'
    LOOP
        EXECUTE format('ALTER TABLE public.mera_members DROP CONSTRAINT %I', c_name);
    END LOOP;
END $$;

UPDATE public.mera_members
SET card_design = CASE
    WHEN card_design = 'retro' THEN 'vintage_light'
    WHEN card_design = 'identification' THEN 'minimalist_light'
    WHEN card_design IN ('minimalist_light', 'minimalist_dark', 'vintage_light', 'vintage_dark') THEN card_design
    ELSE 'minimalist_light'
END;

ALTER TABLE public.mera_members
    ALTER COLUMN card_design SET DEFAULT 'minimalist_light';

ALTER TABLE public.mera_members
    ADD CONSTRAINT mera_members_card_design_check CHECK (
        card_design IN ('minimalist_light', 'minimalist_dark', 'vintage_light', 'vintage_dark')
    );

-- ── 2. Renewal carry-over stamps & Full Collection VIP Merch tracking ───────
ALTER TABLE public.mera_members
    ADD COLUMN IF NOT EXISTS carry_hause_stamps INT NOT NULL DEFAULT 0
        CHECK (carry_hause_stamps BETWEEN 0 AND 10),
    ADD COLUMN IF NOT EXISTS carry_studio_stamps INT NOT NULL DEFAULT 0
        CHECK (carry_studio_stamps BETWEEN 0 AND 5),
    ADD COLUMN IF NOT EXISTS carry_hause_claimed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS carry_studio_claimed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS full_collection_claimed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS renewal_count INT NOT NULL DEFAULT 0;

-- ── 3. Extend benefit_type CHECK constraint on mera_member_redemptions ──────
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
            'carry_hause_milestone_10',
            'carry_studio_milestone_5',
            'full_collection_vip_merch',
            'membership_early_renewal_30k',
            'membership_renewal_35k',
            'membership_renewal_40k'
        )
    );
