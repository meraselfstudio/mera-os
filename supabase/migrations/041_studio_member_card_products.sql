-- =============================================================
-- Migration 041: Add Méra Member Card products to Studio pricelist
-- (`public.products`) so customers (including from Méra Hause)
-- can pay/checkout Member Card at Studio POS (CASH / QRIS) and
-- have it automatically included in Studio Finance & Daily Recap.
-- =============================================================

INSERT INTO public.products (
  nama, kategori, deskripsi, tipe_harga, harga_dasar,
  is_active, max_orang, default_bw, is_addon
)
SELECT
  'Méra Member Card (Baru)',
  'Member Card',
  'Aktivasi Méra Member Card 90 Hari (Baru)',
  'normal',
  50000,
  TRUE,
  1,
  FALSE,
  FALSE
WHERE NOT EXISTS (
  SELECT 1 FROM public.products WHERE nama = 'Méra Member Card (Baru)'
);

INSERT INTO public.products (
  nama, kategori, deskripsi, tipe_harga, harga_dasar,
  is_active, max_orang, default_bw, is_addon
)
SELECT
  'Méra Member Card (Renewal)',
  'Member Card',
  'Perpanjangan Méra Member Card +90 Hari',
  'normal',
  40000,
  TRUE,
  1,
  FALSE,
  FALSE
WHERE NOT EXISTS (
  SELECT 1 FROM public.products WHERE nama = 'Méra Member Card (Renewal)'
);

INSERT INTO public.products (
  nama, kategori, deskripsi, tipe_harga, harga_dasar,
  is_active, max_orang, default_bw, is_addon
)
SELECT
  'Méra Member Card (Early Renewal)',
  'Member Card',
  'Perpanjangan Awal Méra Member Card +90 Hari',
  'normal',
  30000,
  TRUE,
  1,
  FALSE,
  FALSE
WHERE NOT EXISTS (
  SELECT 1 FROM public.products WHERE nama = 'Méra Member Card (Early Renewal)'
);
