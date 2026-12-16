-- ============================================================================
-- Migration 035: Allow members to update their own avatar_url safely
-- ============================================================================

DROP FUNCTION IF EXISTS public.update_mera_member_avatar(UUID, DATE, TEXT);
DROP FUNCTION IF EXISTS public.update_mera_member_avatar(UUID, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.update_mera_member_avatar(
    p_member_id UUID,
    p_birth_date TEXT,
    p_avatar_url TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_avatar_url IS NULL OR length(trim(p_avatar_url)) = 0 THEN
        RETURN FALSE;
    END IF;

    UPDATE public.mera_members
    SET avatar_url = p_avatar_url
    WHERE id = p_member_id
      AND birth_date = p_birth_date::date;

    RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_mera_member_avatar(UUID, TEXT, TEXT)
    TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
