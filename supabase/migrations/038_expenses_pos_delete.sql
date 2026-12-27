-- =============================================================
-- Migration 038: Allow POS clients (crew & owner) to delete
-- erroneous expense records from POS Méra Hause / Studio
-- =============================================================

DROP POLICY IF EXISTS "expenses_service_delete" ON public.expenses;
CREATE POLICY "expenses_pos_delete" ON public.expenses
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  );
