-- ============================================================================
-- Migration 034: Add card_design column to public.mera_members
--
-- Supports 2 selectable Méra Member Card designs chosen by the customer
-- during registration:
--   - 'identification' (Paper ID — Classic Black & Textured Paper)
--   - 'retro'          (Retro Pixel — Vintage Cream & Maroon)
-- ============================================================================

ALTER TABLE public.mera_members
    ADD COLUMN IF NOT EXISTS card_design TEXT NOT NULL DEFAULT 'identification'
        CHECK (card_design IN ('identification', 'retro'));
