-- Ensure inventory & recipe tables exist (from 025)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.cafe_ingredients (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Bahan Baku',
  unit TEXT NOT NULL DEFAULT 'pcs',
  current_stock NUMERIC(12, 2) NOT NULL DEFAULT 0,
  minimum_stock NUMERIC(12, 2) NOT NULL DEFAULT 10,
  cost_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cafe_recipes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id TEXT NOT NULL,
  ingredient_id TEXT NOT NULL REFERENCES public.cafe_ingredients(id) ON DELETE CASCADE,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(product_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS public.cafe_stock_mutations (
  id TEXT PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES public.cafe_ingredients(id) ON DELETE CASCADE,
  ingredient_name TEXT,
  type TEXT NOT NULL,
  quantity NUMERIC(12, 2) NOT NULL,
  previous_stock NUMERIC(12, 2) NOT NULL,
  final_stock NUMERIC(12, 2) NOT NULL,
  reference_id TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cafe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_stock_mutations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cafe_ingredients_select" ON public.cafe_ingredients;
CREATE POLICY "cafe_ingredients_select" ON public.cafe_ingredients FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "cafe_ingredients_all" ON public.cafe_ingredients;
CREATE POLICY "cafe_ingredients_all" ON public.cafe_ingredients FOR ALL USING (auth.role() = 'service_role' OR public.is_pos_client());

DROP POLICY IF EXISTS "cafe_recipes_select" ON public.cafe_recipes;
CREATE POLICY "cafe_recipes_select" ON public.cafe_recipes FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "cafe_recipes_all" ON public.cafe_recipes;
CREATE POLICY "cafe_recipes_all" ON public.cafe_recipes FOR ALL USING (auth.role() = 'service_role' OR public.is_pos_client());

DROP POLICY IF EXISTS "cafe_stock_mutations_select" ON public.cafe_stock_mutations;
CREATE POLICY "cafe_stock_mutations_select" ON public.cafe_stock_mutations FOR SELECT USING (auth.role() = 'service_role' OR public.is_pos_client());
DROP POLICY IF EXISTS "cafe_stock_mutations_all" ON public.cafe_stock_mutations;
CREATE POLICY "cafe_stock_mutations_all" ON public.cafe_stock_mutations FOR ALL USING (auth.role() = 'service_role' OR public.is_pos_client());

-- =============================================================
-- Migration 037: Méra Hause Full Master Sync (Google Sheet)
-- 7 Categories, 45 Menus (with HPP), 148 Master Ingredients, 191 BOM Recipes
-- =============================================================

-- 1. Upsert Categories
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('TO-GO', '🥤', 1, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('ESPRESSO', '☕', 2, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('MILK', '🥛', 3, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('REFRESHER', '🍋', 4, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('DESSERT', '🍰', 5, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('SANDWICH', '🥪', 6, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;
INSERT INTO public.cafe_categories (name, icon, sort_order, is_active) VALUES ('SNACK', '🍟', 7, TRUE) ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, is_active = TRUE;

-- 2. Upsert Products by code/name
DO $$
DECLARE v_cat UUID; v_prod UUID;
BEGIN
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'TO-GO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'BOTOL-KS' OR lower(name) = lower('Kopi Susu Botol') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'BOTOL-KS', 'Kopi Susu Botol', 'TO-GO · SKU BOTOL-KS', 23000, 10000, TRUE, 1);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'BOTOL-KS', name = 'Kopi Susu Botol', price = 23000, cost_price = 10000, is_available = TRUE, sort_order = 1 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'TO-GO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'BOTOL-BS' OR lower(name) = lower('Butterscotch Botol') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'BOTOL-BS', 'Butterscotch Botol', 'TO-GO · SKU BOTOL-BS', 23000, 10000, TRUE, 2);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'BOTOL-BS', name = 'Butterscotch Botol', price = 23000, cost_price = 10000, is_available = TRUE, sort_order = 2 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'TO-GO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'BOTOL-GT' OR lower(name) = lower('Green Tea Latte Botol') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'BOTOL-GT', 'Green Tea Latte Botol', 'TO-GO · SKU BOTOL-GT', 23000, 10000, TRUE, 3);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'BOTOL-GT', name = 'Green Tea Latte Botol', price = 23000, cost_price = 10000, is_available = TRUE, sort_order = 3 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' OR lower(name) = lower('Kopi Susu') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-KS', 'Kopi Susu', 'ESPRESSO · SKU ESPRS-KS', 23000, 9500, TRUE, 4);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-KS', name = 'Kopi Susu', price = 23000, cost_price = 9500, is_available = TRUE, sort_order = 4 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' OR lower(name) = lower('Butterscotch') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-BS', 'Butterscotch', 'ESPRESSO · SKU ESPRS-BS', 23000, 12000, TRUE, 5);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-BS', name = 'Butterscotch', price = 23000, cost_price = 12000, is_available = TRUE, sort_order = 5 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' OR lower(name) = lower('Tiramisu') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-TR', 'Tiramisu', 'ESPRESSO · SKU ESPRS-TR', 23000, 11000, TRUE, 6);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-TR', name = 'Tiramisu', price = 23000, cost_price = 11000, is_available = TRUE, sort_order = 6 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-AM' OR lower(name) = lower('Americano') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-AM', 'Americano', 'ESPRESSO · SKU ESPRS-AM', 20000, 8000, TRUE, 7);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-AM', name = 'Americano', price = 20000, cost_price = 8000, is_available = TRUE, sort_order = 7 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' OR lower(name) = lower('Meraricano') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-MR', 'Meraricano', 'ESPRESSO · SKU ESPRS-MR', 23000, 11000, TRUE, 8);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-MR', name = 'Meraricano', price = 23000, cost_price = 11000, is_available = TRUE, sort_order = 8 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' OR lower(name) = lower('Floraricano') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-FR', 'Floraricano', 'ESPRESSO · SKU ESPRS-FR', 23000, 11000, TRUE, 9);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-FR', name = 'Floraricano', price = 23000, cost_price = 11000, is_available = TRUE, sort_order = 9 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' OR lower(name) = lower('Mont Blue') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-MB', 'Mont Blue', 'ESPRESSO · SKU ESPRS-MB', 23000, 8500, TRUE, 10);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-MB', name = 'Mont Blue', price = 23000, cost_price = 8500, is_available = TRUE, sort_order = 10 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'ESPRESSO' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' OR lower(name) = lower('Cloudy Pistachio') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'ESPRS-CP', 'Cloudy Pistachio', 'ESPRESSO · SKU ESPRS-CP', 23000, 8500, TRUE, 11);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'ESPRS-CP', name = 'Cloudy Pistachio', price = 23000, cost_price = 8500, is_available = TRUE, sort_order = 11 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' OR lower(name) = lower('Choco Berries') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-CB', 'Choco Berries', 'MILK · SKU MILK-CB', 23000, 10000, TRUE, 12);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-CB', name = 'Choco Berries', price = 23000, cost_price = 10000, is_available = TRUE, sort_order = 12 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' OR lower(name) = lower('Choco Pistachio') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-CP', 'Choco Pistachio', 'MILK · SKU MILK-CP', 23000, 7000, TRUE, 13);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-CP', name = 'Choco Pistachio', price = 23000, cost_price = 7000, is_available = TRUE, sort_order = 13 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' OR lower(name) = lower('Choco Mint') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-CM', 'Choco Mint', 'MILK · SKU MILK-CM', 23000, 9000, TRUE, 14);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-CM', name = 'Choco Mint', price = 23000, cost_price = 9000, is_available = TRUE, sort_order = 14 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' OR lower(name) = lower('Blueberry Sundae') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-BS', 'Blueberry Sundae', 'MILK · SKU MILK-BS', 23000, 10000, TRUE, 15);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-BS', name = 'Blueberry Sundae', price = 23000, cost_price = 10000, is_available = TRUE, sort_order = 15 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' OR lower(name) = lower('Matcha Latte') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-ML', 'Matcha Latte', 'MILK · SKU MILK-ML', 23000, 8099, TRUE, 16);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-ML', name = 'Matcha Latte', price = 23000, cost_price = 8099, is_available = TRUE, sort_order = 16 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'MILK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' OR lower(name) = lower('Matcha Berries') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'MILK-MB', 'Matcha Berries', 'MILK · SKU MILK-MB', 23000, 12000, TRUE, 17);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'MILK-MB', name = 'Matcha Berries', price = 23000, cost_price = 12000, is_available = TRUE, sort_order = 17 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' OR lower(name) = lower('Tropical Blush') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-TB', 'Tropical Blush', 'REFRESHER · SKU RFRSH-TB', 20000, 5500, TRUE, 18);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-TB', name = 'Tropical Blush', price = 20000, cost_price = 5500, is_available = TRUE, sort_order = 18 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' OR lower(name) = lower('Bloomy Peachy') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-BP', 'Bloomy Peachy', 'REFRESHER · SKU RFRSH-BP', 20000, 7000, TRUE, 19);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-BP', name = 'Bloomy Peachy', price = 20000, cost_price = 7000, is_available = TRUE, sort_order = 19 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' OR lower(name) = lower('Scarlett Peachy') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-SP', 'Scarlett Peachy', 'REFRESHER · SKU RFRSH-SP', 20000, 8000, TRUE, 20);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-SP', name = 'Scarlett Peachy', price = 20000, cost_price = 8000, is_available = TRUE, sort_order = 20 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' OR lower(name) = lower('Mint Bluey') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-MB', 'Mint Bluey', 'REFRESHER · SKU RFRSH-MB', 20000, 7000, TRUE, 21);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-MB', name = 'Mint Bluey', price = 20000, cost_price = 7000, is_available = TRUE, sort_order = 21 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' OR lower(name) = lower('Honey Lemon Tea') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-HLT', 'Honey Lemon Tea', 'REFRESHER · SKU RFRSH-HLT', 20000, 8000, TRUE, 22);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-HLT', name = 'Honey Lemon Tea', price = 20000, cost_price = 8000, is_available = TRUE, sort_order = 22 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' OR lower(name) = lower('Lychee Mint Tea') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-LMT', 'Lychee Mint Tea', 'REFRESHER · SKU RFRSH-LMT', 20000, 7000, TRUE, 23);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-LMT', name = 'Lychee Mint Tea', price = 20000, cost_price = 7000, is_available = TRUE, sort_order = 23 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' OR lower(name) = lower('Green Limuna') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-GL', 'Green Limuna', 'REFRESHER · SKU RFRSH-GL', 20000, 7000, TRUE, 24);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-GL', name = 'Green Limuna', price = 20000, cost_price = 7000, is_available = TRUE, sort_order = 24 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'REFRESHER' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' OR lower(name) = lower('Rosellic') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'RFRSH-RL', 'Rosellic', 'REFRESHER · SKU RFRSH-RL', 20000, 7000, TRUE, 25);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'RFRSH-RL', name = 'Rosellic', price = 20000, cost_price = 7000, is_available = TRUE, sort_order = 25 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-LCC' OR lower(name) = lower('London Choco Cake') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-LCC', 'London Choco Cake', 'DESSERT · SKU DSSRT-LCC', 30000, 21500, TRUE, 26);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-LCC', name = 'London Choco Cake', price = 30000, cost_price = 21500, is_available = TRUE, sort_order = 26 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-BCC' OR lower(name) = lower('Blueberry Cheese Cake') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-BCC', 'Blueberry Cheese Cake', 'DESSERT · SKU DSSRT-BCC', 28000, 16000, TRUE, 27);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-BCC', name = 'Blueberry Cheese Cake', price = 28000, cost_price = 16000, is_available = TRUE, sort_order = 27 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-SCC' OR lower(name) = lower('Strawberry Cheese Cake') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-SCC', 'Strawberry Cheese Cake', 'DESSERT · SKU DSSRT-SCC', 28000, 16000, TRUE, 28);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-SCC', name = 'Strawberry Cheese Cake', price = 28000, cost_price = 16000, is_available = TRUE, sort_order = 28 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-MCC' OR lower(name) = lower('Matcha Cheese Cake') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-MCC', 'Matcha Cheese Cake', 'DESSERT · SKU DSSRT-MCC', 25000, 20000, TRUE, 29);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-MCC', name = 'Matcha Cheese Cake', price = 25000, cost_price = 20000, is_available = TRUE, sort_order = 29 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-BRC' OR lower(name) = lower('Burnt Cheese Cake') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-BRC', 'Burnt Cheese Cake', 'DESSERT · SKU DSSRT-BRC', 23000, 18000, TRUE, 30);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-BRC', name = 'Burnt Cheese Cake', price = 23000, cost_price = 18000, is_available = TRUE, sort_order = 30 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-MMO' OR lower(name) = lower('Meramisu Coffee') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-MMO', 'Meramisu Coffee', 'DESSERT · SKU DSSRT-MMO', 28000, 15000, TRUE, 31);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-MMO', name = 'Meramisu Coffee', price = 28000, cost_price = 15000, is_available = TRUE, sort_order = 31 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-MMB' OR lower(name) = lower('Meramisu Biscoff') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-MMB', 'Meramisu Biscoff', 'DESSERT · SKU DSSRT-MMB', 28000, 15000, TRUE, 32);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-MMB', name = 'Meramisu Biscoff', price = 28000, cost_price = 15000, is_available = TRUE, sort_order = 32 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-MMS' OR lower(name) = lower('Meramisu Strawberry') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-MMS', 'Meramisu Strawberry', 'DESSERT · SKU DSSRT-MMS', 28000, 15000, TRUE, 33);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-MMS', name = 'Meramisu Strawberry', price = 28000, cost_price = 15000, is_available = TRUE, sort_order = 33 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'DESSERT' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'DSSRT-CP' OR lower(name) = lower('Caramel Puding') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'DSSRT-CP', 'Caramel Puding', 'DESSERT · SKU DSSRT-CP', 23000, 15000, TRUE, 34);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'DSSRT-CP', name = 'Caramel Puding', price = 23000, cost_price = 15000, is_available = TRUE, sort_order = 34 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SANDWICH' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' OR lower(name) = lower('Golden Aromatic Sandwich') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNWC-GAS', 'Golden Aromatic Sandwich', 'SANDWICH · SKU SNWC-GAS', 32000, 16500, TRUE, 35);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNWC-GAS', name = 'Golden Aromatic Sandwich', price = 32000, cost_price = 16500, is_available = TRUE, sort_order = 35 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SANDWICH' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' OR lower(name) = lower('Smoky BBQ Sandwich') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNWC-SBS', 'Smoky BBQ Sandwich', 'SANDWICH · SKU SNWC-SBS', 35000, 20000, TRUE, 36);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNWC-SBS', name = 'Smoky BBQ Sandwich', price = 35000, cost_price = 20000, is_available = TRUE, sort_order = 36 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SANDWICH' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' OR lower(name) = lower('Cheesy Bechamel Beef') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNWC-CBB', 'Cheesy Bechamel Beef', 'SANDWICH · SKU SNWC-CBB', 28000, 17500, TRUE, 37);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNWC-CBB', name = 'Cheesy Bechamel Beef', price = 28000, cost_price = 17500, is_available = TRUE, sort_order = 37 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CO' OR lower(name) = lower('Cookies') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-CO', 'Cookies', 'SNACK · SKU SNACK-CO', 15000, 7500, TRUE, 38);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-CO', name = 'Cookies', price = 15000, cost_price = 7500, is_available = TRUE, sort_order = 38 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CGB' OR lower(name) = lower('Crispy Garlic Bread') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-CGB', 'Crispy Garlic Bread', 'SNACK · SKU SNACK-CGB', 23000, 9500, TRUE, 39);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-CGB', name = 'Crispy Garlic Bread', price = 23000, cost_price = 9500, is_available = TRUE, sort_order = 39 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PTT' OR lower(name) = lower('Potato & Friends') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-PTT', 'Potato & Friends', 'SNACK · SKU SNACK-PTT', 25000, 14000, TRUE, 40);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-PTT', name = 'Potato & Friends', price = 25000, cost_price = 14000, is_available = TRUE, sort_order = 40 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-SCC' OR lower(name) = lower('Spicy Chicken Crepe Roll') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-SCC', 'Spicy Chicken Crepe Roll', 'SNACK · SKU SNACK-SCC', 23000, 13500, TRUE, 41);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-SCC', name = 'Spicy Chicken Crepe Roll', price = 23000, cost_price = 13500, is_available = TRUE, sort_order = 41 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-MBS' OR lower(name) = lower('Mozza Beef Spring Roll') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-MBS', 'Mozza Beef Spring Roll', 'SNACK · SKU SNACK-MBS', 25000, 16500, TRUE, 42);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-MBS', name = 'Mozza Beef Spring Roll', price = 25000, cost_price = 16500, is_available = TRUE, sort_order = 42 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' OR lower(name) = lower('Platter Club') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-PLC', 'Platter Club', 'SNACK · SKU SNACK-PLC', 35000, 21500, TRUE, 43);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-PLC', name = 'Platter Club', price = 35000, cost_price = 21500, is_available = TRUE, sort_order = 43 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CL1' OR lower(name) = lower('Air Cleo 750ml') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-CL1', 'Air Cleo 750ml', 'SNACK · SKU SNACK-CL1', 8000, 4500, TRUE, 44);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-CL1', name = 'Air Cleo 750ml', price = 8000, cost_price = 4500, is_available = TRUE, sort_order = 44 WHERE id = v_prod;
  END IF;
  SELECT id INTO v_cat FROM public.cafe_categories WHERE name = 'SNACK' LIMIT 1;
  SELECT id INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CL2' OR lower(name) = lower('Air Cleo 500ml') LIMIT 1;
  IF v_prod IS NULL THEN
    INSERT INTO public.cafe_products (category_id, code, name, description, price, cost_price, is_available, sort_order) VALUES (v_cat, 'SNACK-CL2', 'Air Cleo 500ml', 'SNACK · SKU SNACK-CL2', 5000, 2500, TRUE, 45);
  ELSE
    UPDATE public.cafe_products SET category_id = v_cat, code = 'SNACK-CL2', name = 'Air Cleo 500ml', price = 5000, cost_price = 2500, is_available = TRUE, sort_order = 45 WHERE id = v_prod;
  END IF;
END $$;

-- 3. Upsert Master Ingredients (Bar, Kitchen, Cake)
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-butter-unsalted', 'BAR-BUTTER-UNSALTED', 'Butter (Unsalted) (Blueband Butter)', 'Bar · Bahan Kue & Pemanis', 'gr', 0, 10, 76.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-chocolate-powder', 'BAR-CHOCOLATE-POWDER', 'Chocolate Powder (Mili)', 'Bar · Bahan Kue & Pemanis', 'gr', 0, 10, 67.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-cocoa-powder', 'BAR-COCOA-POWDER', 'Cocoa Powder (Van Houten)', 'Bar · Bahan Kue & Pemanis', 'gr', 0, 10, 256.25, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-garam', 'BAR-GARAM', 'Garam (Kapal)', 'Bar · Bahan Kue & Pemanis', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-gula', 'BAR-GULA', 'Gula (Rose Brand)', 'Bar · Bahan Kue & Pemanis', 'gr', 0, 10, 19.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-madu', 'BAR-MADU', 'Madu (Nutrifarm)', 'Bar · Bahan Kue & Pemanis', 'ml', 0, 10, 110.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-palm-sugar', 'BAR-PALM-SUGAR', 'Palm Sugar (Pigo)', 'Bar · Bahan Kue & Pemanis', 'gr', 0, 10, 28.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pewarna-makanan-biru', 'BAR-PEWARNA-MAKANAN-BIRU', 'Pewarna Makanan Biru (Koepoe Koepoe)', 'Bar · Bahan Kue & Pemanis', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pewarna-makanan-hijau', 'BAR-PEWARNA-MAKANAN-HIJA', 'Pewarna Makanan Hijau (Koepoe Koepoe)', 'Bar · Bahan Kue & Pemanis', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pewarna-makanan-kuning', 'BAR-PEWARNA-MAKANAN-KUNI', 'Pewarna Makanan Kuning (Koepoe Koepoe)', 'Bar · Bahan Kue & Pemanis', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pewarna-makanan-merah', 'BAR-PEWARNA-MAKANAN-MERA', 'Pewarna Makanan Merah (Koepoe Koepoe)', 'Bar · Bahan Kue & Pemanis', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-telur', 'BAR-TELUR', 'Telur (Pasar)', 'Bar · Bahan Kue & Pemanis', 'Butir', 0, 10, 1666.67, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-air-cleo', 'BAR-AIR-CLEO', 'Air Cleo (Cleo)', 'Bar · Bahan Pelengkap', 'ml', 0, 10, 1.05, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-es-batu', 'BAR-ES-BATU', 'Es Batu (Es)', 'Bar · Bahan Pelengkap', 'gr', 0, 10, 1.3, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-blueberry-buah', 'BAR-BLUEBERRY-BUAH', 'Blueberry Buah (Ilham - Frozen)', 'Bar · Buah & Topping', 'gr', 0, 10, 85.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-bunga-rosela', 'BAR-BUNGA-ROSELA', 'Bunga Rosela (Sanrio)', 'Bar · Buah & Topping', 'gr', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-daun-mint', 'BAR-DAUN-MINT', 'Daun Mint (Superindo)', 'Bar · Buah & Topping', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-dried-lemon', 'BAR-DRIED-LEMON', 'Dried Lemon (Arunika)', 'Bar · Buah & Topping', 'gr', 0, 10, 170.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-kacang', 'BAR-KACANG', 'Kacang (Ilham)', 'Bar · Buah & Topping', 'gr', 0, 10, 30.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-leci-buah', 'BAR-LECI-BUAH', 'Leci Buah (Naraya)', 'Bar · Buah & Topping', 'pcs', 0, 10, 2692.31, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lemon-buah', 'BAR-LEMON-BUAH', 'Lemon Buah (Superindo)', 'Bar · Buah & Topping', 'gr', 0, 10, 63.24, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lotus-biscuit', 'BAR-LOTUS-BISCUIT', 'Lotus Biscuit (Lotus)', 'Bar · Buah & Topping', 'gr', 0, 10, 176.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-rosemary', 'BAR-ROSEMARY', 'Rosemary (Gudang Sayur)', 'Bar · Buah & Topping', 'gr', 0, 10, 100.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-strawberry-buah', 'BAR-STRAWBERRY-BUAH', 'Strawberry Buah (Ilham - Frozen)', 'Bar · Buah & Topping', 'gr', 0, 10, 36.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-strawberry-buah-fresh', 'BAR-STRAWBERRY-BUAH-FRES', 'Strawberry Buah Fresh (Barjo)', 'Bar · Buah & Topping', 'pcs', 0, 10, 625.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-creamer-powder', 'BAR-CREAMER-POWDER', 'Creamer Powder (RC-ND-01)', 'Bar · Dairy & Krimer', 'gr', 0, 10, 59.8, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-heavy-cream', 'BAR-HEAVY-CREAM', 'Heavy Cream (Flora)', 'Bar · Dairy & Krimer', 'ml', 0, 10, 65.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-keju-spready', 'BAR-KEJU-SPREADY', 'Keju Spready (Prochiz)', 'Bar · Dairy & Krimer', 'gr', 0, 10, 93.75, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-skm', 'BAR-SKM', 'SKM (Dairy Champ)', 'Bar · Dairy & Krimer', 'ml', 0, 10, 24.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-uht', 'BAR-UHT', 'UHT (Ultra Milk)', 'Bar · Dairy & Krimer', 'ml', 0, 10, 20.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-whip-cream-powder', 'BAR-WHIP-CREAM-POWDER', 'Whip Cream Powder (Rich Creme)', 'Bar · Dairy & Krimer', 'gr', 0, 10, 90.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-arabica-beans', 'BAR-ARABICA-BEANS', 'Arabica Beans (Cherry Ruby)', 'Bar · Kopi & Teh', 'gr', 0, 10, 310.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-black-tea', 'BAR-BLACK-TEA', 'Black Tea (Dandang)', 'Bar · Kopi & Teh', 'pcs', 0, 10, 117.2, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-green-tea-powder', 'BAR-GREEN-TEA-POWDER', 'Green Tea Powder (Chatramue)', 'Bar · Kopi & Teh', 'gr', 0, 10, 300.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-matcha-powder', 'BAR-MATCHA-POWDER', 'Matcha Powder (Krigan)', 'Bar · Kopi & Teh', 'gr', 0, 10, 100.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-robusta-beans', 'BAR-ROBUSTA-BEANS', 'Robusta Beans (Lord RB)', 'Bar · Kopi & Teh', 'gr', 0, 10, 160.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-airis-cream-syrup', 'BAR-AIRIS-CREAM-SYRUP', 'Airis Cream Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-blueberry-syrup', 'BAR-BLUEBERRY-SYRUP', 'Blueberry Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-blueberry-syrup-2', 'BAR-BLUEBERRY-SYRUP-2', 'Blueberry Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lemon-syrup', 'BAR-LEMON-SYRUP', 'Lemon Syrup (Sunquick)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 53.26, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lychee-syrup', 'BAR-LYCHEE-SYRUP', 'Lychee Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-mint-syrup', 'BAR-MINT-SYRUP', 'Mint Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 130.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-nusantara-spice-syrup', 'BAR-NUSANTARA-SPICE-SYRU', 'Nusantara Spice Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-peach-syrup', 'BAR-PEACH-SYRUP', 'Peach Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pistachio-syrup', 'BAR-PISTACHIO-SYRUP', 'Pistachio Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-sakura-syrup', 'BAR-SAKURA-SYRUP', 'Sakura Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-strawberry-syrup', 'BAR-STRAWBERRY-SYRUP', 'Strawberry Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-vanilla-syrup', 'BAR-VANILLA-SYRUP', 'Vanilla Syrup (Delifru)', 'Bar · Sirup & Perisa', 'ml', 0, 10, 115.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-botol-gepeng', 'BAR-BOTOL-GEPENG', 'Botol Gepeng (Botol)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 1950.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-cup-ice', 'BAR-CUP-ICE', 'Cup Ice (Ilham - Frozen)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 1300.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-kantong-plastik', 'BAR-KANTONG-PLASTIK', 'Kantong Plastik (Ilham)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-packaging', 'BAR-PACKAGING', 'Packaging (Nicka Printing)', 'Bar · Kemasan & Perlengkapan', 'Set', 0, 10, 1600.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-plastik-1kg', 'BAR-PLASTIK-1KG', 'Plastik 1kg (Pasar)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-sedotan', 'BAR-SEDOTAN', 'Sedotan (Sedotan)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 200.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-take-away-dessert', 'BAR-TAKE-AWAY-DESSERT', 'Take Away Dessert (Ilham)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-thermal-paper', 'BAR-THERMAL-PAPER', 'Thermal Paper (Anugrah Stationery)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-tisu-meja', 'BAR-TISU-MEJA', 'Tisu Meja (Ilham)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-tisu-toilet', 'BAR-TISU-TOILET', 'Tisu Toilet (Ilham)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-tisu-dapur', 'BAR-TISU-DAPUR', 'Tisu Dapur (Ilham)', 'Bar · Kemasan & Perlengkapan', 'roll', 0, 10, 12000.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-trashbag', 'BAR-TRASHBAG', 'Trashbag (Ilham)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-trashbag-kecil', 'BAR-TRASHBAG-KECIL', 'Trashbag Kecil (DIY)', 'Bar · Kemasan & Perlengkapan', 'pcs', 0, 10, 461.11, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-arabica-espresso', 'BAR-ARABICA-ESPRESSO', 'Arabica Espresso (Prep)', 'Bar · PREP', 'ml', 0, 10, 155.53, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-blueberry-foam', 'BAR-BLUEBERRY-FOAM', 'Blueberry Foam (Prep)', 'Bar · PREP', 'ml', 0, 10, 38.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-blueberry-jam', 'BAR-BLUEBERRY-JAM', 'Blueberry Jam (Prep)', 'Bar · PREP', 'gr', 0, 10, 52.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-butterscotch-sauce', 'BAR-BUTTERSCOTCH-SAUCE', 'Butterscotch Sauce (Prep)', 'Bar · PREP', 'ml', 0, 10, 51.07, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-choco-base', 'BAR-CHOCO-BASE', 'Choco Base (Prep)', 'Bar · PREP', 'ml', 0, 10, 39.77, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-cold-foam', 'BAR-COLD-FOAM', 'Cold Foam (Prep)', 'Bar · PREP', 'ml', 0, 10, 77.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-green-tea', 'BAR-GREEN-TEA', 'Green Tea (Prep)', 'Bar · PREP', 'ml', 0, 10, 76.97, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-krim-meramisu', 'BAR-KRIM-MERAMISU', 'Krim Meramisu (Prep)', 'Bar · PREP', 'ml', 0, 10, 57.76, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lady-finger', 'BAR-LADY-FINGER', 'Lady Finger (Prep)', 'Bar · PREP', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-lemon-sugar', 'BAR-LEMON-SUGAR', 'Lemon Sugar (Prep)', 'Bar · PREP', 'gr', 0, 10, 55.92, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-pistachio-foam', 'BAR-PISTACHIO-FOAM', 'Pistachio Foam (Prep)', 'Bar · PREP', 'ml', 0, 10, 50.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-robusta-espresso', 'BAR-ROBUSTA-ESPRESSO', 'Robusta Espresso (Prep)', 'Bar · PREP', 'ml', 0, 10, 80.53, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-rosella-tea', 'BAR-ROSELLA-TEA', 'Rosella Tea (Prep)', 'Bar · PREP', 'ml', 0, 10, 6.8, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-simple-syrup', 'BAR-SIMPLE-SYRUP', 'Simple Syrup (Prep)', 'Bar · PREP', 'ml', 0, 10, 13.02, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-strawberry-jam', 'BAR-STRAWBERRY-JAM', 'Strawberry Jam (Prep)', 'Bar · PREP', 'gr', 0, 10, 52.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-tea-base', 'BAR-TEA-BASE', 'Tea Base (Prep)', 'Bar · PREP', 'ml', 0, 10, 1.64, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-bar-white-syrup', 'BAR-WHITE-SYRUP', 'White Syrup (Prep)', 'Bar · PREP', 'ml', 0, 10, 37.67, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-baking-powder', 'KIT-BAKING-POWDER', 'Baking Powder (Koepoe Koepoe)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 177.78, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-ragi-instan', 'KIT-RAGI-INSTAN', 'Ragi Instan (Pakmaya)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 82.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-maizena', 'KIT-MAIZENA', 'Maizena (Maizenaku)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 46.67, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-perisa-coklat', 'KIT-PERISA-COKLAT', 'Perisa Coklat (Toeficco)', 'Kitchen · Bahan Kue & Tepung', 'ml', 0, 10, 230.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-perisa-matcha', 'KIT-PERISA-MATCHA', 'Perisa Matcha (Koepoe Koepoe)', 'Kitchen · Bahan Kue & Tepung', 'ml', 0, 10, 300.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-perisa-red-velvet', 'KIT-PERISA-RED-VELVET', 'Perisa Red Velvet (Koepoe Koepoe)', 'Kitchen · Bahan Kue & Tepung', 'ml', 0, 10, 300.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-perisa-vanilla', 'KIT-PERISA-VANILLA', 'Perisa Vanilla (Koepoe Koepoe)', 'Kitchen · Bahan Kue & Tepung', 'ml', 0, 10, 550.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-tepung-kobe', 'KIT-TEPUNG-KOBE', 'Tepung Kobe (Kobe)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 24.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-tepung-sasa', 'KIT-TEPUNG-SASA', 'Tepung Sasa (Sasa)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 25.56, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-tepung-terigu-protein-sedang', 'KIT-TEPUNG-TERIGU-PROTEI', 'Tepung Terigu Protein Sedang (Segitiga Biru)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 12.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-tepung-terigu-protein-tinggi', 'KIT-TEPUNG-TERIGU-PRO-2', 'Tepung Terigu Protein Tinggi (Cakra)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 13.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-gula-halus', 'KIT-GULA-HALUS', 'Gula Halus (Rose Brand)', 'Kitchen · Bahan Kue & Tepung', 'gr', 0, 10, 37.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-bumbu-gulai', 'KIT-BUMBU-GULAI', 'Bumbu Gulai (Bamboe)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 266.67, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-dried-parsley', 'KIT-DRIED-PARSLEY', 'Dried Parsley (Jay''s)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 900.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-oregano', 'KIT-OREGANO', 'Oregano (Koepoe Koepoe)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 900.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-garam', 'KIT-GARAM', 'Garam (Cap Kapal)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 10.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-garlic-powder', 'KIT-GARLIC-POWDER', 'Garlic Powder (Jay''s)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 237.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-lada-putih-bubuk', 'KIT-LADA-PUTIH-BUBUK', 'Lada Putih Bubuk (Ladaku)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 220.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-kaldu-jamur', 'KIT-KALDU-JAMUR', 'Kaldu Jamur (Totole)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 225.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-pala-bubuk', 'KIT-PALA-BUBUK', 'Pala Bubuk (Jay''s)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 292.31, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-masako-ayam', 'KIT-MASAKO-AYAM', 'Masako Ayam (Masako)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 50.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-onion-powder', 'KIT-ONION-POWDER', 'Onion Powder (Jay''s)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 233.33, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-paprika-bubuk', 'KIT-PAPRIKA-BUBUK', 'Paprika Bubuk (Jay''s)', 'Kitchen · Bumbu & Rempah', 'gr', 0, 10, 300.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-brown-sugar', 'KIT-BROWN-SUGAR', 'Brown Sugar (Ricoman)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 55.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-chocochips', 'KIT-CHOCOCHIPS', 'Chocochips (Repack)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 112.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-coklat-batang-diamond', 'KIT-COKLAT-BATANG-DIAMON', 'Coklat Batang Diamond (Diamond)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 56.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-coklat-batang-matcha', 'KIT-COKLAT-BATANG-MATCHA', 'Coklat Batang Matcha (Collata)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 80.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-coklat-batang-putih', 'KIT-COKLAT-BATANG-PUTIH', 'Coklat Batang Putih (Collata)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 80.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-coklat-bubuk', 'KIT-COKLAT-BUBUK', 'Coklat Bubuk (Van Houten)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 100.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-gula', 'KIT-GULA', 'Gula (Rose Brand)', 'Kitchen · Cokelat & Pemanis', 'gr', 0, 10, 19.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-ayam-filet', 'KIT-AYAM-FILET', 'Ayam Filet (Griya Ayam)', 'Kitchen · Daging & Protein', 'gr', 0, 10, 48.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-daging', 'KIT-DAGING', 'Daging (Pasar)', 'Kitchen · Daging & Protein', 'gr', 0, 10, 130.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-telur', 'KIT-TELUR', 'Telur (Pasar)', 'Kitchen · Daging & Protein', 'gr', 0, 10, 27.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-cream-cheese', 'KIT-CREAM-CHEESE', 'Cream Cheese (Anchor)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 165.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-heavy-cream', 'KIT-HEAVY-CREAM', 'Heavy Cream (Flora)', 'Kitchen · Dairy & Keju', 'ml', 0, 10, 65.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-keju-mozarella', 'KIT-KEJU-MOZARELLA', 'Keju Mozarella (Perfetto)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 140.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-keju-quick-melt', 'KIT-KEJU-QUICK-MELT', 'Keju Quick Melt (Prochiz)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 106.25, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-keju-spready', 'KIT-KEJU-SPREADY', 'Keju Spready (Prochiz)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 93.75, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-kental-manis', 'KIT-KENTAL-MANIS', 'Kental Manis (Indomilk)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 32.14, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-margarin', 'KIT-MARGARIN', 'Margarin (Delilen)', 'Kitchen · Dairy & Keju', 'gr', 0, 10, 35.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-susu-uht', 'KIT-SUSU-UHT', 'Susu UHT (Ultra Milk)', 'Kitchen · Dairy & Keju', 'ml', 0, 10, 20.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-yogurt', 'KIT-YOGURT', 'Yogurt (Cimory)', 'Kitchen · Dairy & Keju', 'ml', 0, 10, 83.33, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-hickory-bbq-sauce', 'KIT-HICKORY-BBQ-SAUCE', 'Hickory BBQ Sauce (Kraft)', 'Kitchen · Saus & Minyak', 'gr', 0, 10, 131.05, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-mayo', 'KIT-MAYO', 'Mayo (Mamayo)', 'Kitchen · Saus & Minyak', 'gr', 0, 10, 28.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-minyak', 'KIT-MINYAK', 'Minyak (Sunco)', 'Kitchen · Saus & Minyak', 'ml', 0, 10, 18.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-saus-sambal', 'KIT-SAUS-SAMBAL', 'Saus Sambal (Del Monte)', 'Kitchen · Saus & Minyak', 'gr', 0, 10, 22.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-kentang', 'KIT-KENTANG', 'Kentang (Home)', 'Kitchen · Sayur & Buah', 'gr', 0, 10, 20.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-lemon', 'KIT-LEMON', 'Lemon (Buah)', 'Kitchen · Sayur & Buah', 'gr', 0, 10, 116.67, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-parsley', 'KIT-PARSLEY', 'Parsley (Sayur)', 'Kitchen · Sayur & Buah', 'pax', 0, 10, 200.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-selada', 'KIT-SELADA', 'Selada (Sayur)', 'Kitchen · Sayur & Buah', 'pax', 0, 10, 1000.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-bawang-bombay', 'KIT-BAWANG-BOMBAY', 'Bawang Bombay (Sayur)', 'Kitchen · Sayur & Buah', 'gr', 0, 10, 20.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-air', 'KIT-AIR', 'Air (Cleo)', 'Kitchen · Bahan Pelengkap', 'ml', 0, 10, 1.05, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-tortilla-chips', 'KIT-TORTILLA-CHIPS', 'Tortilla Chips (Pasar)', 'Kitchen · Bahan Pelengkap', 'gr', 0, 10, 130.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-rustic-bread', 'KIT-RUSTIC-BREAD', 'Rustic Bread (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 1858.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-ayam-bumbu-gulai', 'KIT-AYAM-BUMBU-GULAI', 'Ayam Bumbu Gulai (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 6475.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-ground-beef', 'KIT-GROUND-BEEF', 'Ground Beef (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 7120.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-chicken-pok', 'KIT-CHICKEN-POK', 'Chicken Pok (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 5327.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-spicy-chicken-risol', 'KIT-SPICY-CHICKEN-RISOL', 'Spicy Chicken Risol (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 3000.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-mozza-beef-spring-roll', 'KIT-MOZZA-BEEF-SPRING-RO', 'Mozza Beef Spring Roll (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 4000.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-cheese-bomb', 'KIT-CHEESE-BOMB', 'Cheese Bomb (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 2500.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-ranch-sauce', 'KIT-RANCH-SAUCE', 'Ranch Sauce (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 2305.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-bbq-sauce', 'KIT-BBQ-SAUCE', 'BBQ Sauce (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 2305.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-mentai-sauce', 'KIT-MENTAI-SAUCE', 'Mentai Sauce (Prep)', 'Kitchen · PREP', 'gr', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-bechamel-sauce', 'KIT-BECHAMEL-SAUCE', 'Bechamel Sauce (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 2466.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-kitchen-french-fries', 'KIT-FRENCH-FRIES', 'French Fries (PREP)', 'Kitchen · PREP', 'pcs', 0, 10, 5327.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-cake-blueberry-cheese-cake', 'CAK-BLUEBERRY-CHEESE-CAK', 'Blueberry Cheese Cake (Bunda Kika)', 'Cake', 'slice', 0, 10, 15937.5, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-cake-london-choco-cake', 'CAK-LONDON-CHOCO-CAKE', 'London Choco Cake (Bunda Kika)', 'Cake', 'slice', 0, 10, 21250.0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-cake-burnt-cheese-cake', 'CAK-BURNT-CHEESE-CAKE', 'Burnt Cheese Cake', 'Cake', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-cake-iceberg-cheese-cake', 'CAK-ICEBERG-CHEESE-CAKE', 'Iceberg Cheese Cake', 'Cake', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();
INSERT INTO public.cafe_ingredients (id, code, name, category, unit, current_stock, minimum_stock, cost_per_unit, is_active) VALUES ('ing-cake-matcha-cheese-cake', 'CAK-MATCHA-CHEESE-CAKE', 'Matcha Cheese Cake', 'Cake', 'pcs', 0, 10, 0, TRUE) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit, cost_per_unit = EXCLUDED.cost_per_unit, is_active = TRUE, updated_at = NOW();

-- 4. Upsert BOM Recipes (linking cafe_products.id -> cafe_ingredients.id)
DO $$
DECLARE v_prod TEXT;
BEGIN
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-robusta-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-simple-syrup', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-KS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-vanilla-syrup', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-robusta-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-krim-meramisu', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cocoa-powder', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-TR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lady-finger', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-butterscotch-sauce', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-robusta-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lotus-biscuit', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-AM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-arabica-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-AM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-AM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-arabica-beans', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-AM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-arabica-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-peach-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-madu', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-dried-lemon', 2.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-arabica-espresso', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-sakura-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-madu', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-bunga-rosela', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-FR' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-packaging', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-robusta-espresso', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-syrup', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-buah', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-robusta-espresso', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-pistachio-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'ESPRS-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-kacang', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-syrup', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-choco-base', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-buah-fresh', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-choco-base', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-pistachio-foam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-kacang', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cocoa-powder', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-choco-base', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-mint-syrup', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-CM' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-daun-mint', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-BS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-buah', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-simple-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 80.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-ML' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-green-tea', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-white-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-uht', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-green-tea', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-cold-foam', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'MILK-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-buah-fresh', 0.5) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-sakura-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-peach-syrup', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-rosella-tea', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-sugar', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-daun-mint', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-TB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-syrup', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-peach-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-tea-base', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-BP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-buah', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-syrup', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-peach-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-tea-base', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-strawberry-buah-fresh', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-SP' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-rosemary', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-jam', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-syrup', 15.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-syrup', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-mint-syrup', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-blueberry-buah', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-daun-mint', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-MB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-syrup', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-madu', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-tea-base', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-sugar', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-HLT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-simple-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-green-tea', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-sugar', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-GL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lemon-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lychee-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-mint-syrup', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-tea-base', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 50.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-leci-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-LMT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-daun-mint', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-lychee-syrup', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-rosella-tea', 40.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-es-batu', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-air-cleo', 100.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-leci-buah', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-bunga-rosela', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'RFRSH-RL' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-bar-rosemary', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-rustic-bread', 2.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ayam-bumbu-gulai', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-keju-quick-melt', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-margarin', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-selada', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-GAS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-dried-parsley', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-rustic-bread', 2.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ground-beef', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-keju-mozarella', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-margarin', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-selada', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-dried-parsley', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-SBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-bbq-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-rustic-bread', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-margarin', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ground-beef', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-keju-mozarella', 20.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-saus-sambal', 10.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-dried-parsley', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNWC-CBB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-bechamel-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CGB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-rustic-bread', 2.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CGB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-bechamel-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CGB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-margarin', 5.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-CGB' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-dried-parsley', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-chicken-pok', 0.5) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-french-fries', 0.5) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-cheese-bomb', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-tortilla-chips', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ranch-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PLC' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-saus-sambal', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PTT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-chicken-pok', 0.5) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PTT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-french-fries', 1.5) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PTT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ranch-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-PTT' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-saus-sambal', 30.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-MBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-mozza-beef-spring-roll', 3.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
  SELECT id::text INTO v_prod FROM public.cafe_products WHERE code = 'SNACK-MBS' LIMIT 1;
  IF v_prod IS NOT NULL THEN
    INSERT INTO public.cafe_recipes (product_id, ingredient_id, quantity) VALUES (v_prod, 'ing-kitchen-ranch-sauce', 1.0) ON CONFLICT (product_id, ingredient_id) DO UPDATE SET quantity = EXCLUDED.quantity;
  END IF;
END $$;
