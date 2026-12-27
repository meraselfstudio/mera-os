-- =============================================================
-- Migration 039: App Settings table for cross-device Owner config
-- (Crew Salary Rules: base rates, grace/penalty, omset bonus)
-- =============================================================

CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_pos_read" ON public.app_settings;
CREATE POLICY "app_settings_pos_read" ON public.app_settings
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  );

DROP POLICY IF EXISTS "app_settings_pos_write" ON public.app_settings;
CREATE POLICY "app_settings_pos_write" ON public.app_settings
  FOR ALL USING (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  );

INSERT INTO public.app_settings (key, value)
VALUES (
  'crew_salary_rules',
  '{
    "studioWeekdayFull": 75000,
    "studioWeekendShift1": 35000,
    "studioWeekendShift2": 35000,
    "studioWeekendFull": 100000,
    "hauseShift1": 60000,
    "hauseShift2": 60000,
    "hauseFullTime": 100000,
    "graceMinutes": 10,
    "penaltyPer10Min": 5000,
    "bonusTargetOmset": 1000000,
    "bonusBaseAmount": 20000,
    "bonusStepOmset": 50000,
    "bonusStepAmount": 5000,
    "hauseBonusWeekdayTarget": 1000000,
    "hauseBonusWeekendTarget": 2000000,
    "hauseBonusFlatAmount": 50000
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;
