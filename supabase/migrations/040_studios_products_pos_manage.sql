-- =============================================================
-- Migration 040: Allow POS/Owner client (x-mera-pos-key) to
-- read all (including inactive), insert, update, and delete
-- Studio rooms (`public.studios`) and Studio products (`public.products`)
-- =============================================================

DROP POLICY IF EXISTS "studios_pos_manage" ON public.studios;
CREATE POLICY "studios_pos_manage" ON public.studios
  FOR ALL USING (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  );

DROP POLICY IF EXISTS "products_pos_manage" ON public.products;
CREATE POLICY "products_pos_manage" ON public.products
  FOR ALL USING (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR public.is_pos_client()
  );
