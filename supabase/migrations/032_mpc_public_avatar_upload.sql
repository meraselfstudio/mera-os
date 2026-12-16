-- ============================================================================
-- Migration 032: Allow Public Initial Avatar Upload on Méra Member Card Sign-Up
--
-- Extends storage.objects INSERT policy on bucket `member-avatars` so new
-- members can upload their compressed profile photo to `avatars/*` during
-- self-registration (in addition to `receipts/*` for receipt OCR claims).
-- ============================================================================

DROP POLICY IF EXISTS "member_avatars_receipts_and_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "member_avatars_public_insert" ON storage.objects;

CREATE POLICY "member_avatars_public_insert"
    ON storage.objects FOR INSERT
    TO public
    WITH CHECK (
        bucket_id = 'member-avatars'
        AND (
            (storage.foldername(name))[1] IN ('avatars', 'receipts')
            OR auth.role() IN ('service_role', 'authenticated')
            OR public.is_pos_client()
        )
    );
