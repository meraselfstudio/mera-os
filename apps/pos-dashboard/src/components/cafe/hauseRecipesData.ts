export interface HauseMasterIngredient {
  id: string
  code: string
  name: string
  brand: string
  station: 'BAR' | 'KITCHEN' | 'CAKE'
  category: string
  pack_size: number
  unit: string
  pack_price: number
  cost_per_unit: number
}

export interface HauseRecipeIngredient {
  name: string
  item_price: number
  pack_size: number
  pack_unit: string
  qty: number
  qty_raw: string
  unit: string
  cost: number
}

export interface HauseRecipeCard {
  id: string
  title: string
  station: 'BAR' | 'KITCHEN' | 'BAKING'
  is_prep: boolean
  image_url?: string
  ingredients: HauseRecipeIngredient[]
  ingredient_cost: number
  tax_service: number
  cost_price: number
  selling_price: number
  margin: number
  yield_size: string
  yield_unit: string
  pax: number
  instructions: string[]
}

export const HAUSE_MASTER_INGREDIENTS: HauseMasterIngredient[] = [
  {
    "id": "ing-bar-butter-unsalted",
    "code": "BAR-BUTTER-UNSALTED",
    "name": "Butter (Unsalted)",
    "brand": "Blueband Butter",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 76000,
    "cost_per_unit": 76.0
  },
  {
    "id": "ing-bar-chocolate-powder",
    "code": "BAR-CHOCOLATE-POWDER",
    "name": "Chocolate Powder",
    "brand": "Mili",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 67000,
    "cost_per_unit": 67.0
  },
  {
    "id": "ing-bar-cocoa-powder",
    "code": "BAR-COCOA-POWDER",
    "name": "Cocoa Powder",
    "brand": "Van Houten",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 80.0,
    "unit": "gr",
    "pack_price": 20500,
    "cost_per_unit": 256.25
  },
  {
    "id": "ing-bar-garam",
    "code": "BAR-GARAM",
    "name": "Garam",
    "brand": "Kapal",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-gula",
    "code": "BAR-GULA",
    "name": "Gula",
    "brand": "Rose Brand",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 19000,
    "cost_per_unit": 19.0
  },
  {
    "id": "ing-bar-madu",
    "code": "BAR-MADU",
    "name": "Madu",
    "brand": "Nutrifarm",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 500.0,
    "unit": "ml",
    "pack_price": 55000,
    "cost_per_unit": 110.0
  },
  {
    "id": "ing-bar-palm-sugar",
    "code": "BAR-PALM-SUGAR",
    "name": "Palm Sugar",
    "brand": "Pigo",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 28000,
    "cost_per_unit": 28.0
  },
  {
    "id": "ing-bar-pewarna-makanan-biru",
    "code": "BAR-PEWARNA-MAKANAN-BIRU",
    "name": "Pewarna Makanan Biru",
    "brand": "Koepoe Koepoe",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-pewarna-makanan-hijau",
    "code": "BAR-PEWARNA-MAKANAN-HIJA",
    "name": "Pewarna Makanan Hijau",
    "brand": "Koepoe Koepoe",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-pewarna-makanan-kuning",
    "code": "BAR-PEWARNA-MAKANAN-KUNI",
    "name": "Pewarna Makanan Kuning",
    "brand": "Koepoe Koepoe",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-pewarna-makanan-merah",
    "code": "BAR-PEWARNA-MAKANAN-MERA",
    "name": "Pewarna Makanan Merah",
    "brand": "Koepoe Koepoe",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-telur",
    "code": "BAR-TELUR",
    "name": "Telur",
    "brand": "Pasar",
    "station": "BAR",
    "category": "Bar · Bahan Kue & Pemanis",
    "pack_size": 15.0,
    "unit": "Butir",
    "pack_price": 25000,
    "cost_per_unit": 1666.67
  },
  {
    "id": "ing-bar-air-cleo",
    "code": "BAR-AIR-CLEO",
    "name": "Air Cleo",
    "brand": "Cleo",
    "station": "BAR",
    "category": "Bar · Bahan Pelengkap",
    "pack_size": 19000.0,
    "unit": "ml",
    "pack_price": 20000,
    "cost_per_unit": 1.05
  },
  {
    "id": "ing-bar-es-batu",
    "code": "BAR-ES-BATU",
    "name": "Es Batu",
    "brand": "Es",
    "station": "BAR",
    "category": "Bar · Bahan Pelengkap",
    "pack_size": 5000.0,
    "unit": "gr",
    "pack_price": 6500,
    "cost_per_unit": 1.3
  },
  {
    "id": "ing-bar-blueberry-buah",
    "code": "BAR-BLUEBERRY-BUAH",
    "name": "Blueberry Buah",
    "brand": "Ilham - Frozen",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 85000,
    "cost_per_unit": 85.0
  },
  {
    "id": "ing-bar-bunga-rosela",
    "code": "BAR-BUNGA-ROSELA",
    "name": "Bunga Rosela",
    "brand": "Sanrio",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 100.0,
    "unit": "gr",
    "pack_price": 11500,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-daun-mint",
    "code": "BAR-DAUN-MINT",
    "name": "Daun Mint",
    "brand": "Superindo",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-dried-lemon",
    "code": "BAR-DRIED-LEMON",
    "name": "Dried Lemon",
    "brand": "Arunika",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 85000,
    "cost_per_unit": 170.0
  },
  {
    "id": "ing-bar-kacang",
    "code": "BAR-KACANG",
    "name": "Kacang",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 7500,
    "cost_per_unit": 30.0
  },
  {
    "id": "ing-bar-leci-buah",
    "code": "BAR-LECI-BUAH",
    "name": "Leci Buah",
    "brand": "Naraya",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 13.0,
    "unit": "pcs",
    "pack_price": 35000,
    "cost_per_unit": 2692.31
  },
  {
    "id": "ing-bar-lemon-buah",
    "code": "BAR-LEMON-BUAH",
    "name": "Lemon Buah",
    "brand": "Superindo",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 340.0,
    "unit": "gr",
    "pack_price": 21500,
    "cost_per_unit": 63.24
  },
  {
    "id": "ing-bar-lotus-biscuit",
    "code": "BAR-LOTUS-BISCUIT",
    "name": "Lotus Biscuit",
    "brand": "Lotus",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 44000,
    "cost_per_unit": 176.0
  },
  {
    "id": "ing-bar-rosemary",
    "code": "BAR-ROSEMARY",
    "name": "Rosemary",
    "brand": "Gudang Sayur",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 100.0,
    "unit": "gr",
    "pack_price": 10000,
    "cost_per_unit": 100.0
  },
  {
    "id": "ing-bar-strawberry-buah",
    "code": "BAR-STRAWBERRY-BUAH",
    "name": "Strawberry Buah",
    "brand": "Ilham - Frozen",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 36000,
    "cost_per_unit": 36.0
  },
  {
    "id": "ing-bar-strawberry-buah-fresh",
    "code": "BAR-STRAWBERRY-BUAH-FRES",
    "name": "Strawberry Buah Fresh",
    "brand": "Barjo",
    "station": "BAR",
    "category": "Bar · Buah & Topping",
    "pack_size": 40.0,
    "unit": "pcs",
    "pack_price": 25000,
    "cost_per_unit": 625.0
  },
  {
    "id": "ing-bar-creamer-powder",
    "code": "BAR-CREAMER-POWDER",
    "name": "Creamer Powder",
    "brand": "RC-ND-01",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 12000.0,
    "unit": "gr",
    "pack_price": 717600,
    "cost_per_unit": 59.8
  },
  {
    "id": "ing-bar-heavy-cream",
    "code": "BAR-HEAVY-CREAM",
    "name": "Heavy Cream",
    "brand": "Flora",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 65000,
    "cost_per_unit": 65.0
  },
  {
    "id": "ing-bar-keju-spready",
    "code": "BAR-KEJU-SPREADY",
    "name": "Keju Spready",
    "brand": "Prochiz",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 160.0,
    "unit": "gr",
    "pack_price": 15000,
    "cost_per_unit": 93.75
  },
  {
    "id": "ing-bar-skm",
    "code": "BAR-SKM",
    "name": "SKM",
    "brand": "Dairy Champ",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 2500.0,
    "unit": "ml",
    "pack_price": 60000,
    "cost_per_unit": 24.0
  },
  {
    "id": "ing-bar-uht",
    "code": "BAR-UHT",
    "name": "UHT",
    "brand": "Ultra Milk",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 20000,
    "cost_per_unit": 20.0
  },
  {
    "id": "ing-bar-whip-cream-powder",
    "code": "BAR-WHIP-CREAM-POWDER",
    "name": "Whip Cream Powder",
    "brand": "Rich Creme",
    "station": "BAR",
    "category": "Bar · Dairy & Krimer",
    "pack_size": 800.0,
    "unit": "gr",
    "pack_price": 72000,
    "cost_per_unit": 90.0
  },
  {
    "id": "ing-bar-arabica-beans",
    "code": "BAR-ARABICA-BEANS",
    "name": "Arabica Beans",
    "brand": "Cherry Ruby",
    "station": "BAR",
    "category": "Bar · Kopi & Teh",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 310000,
    "cost_per_unit": 310.0
  },
  {
    "id": "ing-bar-black-tea",
    "code": "BAR-BLACK-TEA",
    "name": "Black Tea",
    "brand": "Dandang",
    "station": "BAR",
    "category": "Bar · Kopi & Teh",
    "pack_size": 100.0,
    "unit": "pcs",
    "pack_price": 11720,
    "cost_per_unit": 117.2
  },
  {
    "id": "ing-bar-green-tea-powder",
    "code": "BAR-GREEN-TEA-POWDER",
    "name": "Green Tea Powder",
    "brand": "Chatramue",
    "station": "BAR",
    "category": "Bar · Kopi & Teh",
    "pack_size": 200.0,
    "unit": "gr",
    "pack_price": 60000,
    "cost_per_unit": 300.0
  },
  {
    "id": "ing-bar-matcha-powder",
    "code": "BAR-MATCHA-POWDER",
    "name": "Matcha Powder",
    "brand": "Krigan",
    "station": "BAR",
    "category": "Bar · Kopi & Teh",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 100000,
    "cost_per_unit": 100.0
  },
  {
    "id": "ing-bar-robusta-beans",
    "code": "BAR-ROBUSTA-BEANS",
    "name": "Robusta Beans",
    "brand": "Lord RB",
    "station": "BAR",
    "category": "Bar · Kopi & Teh",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 160000,
    "cost_per_unit": 160.0
  },
  {
    "id": "ing-bar-airis-cream-syrup",
    "code": "BAR-AIRIS-CREAM-SYRUP",
    "name": "Airis Cream Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-blueberry-syrup",
    "code": "BAR-BLUEBERRY-SYRUP",
    "name": "Blueberry Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-blueberry-syrup-2",
    "code": "BAR-BLUEBERRY-SYRUP-2",
    "name": "Blueberry Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-lemon-syrup",
    "code": "BAR-LEMON-SYRUP",
    "name": "Lemon Syrup",
    "brand": "Sunquick",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 460.0,
    "unit": "ml",
    "pack_price": 24500,
    "cost_per_unit": 53.26
  },
  {
    "id": "ing-bar-lychee-syrup",
    "code": "BAR-LYCHEE-SYRUP",
    "name": "Lychee Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-mint-syrup",
    "code": "BAR-MINT-SYRUP",
    "name": "Mint Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 500.0,
    "unit": "ml",
    "pack_price": 65000,
    "cost_per_unit": 130.0
  },
  {
    "id": "ing-bar-nusantara-spice-syrup",
    "code": "BAR-NUSANTARA-SPICE-SYRU",
    "name": "Nusantara Spice Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-peach-syrup",
    "code": "BAR-PEACH-SYRUP",
    "name": "Peach Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-pistachio-syrup",
    "code": "BAR-PISTACHIO-SYRUP",
    "name": "Pistachio Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-sakura-syrup",
    "code": "BAR-SAKURA-SYRUP",
    "name": "Sakura Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-strawberry-syrup",
    "code": "BAR-STRAWBERRY-SYRUP",
    "name": "Strawberry Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-vanilla-syrup",
    "code": "BAR-VANILLA-SYRUP",
    "name": "Vanilla Syrup",
    "brand": "Delifru",
    "station": "BAR",
    "category": "Bar · Sirup & Perisa",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 115000,
    "cost_per_unit": 115.0
  },
  {
    "id": "ing-bar-botol-gepeng",
    "code": "BAR-BOTOL-GEPENG",
    "name": "Botol Gepeng",
    "brand": "Botol",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 100.0,
    "unit": "pcs",
    "pack_price": 195000,
    "cost_per_unit": 1950.0
  },
  {
    "id": "ing-bar-cup-ice",
    "code": "BAR-CUP-ICE",
    "name": "Cup Ice",
    "brand": "Ilham - Frozen",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 1300,
    "cost_per_unit": 1300.0
  },
  {
    "id": "ing-bar-kantong-plastik",
    "code": "BAR-KANTONG-PLASTIK",
    "name": "Kantong Plastik",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-packaging",
    "code": "BAR-PACKAGING",
    "name": "Packaging",
    "brand": "Nicka Printing",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 1.0,
    "unit": "Set",
    "pack_price": 1600,
    "cost_per_unit": 1600.0
  },
  {
    "id": "ing-bar-plastik-1kg",
    "code": "BAR-PLASTIK-1KG",
    "name": "Plastik 1kg",
    "brand": "Pasar",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-sedotan",
    "code": "BAR-SEDOTAN",
    "name": "Sedotan",
    "brand": "Sedotan",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 200,
    "cost_per_unit": 200.0
  },
  {
    "id": "ing-bar-take-away-dessert",
    "code": "BAR-TAKE-AWAY-DESSERT",
    "name": "Take Away Dessert",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-thermal-paper",
    "code": "BAR-THERMAL-PAPER",
    "name": "Thermal Paper",
    "brand": "Anugrah Stationery",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 44000,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-tisu-meja",
    "code": "BAR-TISU-MEJA",
    "name": "Tisu Meja",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-tisu-toilet",
    "code": "BAR-TISU-TOILET",
    "name": "Tisu Toilet",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-tisu-dapur",
    "code": "BAR-TISU-DAPUR",
    "name": "Tisu Dapur",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 3.0,
    "unit": "roll",
    "pack_price": 36000,
    "cost_per_unit": 12000.0
  },
  {
    "id": "ing-bar-trashbag",
    "code": "BAR-TRASHBAG",
    "name": "Trashbag",
    "brand": "Ilham",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 12.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-trashbag-kecil",
    "code": "BAR-TRASHBAG-KECIL",
    "name": "Trashbag Kecil",
    "brand": "DIY",
    "station": "BAR",
    "category": "Bar · Kemasan & Perlengkapan",
    "pack_size": 90.0,
    "unit": "pcs",
    "pack_price": 41500,
    "cost_per_unit": 461.11
  },
  {
    "id": "ing-bar-arabica-espresso",
    "code": "BAR-ARABICA-ESPRESSO",
    "name": "Arabica Espresso",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 30.0,
    "unit": "ml",
    "pack_price": 4666,
    "cost_per_unit": 155.53
  },
  {
    "id": "ing-bar-blueberry-foam",
    "code": "BAR-BLUEBERRY-FOAM",
    "name": "Blueberry Foam",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 50.0,
    "unit": "ml",
    "pack_price": 1925,
    "cost_per_unit": 38.5
  },
  {
    "id": "ing-bar-blueberry-jam",
    "code": "BAR-BLUEBERRY-JAM",
    "name": "Blueberry Jam",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 52000,
    "cost_per_unit": 52.0
  },
  {
    "id": "ing-bar-butterscotch-sauce",
    "code": "BAR-BUTTERSCOTCH-SAUCE",
    "name": "Butterscotch Sauce",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1500.0,
    "unit": "ml",
    "pack_price": 76608,
    "cost_per_unit": 51.07
  },
  {
    "id": "ing-bar-choco-base",
    "code": "BAR-CHOCO-BASE",
    "name": "Choco Base",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 120.0,
    "unit": "ml",
    "pack_price": 4772,
    "cost_per_unit": 39.77
  },
  {
    "id": "ing-bar-cold-foam",
    "code": "BAR-COLD-FOAM",
    "name": "Cold Foam",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 50.0,
    "unit": "ml",
    "pack_price": 3850,
    "cost_per_unit": 77.0
  },
  {
    "id": "ing-bar-green-tea",
    "code": "BAR-GREEN-TEA",
    "name": "Green Tea",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 800.0,
    "unit": "ml",
    "pack_price": 61579,
    "cost_per_unit": 76.97
  },
  {
    "id": "ing-bar-krim-meramisu",
    "code": "BAR-KRIM-MERAMISU",
    "name": "Krim Meramisu",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1500.0,
    "unit": "ml",
    "pack_price": 86642,
    "cost_per_unit": 57.76
  },
  {
    "id": "ing-bar-lady-finger",
    "code": "BAR-LADY-FINGER",
    "name": "Lady Finger",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 20.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-bar-lemon-sugar",
    "code": "BAR-LEMON-SUGAR",
    "name": "Lemon Sugar",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 27960,
    "cost_per_unit": 55.92
  },
  {
    "id": "ing-bar-pistachio-foam",
    "code": "BAR-PISTACHIO-FOAM",
    "name": "Pistachio Foam",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 50.0,
    "unit": "ml",
    "pack_price": 2500,
    "cost_per_unit": 50.0
  },
  {
    "id": "ing-bar-robusta-espresso",
    "code": "BAR-ROBUSTA-ESPRESSO",
    "name": "Robusta Espresso",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 30.0,
    "unit": "ml",
    "pack_price": 2416,
    "cost_per_unit": 80.53
  },
  {
    "id": "ing-bar-rosella-tea",
    "code": "BAR-ROSELLA-TEA",
    "name": "Rosella Tea",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 6803,
    "cost_per_unit": 6.8
  },
  {
    "id": "ing-bar-simple-syrup",
    "code": "BAR-SIMPLE-SYRUP",
    "name": "Simple Syrup",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1500.0,
    "unit": "ml",
    "pack_price": 19526,
    "cost_per_unit": 13.02
  },
  {
    "id": "ing-bar-strawberry-jam",
    "code": "BAR-STRAWBERRY-JAM",
    "name": "Strawberry Jam",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 52000,
    "cost_per_unit": 52.0
  },
  {
    "id": "ing-bar-tea-base",
    "code": "BAR-TEA-BASE",
    "name": "Tea Base",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 1639,
    "cost_per_unit": 1.64
  },
  {
    "id": "ing-bar-white-syrup",
    "code": "BAR-WHITE-SYRUP",
    "name": "White Syrup",
    "brand": "Prep",
    "station": "BAR",
    "category": "Bar · PREP",
    "pack_size": 1500.0,
    "unit": "ml",
    "pack_price": 56500,
    "cost_per_unit": 37.67
  },
  {
    "id": "ing-kitchen-baking-powder",
    "code": "KIT-BAKING-POWDER",
    "name": "Baking Powder",
    "brand": "Koepoe Koepoe",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 45.0,
    "unit": "gr",
    "pack_price": 8000,
    "cost_per_unit": 177.78
  },
  {
    "id": "ing-kitchen-ragi-instan",
    "code": "KIT-RAGI-INSTAN",
    "name": "Ragi Instan",
    "brand": "Pakmaya",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 41000,
    "cost_per_unit": 82.0
  },
  {
    "id": "ing-kitchen-maizena",
    "code": "KIT-MAIZENA",
    "name": "Maizena",
    "brand": "Maizenaku",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 750.0,
    "unit": "gr",
    "pack_price": 35000,
    "cost_per_unit": 46.67
  },
  {
    "id": "ing-kitchen-perisa-coklat",
    "code": "KIT-PERISA-COKLAT",
    "name": "Perisa Coklat",
    "brand": "Toeficco",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 100.0,
    "unit": "ml",
    "pack_price": 23000,
    "cost_per_unit": 230.0
  },
  {
    "id": "ing-kitchen-perisa-matcha",
    "code": "KIT-PERISA-MATCHA",
    "name": "Perisa Matcha",
    "brand": "Koepoe Koepoe",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 60.0,
    "unit": "ml",
    "pack_price": 18000,
    "cost_per_unit": 300.0
  },
  {
    "id": "ing-kitchen-perisa-red-velvet",
    "code": "KIT-PERISA-RED-VELVET",
    "name": "Perisa Red Velvet",
    "brand": "Koepoe Koepoe",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 60.0,
    "unit": "ml",
    "pack_price": 18000,
    "cost_per_unit": 300.0
  },
  {
    "id": "ing-kitchen-perisa-vanilla",
    "code": "KIT-PERISA-VANILLA",
    "name": "Perisa Vanilla",
    "brand": "Koepoe Koepoe",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 20.0,
    "unit": "ml",
    "pack_price": 11000,
    "cost_per_unit": 550.0
  },
  {
    "id": "ing-kitchen-tepung-kobe",
    "code": "KIT-TEPUNG-KOBE",
    "name": "Tepung Kobe",
    "brand": "Kobe",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 24500,
    "cost_per_unit": 24.5
  },
  {
    "id": "ing-kitchen-tepung-sasa",
    "code": "KIT-TEPUNG-SASA",
    "name": "Tepung Sasa",
    "brand": "Sasa",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 900.0,
    "unit": "gr",
    "pack_price": 23000,
    "cost_per_unit": 25.56
  },
  {
    "id": "ing-kitchen-tepung-terigu-protein-sedang",
    "code": "KIT-TEPUNG-TERIGU-PROTEI",
    "name": "Tepung Terigu Protein Sedang",
    "brand": "Segitiga Biru",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 12500,
    "cost_per_unit": 12.5
  },
  {
    "id": "ing-kitchen-tepung-terigu-protein-tinggi",
    "code": "KIT-TEPUNG-TERIGU-PRO-2",
    "name": "Tepung Terigu Protein Tinggi",
    "brand": "Cakra",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 13500,
    "cost_per_unit": 13.5
  },
  {
    "id": "ing-kitchen-gula-halus",
    "code": "KIT-GULA-HALUS",
    "name": "Gula Halus",
    "brand": "Rose Brand",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Kue & Tepung",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 18500,
    "cost_per_unit": 37.0
  },
  {
    "id": "ing-kitchen-bumbu-gulai",
    "code": "KIT-BUMBU-GULAI",
    "name": "Bumbu Gulai",
    "brand": "Bamboe",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 30.0,
    "unit": "gr",
    "pack_price": 8000,
    "cost_per_unit": 266.67
  },
  {
    "id": "ing-kitchen-dried-parsley",
    "code": "KIT-DRIED-PARSLEY",
    "name": "Dried Parsley",
    "brand": "Jay's",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 20.0,
    "unit": "gr",
    "pack_price": 18000,
    "cost_per_unit": 900.0
  },
  {
    "id": "ing-kitchen-oregano",
    "code": "KIT-OREGANO",
    "name": "Oregano",
    "brand": "Koepoe Koepoe",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 20.0,
    "unit": "gr",
    "pack_price": 18000,
    "cost_per_unit": 900.0
  },
  {
    "id": "ing-kitchen-garam",
    "code": "KIT-GARAM",
    "name": "Garam",
    "brand": "Cap Kapal",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 5000,
    "cost_per_unit": 10.0
  },
  {
    "id": "ing-kitchen-garlic-powder",
    "code": "KIT-GARLIC-POWDER",
    "name": "Garlic Powder",
    "brand": "Jay's",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 80.0,
    "unit": "gr",
    "pack_price": 19000,
    "cost_per_unit": 237.5
  },
  {
    "id": "ing-kitchen-lada-putih-bubuk",
    "code": "KIT-LADA-PUTIH-BUBUK",
    "name": "Lada Putih Bubuk",
    "brand": "Ladaku",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 50.0,
    "unit": "gr",
    "pack_price": 11000,
    "cost_per_unit": 220.0
  },
  {
    "id": "ing-kitchen-kaldu-jamur",
    "code": "KIT-KALDU-JAMUR",
    "name": "Kaldu Jamur",
    "brand": "Totole",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 80.0,
    "unit": "gr",
    "pack_price": 18000,
    "cost_per_unit": 225.0
  },
  {
    "id": "ing-kitchen-pala-bubuk",
    "code": "KIT-PALA-BUBUK",
    "name": "Pala Bubuk",
    "brand": "Jay's",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 65.0,
    "unit": "gr",
    "pack_price": 19000,
    "cost_per_unit": 292.31
  },
  {
    "id": "ing-kitchen-masako-ayam",
    "code": "KIT-MASAKO-AYAM",
    "name": "Masako Ayam",
    "brand": "Masako",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 100.0,
    "unit": "gr",
    "pack_price": 5000,
    "cost_per_unit": 50.0
  },
  {
    "id": "ing-kitchen-onion-powder",
    "code": "KIT-ONION-POWDER",
    "name": "Onion Powder",
    "brand": "Jay's",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 90.0,
    "unit": "gr",
    "pack_price": 21000,
    "cost_per_unit": 233.33
  },
  {
    "id": "ing-kitchen-paprika-bubuk",
    "code": "KIT-PAPRIKA-BUBUK",
    "name": "Paprika Bubuk",
    "brand": "Jay's",
    "station": "KITCHEN",
    "category": "Kitchen · Bumbu & Rempah",
    "pack_size": 70.0,
    "unit": "gr",
    "pack_price": 21000,
    "cost_per_unit": 300.0
  },
  {
    "id": "ing-kitchen-brown-sugar",
    "code": "KIT-BROWN-SUGAR",
    "name": "Brown Sugar",
    "brand": "Ricoman",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 55000,
    "cost_per_unit": 55.0
  },
  {
    "id": "ing-kitchen-chocochips",
    "code": "KIT-CHOCOCHIPS",
    "name": "Chocochips",
    "brand": "Repack",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 28000,
    "cost_per_unit": 112.0
  },
  {
    "id": "ing-kitchen-coklat-batang-diamond",
    "code": "KIT-COKLAT-BATANG-DIAMON",
    "name": "Coklat Batang Diamond",
    "brand": "Diamond",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 56000,
    "cost_per_unit": 56.0
  },
  {
    "id": "ing-kitchen-coklat-batang-matcha",
    "code": "KIT-COKLAT-BATANG-MATCHA",
    "name": "Coklat Batang Matcha",
    "brand": "Collata",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 200.0,
    "unit": "gr",
    "pack_price": 16000,
    "cost_per_unit": 80.0
  },
  {
    "id": "ing-kitchen-coklat-batang-putih",
    "code": "KIT-COKLAT-BATANG-PUTIH",
    "name": "Coklat Batang Putih",
    "brand": "Collata",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 200.0,
    "unit": "gr",
    "pack_price": 16000,
    "cost_per_unit": 80.0
  },
  {
    "id": "ing-kitchen-coklat-bubuk",
    "code": "KIT-COKLAT-BUBUK",
    "name": "Coklat Bubuk",
    "brand": "Van Houten",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 25000,
    "cost_per_unit": 100.0
  },
  {
    "id": "ing-kitchen-gula",
    "code": "KIT-GULA",
    "name": "Gula",
    "brand": "Rose Brand",
    "station": "KITCHEN",
    "category": "Kitchen · Cokelat & Pemanis",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 19000,
    "cost_per_unit": 19.0
  },
  {
    "id": "ing-kitchen-ayam-filet",
    "code": "KIT-AYAM-FILET",
    "name": "Ayam Filet",
    "brand": "Griya Ayam",
    "station": "KITCHEN",
    "category": "Kitchen · Daging & Protein",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 48000,
    "cost_per_unit": 48.0
  },
  {
    "id": "ing-kitchen-daging",
    "code": "KIT-DAGING",
    "name": "Daging",
    "brand": "Pasar",
    "station": "KITCHEN",
    "category": "Kitchen · Daging & Protein",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 130000,
    "cost_per_unit": 130.0
  },
  {
    "id": "ing-kitchen-telur",
    "code": "KIT-TELUR",
    "name": "Telur",
    "brand": "Pasar",
    "station": "KITCHEN",
    "category": "Kitchen · Daging & Protein",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 27000,
    "cost_per_unit": 27.0
  },
  {
    "id": "ing-kitchen-cream-cheese",
    "code": "KIT-CREAM-CHEESE",
    "name": "Cream Cheese",
    "brand": "Anchor",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 165000,
    "cost_per_unit": 165.0
  },
  {
    "id": "ing-kitchen-heavy-cream",
    "code": "KIT-HEAVY-CREAM",
    "name": "Heavy Cream",
    "brand": "Flora",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 65000,
    "cost_per_unit": 65.0
  },
  {
    "id": "ing-kitchen-keju-mozarella",
    "code": "KIT-KEJU-MOZARELLA",
    "name": "Keju Mozarella",
    "brand": "Perfetto",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 35000,
    "cost_per_unit": 140.0
  },
  {
    "id": "ing-kitchen-keju-quick-melt",
    "code": "KIT-KEJU-QUICK-MELT",
    "name": "Keju Quick Melt",
    "brand": "Prochiz",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 160.0,
    "unit": "gr",
    "pack_price": 17000,
    "cost_per_unit": 106.25
  },
  {
    "id": "ing-kitchen-keju-spready",
    "code": "KIT-KEJU-SPREADY",
    "name": "Keju Spready",
    "brand": "Prochiz",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 160.0,
    "unit": "gr",
    "pack_price": 15000,
    "cost_per_unit": 93.75
  },
  {
    "id": "ing-kitchen-kental-manis",
    "code": "KIT-KENTAL-MANIS",
    "name": "Kental Manis",
    "brand": "Indomilk",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 560.0,
    "unit": "gr",
    "pack_price": 18000,
    "cost_per_unit": 32.14
  },
  {
    "id": "ing-kitchen-margarin",
    "code": "KIT-MARGARIN",
    "name": "Margarin",
    "brand": "Delilen",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 35000,
    "cost_per_unit": 35.0
  },
  {
    "id": "ing-kitchen-susu-uht",
    "code": "KIT-SUSU-UHT",
    "name": "Susu UHT",
    "brand": "Ultra Milk",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 20000,
    "cost_per_unit": 20.0
  },
  {
    "id": "ing-kitchen-yogurt",
    "code": "KIT-YOGURT",
    "name": "Yogurt",
    "brand": "Cimory",
    "station": "KITCHEN",
    "category": "Kitchen · Dairy & Keju",
    "pack_size": 120.0,
    "unit": "ml",
    "pack_price": 10000,
    "cost_per_unit": 83.33
  },
  {
    "id": "ing-kitchen-hickory-bbq-sauce",
    "code": "KIT-HICKORY-BBQ-SAUCE",
    "name": "Hickory BBQ Sauce",
    "brand": "Kraft",
    "station": "KITCHEN",
    "category": "Kitchen · Saus & Minyak",
    "pack_size": 496.0,
    "unit": "gr",
    "pack_price": 65000,
    "cost_per_unit": 131.05
  },
  {
    "id": "ing-kitchen-mayo",
    "code": "KIT-MAYO",
    "name": "Mayo",
    "brand": "Mamayo",
    "station": "KITCHEN",
    "category": "Kitchen · Saus & Minyak",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 28000,
    "cost_per_unit": 28.0
  },
  {
    "id": "ing-kitchen-minyak",
    "code": "KIT-MINYAK",
    "name": "Minyak",
    "brand": "Sunco",
    "station": "KITCHEN",
    "category": "Kitchen · Saus & Minyak",
    "pack_size": 1000.0,
    "unit": "ml",
    "pack_price": 18000,
    "cost_per_unit": 18.0
  },
  {
    "id": "ing-kitchen-saus-sambal",
    "code": "KIT-SAUS-SAMBAL",
    "name": "Saus Sambal",
    "brand": "Del Monte",
    "station": "KITCHEN",
    "category": "Kitchen · Saus & Minyak",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 22000,
    "cost_per_unit": 22.0
  },
  {
    "id": "ing-kitchen-kentang",
    "code": "KIT-KENTANG",
    "name": "Kentang",
    "brand": "Home",
    "station": "KITCHEN",
    "category": "Kitchen · Sayur & Buah",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 20000,
    "cost_per_unit": 20.0
  },
  {
    "id": "ing-kitchen-lemon",
    "code": "KIT-LEMON",
    "name": "Lemon",
    "brand": "Buah",
    "station": "KITCHEN",
    "category": "Kitchen · Sayur & Buah",
    "pack_size": 300.0,
    "unit": "gr",
    "pack_price": 35000,
    "cost_per_unit": 116.67
  },
  {
    "id": "ing-kitchen-parsley",
    "code": "KIT-PARSLEY",
    "name": "Parsley",
    "brand": "Sayur",
    "station": "KITCHEN",
    "category": "Kitchen · Sayur & Buah",
    "pack_size": 1.0,
    "unit": "pax",
    "pack_price": 200,
    "cost_per_unit": 200.0
  },
  {
    "id": "ing-kitchen-selada",
    "code": "KIT-SELADA",
    "name": "Selada",
    "brand": "Sayur",
    "station": "KITCHEN",
    "category": "Kitchen · Sayur & Buah",
    "pack_size": 1.0,
    "unit": "pax",
    "pack_price": 1000,
    "cost_per_unit": 1000.0
  },
  {
    "id": "ing-kitchen-bawang-bombay",
    "code": "KIT-BAWANG-BOMBAY",
    "name": "Bawang Bombay",
    "brand": "Sayur",
    "station": "KITCHEN",
    "category": "Kitchen · Sayur & Buah",
    "pack_size": 250.0,
    "unit": "gr",
    "pack_price": 5000,
    "cost_per_unit": 20.0
  },
  {
    "id": "ing-kitchen-air",
    "code": "KIT-AIR",
    "name": "Air",
    "brand": "Cleo",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Pelengkap",
    "pack_size": 19000.0,
    "unit": "ml",
    "pack_price": 20000,
    "cost_per_unit": 1.05
  },
  {
    "id": "ing-kitchen-tortilla-chips",
    "code": "KIT-TORTILLA-CHIPS",
    "name": "Tortilla Chips",
    "brand": "Pasar",
    "station": "KITCHEN",
    "category": "Kitchen · Bahan Pelengkap",
    "pack_size": 500.0,
    "unit": "gr",
    "pack_price": 65000,
    "cost_per_unit": 130.0
  },
  {
    "id": "ing-kitchen-rustic-bread",
    "code": "KIT-RUSTIC-BREAD",
    "name": "Rustic Bread",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 1858,
    "cost_per_unit": 1858.0
  },
  {
    "id": "ing-kitchen-ayam-bumbu-gulai",
    "code": "KIT-AYAM-BUMBU-GULAI",
    "name": "Ayam Bumbu Gulai",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 6475,
    "cost_per_unit": 6475.0
  },
  {
    "id": "ing-kitchen-ground-beef",
    "code": "KIT-GROUND-BEEF",
    "name": "Ground Beef",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 7120,
    "cost_per_unit": 7120.0
  },
  {
    "id": "ing-kitchen-chicken-pok",
    "code": "KIT-CHICKEN-POK",
    "name": "Chicken Pok",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 5327,
    "cost_per_unit": 5327.0
  },
  {
    "id": "ing-kitchen-spicy-chicken-risol",
    "code": "KIT-SPICY-CHICKEN-RISOL",
    "name": "Spicy Chicken Risol",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 3000,
    "cost_per_unit": 3000.0
  },
  {
    "id": "ing-kitchen-mozza-beef-spring-roll",
    "code": "KIT-MOZZA-BEEF-SPRING-RO",
    "name": "Mozza Beef Spring Roll",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 4000,
    "cost_per_unit": 4000.0
  },
  {
    "id": "ing-kitchen-cheese-bomb",
    "code": "KIT-CHEESE-BOMB",
    "name": "Cheese Bomb",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 2500,
    "cost_per_unit": 2500.0
  },
  {
    "id": "ing-kitchen-ranch-sauce",
    "code": "KIT-RANCH-SAUCE",
    "name": "Ranch Sauce",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 2305,
    "cost_per_unit": 2305.0
  },
  {
    "id": "ing-kitchen-bbq-sauce",
    "code": "KIT-BBQ-SAUCE",
    "name": "BBQ Sauce",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 2305,
    "cost_per_unit": 2305.0
  },
  {
    "id": "ing-kitchen-mentai-sauce",
    "code": "KIT-MENTAI-SAUCE",
    "name": "Mentai Sauce",
    "brand": "Prep",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1000.0,
    "unit": "gr",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-kitchen-bechamel-sauce",
    "code": "KIT-BECHAMEL-SAUCE",
    "name": "Bechamel Sauce",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 2466,
    "cost_per_unit": 2466.0
  },
  {
    "id": "ing-kitchen-french-fries",
    "code": "KIT-FRENCH-FRIES",
    "name": "French Fries",
    "brand": "PREP",
    "station": "KITCHEN",
    "category": "Kitchen · PREP",
    "pack_size": 1.0,
    "unit": "pcs",
    "pack_price": 5327,
    "cost_per_unit": 5327.0
  },
  {
    "id": "ing-cake-blueberry-cheese-cake",
    "code": "CAK-BLUEBERRY-CHEESE-CAK",
    "name": "Blueberry Cheese Cake",
    "brand": "Bunda Kika",
    "station": "CAKE",
    "category": "Cake",
    "pack_size": 8.0,
    "unit": "slice",
    "pack_price": 127500,
    "cost_per_unit": 15937.5
  },
  {
    "id": "ing-cake-london-choco-cake",
    "code": "CAK-LONDON-CHOCO-CAKE",
    "name": "London Choco Cake",
    "brand": "Bunda Kika",
    "station": "CAKE",
    "category": "Cake",
    "pack_size": 8.0,
    "unit": "slice",
    "pack_price": 170000,
    "cost_per_unit": 21250.0
  },
  {
    "id": "ing-cake-burnt-cheese-cake",
    "code": "CAK-BURNT-CHEESE-CAKE",
    "name": "Burnt Cheese Cake",
    "brand": "",
    "station": "CAKE",
    "category": "Cake",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-cake-iceberg-cheese-cake",
    "code": "CAK-ICEBERG-CHEESE-CAKE",
    "name": "Iceberg Cheese Cake",
    "brand": "",
    "station": "CAKE",
    "category": "Cake",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  },
  {
    "id": "ing-cake-matcha-cheese-cake",
    "code": "CAK-MATCHA-CHEESE-CAKE",
    "name": "Matcha Cheese Cake",
    "brand": "",
    "station": "CAKE",
    "category": "Cake",
    "pack_size": 0.0,
    "unit": "pcs",
    "pack_price": 0,
    "cost_per_unit": 0
  }
]

export const HAUSE_RECIPE_CARDS: HauseRecipeCard[] = [
  {
    "id": "rcp-bar-kopi-susu-m-ra",
    "title": "Kopi Susu Méra",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 1600
      },
      {
        "name": "Robusta Espresso",
        "item_price": 2416,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 2416
      },
      {
        "name": "Simple Syrup",
        "item_price": 19526,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "ml",
        "cost": 65
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1540
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      }
    ],
    "ingredient_cost": 8481,
    "tax_service": 1000,
    "cost_price": 9481,
    "selling_price": 23000,
    "margin": 13519,
    "yield_size": "266",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 30ml White Syrup dan 5ml Simple Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 80ml UHT",
      "Masukkan 30ml Robusta Espresso",
      "Kocok Cold Foam dalam botol lalu Tuangkan 20 ml di atas gelas"
    ],
    "image_url": "/recipes/kopi-susu-mera.webp"
  },
  {
    "id": "rcp-bar-tiramisu-latte",
    "title": "Tiramisu Latte",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Vanilla Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1150
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 1600
      },
      {
        "name": "Robusta Espresso",
        "item_price": 2416,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 2416
      },
      {
        "name": "Krim Meramisu",
        "item_price": 86642,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1155
      },
      {
        "name": "Cocoa Powder",
        "item_price": 20500,
        "pack_size": 80.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 769
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      },
      {
        "name": "Lady Finger",
        "item_price": 0,
        "pack_size": 20.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 0
      }
    ],
    "ingredient_cost": 9950,
    "tax_service": 1000,
    "cost_price": 10950,
    "selling_price": 23000,
    "margin": 12050,
    "yield_size": "275",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 30ml White Syrup dan 10ml Vanilla Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 80ml UHT, Masukkan 30ml Robusta Espresso",
      "Masukkan 20ml Krim Meramisu",
      "Taburi Krim Meramisu dengan Cocoa Powder",
      "Taruh 1 Lady Finger di atas gelas"
    ],
    "image_url": "/recipes/tiramisu-latte.webp"
  },
  {
    "id": "rcp-bar-butterscotch",
    "title": "Butterscotch",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Butterscotch Sauce",
        "item_price": 76608,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1532
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 1600
      },
      {
        "name": "Robusta Espresso",
        "item_price": 2416,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 2416
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1540
      },
      {
        "name": "Lotus Biscuit",
        "item_price": 44000,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 880
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      }
    ],
    "ingredient_cost": 10828,
    "tax_service": 1000,
    "cost_price": 11828,
    "selling_price": 23000,
    "margin": 11172,
    "yield_size": "296",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 15ml Butterscotch Sauce ke Dinding Gelas",
      "Masukkan 30ml White Syrup dan 15ml Butterscotch Sauce kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 80ml UHT",
      "Masukkan 30ml Robusta Espresso",
      "Kocok Cold Foam dalam botol lalu tuangkan 20ml di atas gelas",
      "Taburi atau hias dengan 5gr Lotus Biscuit di atasnya"
    ],
    "image_url": "/recipes/butterscotch.webp"
  },
  {
    "id": "rcp-bar-americano",
    "title": "Americano",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Arabica Espresso",
        "item_price": 4666,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 4666
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 84
      },
      {
        "name": "Arabica Beans",
        "item_price": 310000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 310
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      }
    ],
    "ingredient_cost": 6660,
    "tax_service": 1000,
    "cost_price": 7660,
    "selling_price": 20000,
    "margin": 12340,
    "yield_size": "112",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 80ml Air Cleo kedalam gelas",
      "Tambahkan 30ml Arabica Espresso",
      "Sajikan dengan 1gr Arabica Beans sebagai garnish (opsional)"
    ],
    "image_url": "/recipes/americano.webp"
  },
  {
    "id": "rcp-bar-meraricano",
    "title": "Meraricano",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Arabica Espresso",
        "item_price": 4666,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 4666
      },
      {
        "name": "Peach Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Madu",
        "item_price": 55000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1100
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 84
      },
      {
        "name": "Dried Lemon",
        "item_price": 85000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "gr",
        "cost": 340
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      }
    ],
    "ingredient_cost": 10090,
    "tax_service": 1000,
    "cost_price": 11090,
    "selling_price": 23000,
    "margin": 11910,
    "yield_size": "143",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Isi gelas Espresso kecil dengan 10ml Madu dan 20ml Peach Syrup",
      "Lakukan Pull Shot Arabica Espresso di Gelas berisi Madu dan Sirup",
      "Aduk rata lalu Masukkan kedalam Shaker yang berisi Es Batu lalu Shake",
      "Isi penuh gelas Serving dengan Es Batu",
      "Masukkan Campuran dari Shaker kedalam gelas",
      "Tambahkan Es Batu jika gelas kurang penuh",
      "Tambahkan Dried Lemon di atas gelas sebagai garnish"
    ],
    "image_url": "/recipes/meraricano.webp"
  },
  {
    "id": "rcp-bar-floraricano",
    "title": "Floraricano",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Arabica Espresso",
        "item_price": 4666,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 4666
      },
      {
        "name": "Sakura Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Madu",
        "item_price": 55000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1100
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 84
      },
      {
        "name": "Bunga Rosela",
        "item_price": 11500,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 575
      },
      {
        "name": "Packaging",
        "item_price": 1600,
        "pack_size": 1.0,
        "pack_unit": "Set",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "Set",
        "cost": 1600
      }
    ],
    "ingredient_cost": 10325,
    "tax_service": 1000,
    "cost_price": 11325,
    "selling_price": 23000,
    "margin": 11675,
    "yield_size": "146",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Isi gelas Espresso kecil dengan 10ml Madu dan 20ml Sakura Syrup",
      "Lakukan Pull Shot Arabica Espresso di Gelas berisi Madu dan Sirup",
      "Aduk rata lalu Masukkan kedalam Shaker yang berisi Es Batu lalu Shake",
      "Isi penuh gelas dengan Es Batu Oleskan Madu untuk menempel bunga Rosela",
      "Masukkan Campuran dari Shaker kedalam gelas",
      "Tambahkan Es Batu jika gelas kurang penuh",
      "Tempel bunga Rosela ke dinding gelas seperti di Gambar"
    ],
    "image_url": "/recipes/floraricano.webp"
  },
  {
    "id": "rcp-bar-mont-blue",
    "title": "Mont Blue",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Robusta Espresso",
        "item_price": 2416,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1208
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 42
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Blueberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 3080
      },
      {
        "name": "Blueberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1150
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 200
      },
      {
        "name": "Blueberry Buah",
        "item_price": 85000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 425
      }
    ],
    "ingredient_cost": 7275,
    "tax_service": 1000,
    "cost_price": 8275,
    "selling_price": 23000,
    "margin": 14725,
    "yield_size": "240",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 15ml Robusta Espresso dan 40ml Air Cleo",
      "Masukkan 20gr Blueberry Jam dan 10ml Blueberry Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 40ml Cold Foam, 10ml Blueberry Syrup, 10ml UHT ke Gelas kecil",
      "Froth menggunakan Frother sampai mengembang",
      "Tuang perlahan Blueberry Cold Foam kedalam Gelas",
      "Tusuk 2 Buah Blueberry dan Taruh diatas Foam Sebagai Garnish"
    ],
    "image_url": "/recipes/mont-blue.webp"
  },
  {
    "id": "rcp-bar-cloudy-pistachio",
    "title": "Cloudy Pistachio",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Robusta Espresso",
        "item_price": 2416,
        "pack_size": 30.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1208
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 42
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Pistachio Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 3080
      },
      {
        "name": "Pistachio Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1150
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 200
      },
      {
        "name": "Kacang",
        "item_price": 7500,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 150
      }
    ],
    "ingredient_cost": 8260,
    "tax_service": 1000,
    "cost_price": 9260,
    "selling_price": 23000,
    "margin": 13740,
    "yield_size": "240",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 15ml Robusta Espresso dan 40ml Air Cleo",
      "Masukkan 10ml Pistachio Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Froth Ulang dan Tuangkan 40ml Pistachio Cold Foam kedalam gelas",
      "Taburkan Kacang diatas Pistachio Cold Foam"
    ],
    "image_url": "/recipes/cloudy-pistachio.webp"
  },
  {
    "id": "rcp-bar-choco-berries",
    "title": "Choco Berries",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Strawberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Strawberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1725
      },
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 753
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 1000
      },
      {
        "name": "Choco Base",
        "item_price": 4772,
        "pack_size": 120.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 1591
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1540
      },
      {
        "name": "Strawberry Buah Fresh",
        "item_price": 25000,
        "pack_size": 40.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 625
      }
    ],
    "ingredient_cost": 8404,
    "tax_service": 1000,
    "cost_price": 9404,
    "selling_price": 23000,
    "margin": 13596,
    "yield_size": "266",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Strawberry Jam dan 15ml Strawberry Syrup pada gelas",
      "Masukkan 20ml White Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 50ml UHT dan 40ml Choco Base",
      "Kocok Cold Foam dalam botol lalu tuangkan 20ml di atas gelas",
      "Potong 1 buah Strawbery dan tusuk lalu taruh di atas Cold Foam"
    ],
    "image_url": "/recipes/choco-berries.webp"
  },
  {
    "id": "rcp-bar-choco-pistachio",
    "title": "Choco Pistachio",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 1000
      },
      {
        "name": "Choco Base",
        "item_price": 4772,
        "pack_size": 120.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 1591
      },
      {
        "name": "Pistachio Foam",
        "item_price": 2500,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1000
      },
      {
        "name": "Kacang",
        "item_price": 7500,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 600
      },
      {
        "name": "Cocoa Powder",
        "item_price": 20500,
        "pack_size": 80.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 769
      }
    ],
    "ingredient_cost": 6219,
    "tax_service": 1000,
    "cost_price": 7219,
    "selling_price": 23000,
    "margin": 15781,
    "yield_size": "263",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Tempelkan Kacang kebibir gelas menggunakan madu",
      "Masukkan 30ml White Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 50ml UHT dan 40ml Choco Base",
      "Tuangkan sisa 20ml Pistachio Cold Foam di atas gelas",
      "Taburi dengan Cocoa Powder di atasnya"
    ],
    "image_url": "/recipes/choco-pistachio.webp"
  },
  {
    "id": "rcp-bar-choco-mint",
    "title": "Choco Mint",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 1000
      },
      {
        "name": "Choco Base",
        "item_price": 4772,
        "pack_size": 120.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 1591
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 3080
      },
      {
        "name": "Mint Syrup",
        "item_price": 65000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "ml",
        "cost": 650
      },
      {
        "name": "Daun Mint",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "",
        "cost": 0
      }
    ],
    "ingredient_cost": 7581,
    "tax_service": 1000,
    "cost_price": 8581,
    "selling_price": 23000,
    "margin": 14419,
    "yield_size": "266",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 30ml White Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 50ml UHT dan 40ml Choco Base",
      "Masukkan 40ml Cold Foam, 5ml Mint Syrup, 10ml UHT ke Gelas kecil",
      "Froth menggunakan Frother sampai mengembang",
      "Tuang perlahan Mint Cold Foam kedalam Gelas",
      "Tambahkan Daun Mint diatas Foam Sebagai Garnish"
    ],
    "image_url": "/recipes/choco-mint.webp"
  },
  {
    "id": "rcp-bar-blueberry-sundae",
    "title": "Blueberry Sundae",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Blueberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Blueberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 753
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 1000
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1540
      },
      {
        "name": "Blueberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1150
      },
      {
        "name": "Blueberry Buah",
        "item_price": 85000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 255
      }
    ],
    "ingredient_cost": 8168,
    "tax_service": 1000,
    "cost_price": 9168,
    "selling_price": 23000,
    "margin": 13832,
    "yield_size": "243",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Blueberry Jam dan 10ml Blueberry Syrup pada gelas",
      "Masukkan 20ml White Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu dan Masukkan 50ml UHT",
      "Masukkan 40ml Cold Foam, 10ml Blueberry Syrup, 10ml UHT ke Gelas kecil",
      "Froth menggunakan Frother sampai mengembang",
      "Tuang perlahan Blueberry Cold Foam kedalam Gelas",
      "Taruh Buah Blueberry diatas Foam Sebagai Garnish"
    ],
    "image_url": "/recipes/blueberry-sundae.webp"
  },
  {
    "id": "rcp-bar-matcha-latte",
    "title": "Matcha Latte",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Simple Syrup",
        "item_price": 19526,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 391
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 1600
      },
      {
        "name": "Green Tea",
        "item_price": 61579,
        "pack_size": 800.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 3849
      }
    ],
    "ingredient_cost": 7099,
    "tax_service": 1000,
    "cost_price": 8099,
    "selling_price": 23000,
    "margin": 14901,
    "yield_size": "290",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 30ml White Syrup dan 30ml Simple Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 80ml UHT",
      "Tuangkan 50ml Green Tea di atasnya"
    ],
    "image_url": "/recipes/matcha-latte.webp"
  },
  {
    "id": "rcp-bar-matcha-berries",
    "title": "Matcha Berries",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Strawberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "White Syrup",
        "item_price": 56500,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1130
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 600
      },
      {
        "name": "Green Tea",
        "item_price": 61579,
        "pack_size": 800.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 3849
      },
      {
        "name": "Cold Foam",
        "item_price": 3850,
        "pack_size": 50.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 3080
      },
      {
        "name": "Strawberry Buah Fresh",
        "item_price": 25000,
        "pack_size": 40.0,
        "pack_unit": "pcs",
        "qty": 0.5,
        "qty_raw": "0.5",
        "unit": "pcs",
        "cost": 312
      }
    ],
    "ingredient_cost": 10141,
    "tax_service": 1000,
    "cost_price": 11141,
    "selling_price": 23000,
    "margin": 11859,
    "yield_size": "270.5",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Strawberry Jam pada gelas dan masukkan 30ml White Syrup",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 30ml UHT",
      "Tuangkan 50ml Green Tea",
      "Kocok Cold Foam dalam botol lalu tuangkan 40ml di atas gelas",
      "Taburi 1 pcs Strawberry Buah Fresh (potong kecil) di atasnya"
    ],
    "image_url": "/recipes/matcha-berries.webp"
  },
  {
    "id": "rcp-bar-tropical-blush",
    "title": "Tropical Blush",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Sakura Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Peach Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "ml",
        "cost": 1150
      },
      {
        "name": "Rosella Tea",
        "item_price": 6803,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 272
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Lemon Sugar",
        "item_price": 27960,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 559
      },
      {
        "name": "Daun Mint",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Lemon Buah",
        "item_price": 21500,
        "pack_size": 340.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 63
      }
    ],
    "ingredient_cost": 4527,
    "tax_service": 1000,
    "cost_price": 5527,
    "selling_price": 20000,
    "margin": 14473,
    "yield_size": "232",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 20ml Sakura Syrup, 10ml Peach dan 40ml Rosella Tea",
      "Kedalam shaker berisi Es Batu secukupnya lalu Shake",
      "Tuang semua kedalam gelas dan tambahkan Es Batu agar Penuh",
      "Tambahkan 2 sdt Lemon Sugar dan Lemon Slice kedalam gelas",
      "Daun Mint sebagai garnish"
    ],
    "image_url": "/recipes/tropical-blush.webp"
  },
  {
    "id": "rcp-bar-bloomy-peachy",
    "title": "Bloomy Peachy",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Blueberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Blueberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1725
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Peach Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Tea Base",
        "item_price": 1639,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 66
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Blueberry Buah",
        "item_price": 85000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 255
      },
      {
        "name": "Rosemary",
        "item_price": 10000,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      }
    ],
    "ingredient_cost": 5568,
    "tax_service": 1000,
    "cost_price": 6568,
    "selling_price": 20000,
    "margin": 13432,
    "yield_size": "248",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Blueberry Jam dan 15ml Blueberry Syrup pada gelas",
      "Masukkan 20ml Peach Syrup kedalam gelas",
      "Masukkan 40ml Tea Base",
      "Isi penuh gelas dengan Es Batu dan tambahkan air agar penuh",
      "Tambahkan Blueberry Buah dan Rosemary sebagai garnish"
    ],
    "image_url": "/recipes/bloomy-peachy.webp"
  },
  {
    "id": "rcp-bar-scarlett-peachy",
    "title": "Scarlett Peachy",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Strawberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Strawberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1725
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Peach Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Tea Base",
        "item_price": 1639,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 66
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Strawberry Buah Fresh",
        "item_price": 25000,
        "pack_size": 40.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 625
      },
      {
        "name": "Rosemary",
        "item_price": 10000,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 100
      }
    ],
    "ingredient_cost": 6038,
    "tax_service": 1000,
    "cost_price": 7038,
    "selling_price": 20000,
    "margin": 12962,
    "yield_size": "247",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Strawberry Jam dan 15ml Strawberry Syrup pada gelas",
      "Masukkan 20ml Peach Syrup kedalam gelas",
      "Masukkan 40ml Tea Base",
      "Isi penuh gelas dengan Es Batu dan tambahkan air agar penuh",
      "Tambahkan Strawberry Buah Fresh dan Rosemary sebagai garnish"
    ],
    "image_url": "/recipes/scarlett-peachy.webp"
  },
  {
    "id": "rcp-bar-mint-bluey",
    "title": "Mint Bluey",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Blueberry Jam",
        "item_price": 52000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1040
      },
      {
        "name": "Blueberry Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 1725
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Lemon Syrup",
        "item_price": 24500,
        "pack_size": 460.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 1598
      },
      {
        "name": "Mint Syrup",
        "item_price": 65000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "ml",
        "cost": 650
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Blueberry Buah",
        "item_price": 85000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 255
      },
      {
        "name": "Daun Mint",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Lemon Buah",
        "item_price": 21500,
        "pack_size": 340.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 63
      }
    ],
    "ingredient_cost": 5514,
    "tax_service": 1000,
    "cost_price": 6514,
    "selling_price": 20000,
    "margin": 13486,
    "yield_size": "225",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Oleskan 20gr Blueberry Jam dan 15ml Blueberry Syrup pada gelas",
      "Masukkan 30ml Lemon Syrup dan 5ml Mint Syrup kedalam gelas",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 50ml Air Cleo",
      "Tambahkan 2 sdt Lemon Sugar dan Lemon Slice kedalam gelas",
      "Daun Mint dan Buah Blueberry sebagai garnish"
    ],
    "image_url": "/recipes/mint-bluey.webp"
  },
  {
    "id": "rcp-bar-honey-lemon-tea",
    "title": "Honey Lemon Tea",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Lemon Syrup",
        "item_price": 24500,
        "pack_size": 460.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 2663
      },
      {
        "name": "Madu",
        "item_price": 55000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2200
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Tea Base",
        "item_price": 1639,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "ml",
        "cost": 164
      },
      {
        "name": "Lemon Sugar",
        "item_price": 27960,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 1118
      },
      {
        "name": "Lemon Buah",
        "item_price": 21500,
        "pack_size": 340.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 63
      }
    ],
    "ingredient_cost": 6339,
    "tax_service": 1000,
    "cost_price": 7339,
    "selling_price": 20000,
    "margin": 12661,
    "yield_size": "291",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 10ml Air panas dan 20ml Madu kedalam gelas lalu aduk rata",
      "Masukkan 50ml Lemon Syrup",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 100ml Tea Base lalu aduk rata",
      "Tambahkan 2 sdt Lemon Sugar dan Lemon Slice kedalam gelas",
      "Tambahkan Rosemary sebagai garnish"
    ],
    "image_url": "/recipes/honey-lemon-tea.webp"
  },
  {
    "id": "rcp-bar-green-limuna",
    "title": "Green Limuna",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Lemon Syrup",
        "item_price": 24500,
        "pack_size": 460.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 1065
      },
      {
        "name": "Simple Syrup",
        "item_price": 19526,
        "pack_size": 1500.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 260
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Green Tea",
        "item_price": 61579,
        "pack_size": 800.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 3849
      },
      {
        "name": "Lemon Sugar",
        "item_price": 27960,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 559
      },
      {
        "name": "Lemon Buah",
        "item_price": 21500,
        "pack_size": 340.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 63
      }
    ],
    "ingredient_cost": 5979,
    "tax_service": 1000,
    "cost_price": 6979,
    "selling_price": 20000,
    "margin": 13021,
    "yield_size": "251",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 20ml Lemon Syrup, 20ml Simple Syrup",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 50ml Air Cleo",
      "Tuangkan 50ml Green Tea di atasnya",
      "Tambahkan 2 sdt Lemon Sugar dan Lemon Slice kedalam gelas"
    ],
    "image_url": "/recipes/green-limuna.webp"
  },
  {
    "id": "rcp-bar-lychee-mint-tea",
    "title": "Lychee Mint Tea",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Lychee Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Mint Syrup",
        "item_price": 65000,
        "pack_size": 500.0,
        "pack_unit": "ml",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "ml",
        "cost": 650
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Tea Base",
        "item_price": 1639,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "ml",
        "cost": 164
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Leci Buah",
        "item_price": 35000,
        "pack_size": 13.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2692
      },
      {
        "name": "Daun Mint",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "",
        "cost": 0
      }
    ],
    "ingredient_cost": 5989,
    "tax_service": 1000,
    "cost_price": 6989,
    "selling_price": 20000,
    "margin": 13011,
    "yield_size": "277",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 20ml Lychee Syrup dan 5ml Mint Syrup dan 100ml Tea Base",
      "Kedalam shaker berisi Es Batu secukupnya lalu Shake",
      "Tuang semua kedalam gelas dan tambahkan Es Batu agar Penuh",
      "Tambahkan 1 pcs Leci Buah dan 1 Daun Mint sebagai garnish"
    ],
    "image_url": "/recipes/lychee-mint-tea.webp"
  },
  {
    "id": "rcp-bar-rosellic",
    "title": "Rosellic",
    "station": "BAR",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Lychee Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "ml",
        "cost": 2300
      },
      {
        "name": "Rosella Tea",
        "item_price": 6803,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "ml",
        "cost": 272
      },
      {
        "name": "Es Batu",
        "item_price": 6500,
        "pack_size": 5000.0,
        "pack_unit": "gr",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "gr",
        "cost": 130
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 100.0,
        "qty_raw": "100.0",
        "unit": "ml",
        "cost": 105
      },
      {
        "name": "Leci Buah",
        "item_price": 35000,
        "pack_size": 13.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2692
      },
      {
        "name": "Bunga Rosela",
        "item_price": 11500,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 575
      },
      {
        "name": "Rosemary",
        "item_price": 10000,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 100
      }
    ],
    "ingredient_cost": 6175,
    "tax_service": 1000,
    "cost_price": 7175,
    "selling_price": 20000,
    "margin": 12825,
    "yield_size": "267",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Masukkan 20ml Lychee Syrup kedalam gelas",
      "Oleskan Madu ke dinding gelas untuk menempel bunga Rosela seperti gambar",
      "Isi penuh gelas dengan Es Batu",
      "Masukkan 40ml Rosella Tea tambahkan Es Batu/Air Cleo agar penuh",
      "Taruh Leci Buah dan Rosemary diatas sebagai garnish"
    ],
    "image_url": "/recipes/rosellic.webp"
  },
  {
    "id": "rcp-bar-prep-robusta-espresso",
    "title": "Robusta Espresso",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Robusta Beans",
        "item_price": 160000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 2400
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 16
      }
    ],
    "ingredient_cost": 2416,
    "tax_service": 0,
    "cost_price": 2416,
    "selling_price": 2416,
    "margin": 0,
    "yield_size": "30",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-bar-prep-arabica-espresso",
    "title": "Arabica Espresso",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Arabica Beans",
        "item_price": 310000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 4650
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "ml",
        "cost": 16
      }
    ],
    "ingredient_cost": 4666,
    "tax_service": 0,
    "cost_price": 4666,
    "selling_price": 4666,
    "margin": 0,
    "yield_size": "30",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-bar-prep-white-syrup",
    "title": "White Syrup",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Heavy Cream",
        "item_price": 65000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "ml",
        "cost": 32500
      },
      {
        "name": "SKM",
        "item_price": 60000,
        "pack_size": 2500.0,
        "pack_unit": "ml",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "ml",
        "cost": 24000
      }
    ],
    "ingredient_cost": 56500,
    "tax_service": 0,
    "cost_price": 377,
    "selling_price": 377,
    "margin": 0,
    "yield_size": "1500.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-bar-prep-simple-syrup-10ml",
    "title": "Simple Syrup/10ml",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Gula",
        "item_price": 19000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "gr",
        "cost": 19000
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "ml",
        "cost": 526
      }
    ],
    "ingredient_cost": 4772,
    "tax_service": 0,
    "cost_price": 398,
    "selling_price": 398,
    "margin": 0,
    "yield_size": "120.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-bar-prep-green-tea",
    "title": "Green Tea",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Green Tea Powder",
        "item_price": 60000,
        "pack_size": 200.0,
        "pack_unit": "gr",
        "qty": 200.0,
        "qty_raw": "200.0",
        "unit": "gr",
        "cost": 60000
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 1500.0,
        "qty_raw": "1500.0",
        "unit": "ml",
        "cost": 1579
      }
    ],
    "ingredient_cost": 61579,
    "tax_service": 0,
    "cost_price": 770,
    "selling_price": 770,
    "margin": 0,
    "yield_size": "800.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-bar-prep-butterscotch-sauce",
    "title": "Butterscotch Sauce",
    "station": "BAR",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Palm Sugar",
        "item_price": 28000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "gr",
        "cost": 28000
      },
      {
        "name": "Heavy Cream",
        "item_price": 65000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 400.0,
        "qty_raw": "400.0",
        "unit": "ml",
        "cost": 26000
      },
      {
        "name": "Butter (Unsalted)",
        "item_price": 76000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 250.0,
        "qty_raw": "250.0",
        "unit": "gr",
        "cost": 19000
      },
      {
        "name": "Vanilla Syrup",
        "item_price": 115000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "ml",
        "cost": 3450
      },
      {
        "name": "Air Cleo",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 150.0,
        "qty_raw": "150.0",
        "unit": "ml",
        "cost": 158
      },
      {
        "name": "Garam",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "",
        "cost": 0
      }
    ],
    "ingredient_cost": 76608,
    "tax_service": 0,
    "cost_price": 511,
    "selling_price": 511,
    "margin": 0,
    "yield_size": "1500.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-golden-aromatic-sandwich",
    "title": "Golden Aromatic Sandwich",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Rustic Bread",
        "item_price": 1858,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "pcs",
        "cost": 3716
      },
      {
        "name": "Ayam Bumbu Gulai",
        "item_price": 6475,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 6475
      },
      {
        "name": "Keju Quick Melt",
        "item_price": 17000,
        "pack_size": 160.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 2125
      },
      {
        "name": "Margarin",
        "item_price": 35000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 175
      },
      {
        "name": "Selada",
        "item_price": 1000,
        "pack_size": 1.0,
        "pack_unit": "pax",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pax",
        "cost": 1000
      },
      {
        "name": "Dried Parsley",
        "item_price": 18000,
        "pack_size": 20.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 900
      }
    ],
    "ingredient_cost": 14391,
    "tax_service": 2000,
    "cost_price": 16391,
    "selling_price": 32000,
    "margin": 15609,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Defrost Roti dan Ayam dengan Microwave selama 30 detik"
    ],
    "image_url": "/recipes/golden-aromatic-sandwich.webp"
  },
  {
    "id": "rcp-kitchen-smoky-bbq-sandwich",
    "title": "Smoky BBQ Sandwich",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Rustic Bread",
        "item_price": 1858,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "pcs",
        "cost": 3716
      },
      {
        "name": "Ground Beef",
        "item_price": 7120,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 7120
      },
      {
        "name": "Keju Mozarella",
        "item_price": 35000,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 2800
      },
      {
        "name": "Margarin",
        "item_price": 35000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 175
      },
      {
        "name": "Selada",
        "item_price": 1000,
        "pack_size": 1.0,
        "pack_unit": "pax",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pax",
        "cost": 1000
      },
      {
        "name": "Dried Parsley",
        "item_price": 18000,
        "pack_size": 20.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 900
      },
      {
        "name": "BBQ Sauce",
        "item_price": 2305,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2305
      }
    ],
    "ingredient_cost": 18016,
    "tax_service": 2000,
    "cost_price": 20016,
    "selling_price": 35000,
    "margin": 14984,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Defrost Roti dan Daging dengan Microwave selama 30 detik"
    ],
    "image_url": "/recipes/smoky-bbq-sandwich.webp"
  },
  {
    "id": "rcp-kitchen-cheesy-b-chamel-beef",
    "title": "Cheesy Béchamel Beef",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Rustic Bread",
        "item_price": 1858,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 1858
      },
      {
        "name": "Margarin",
        "item_price": 35000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 175
      },
      {
        "name": "Ground Beef",
        "item_price": 7120,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 7120
      },
      {
        "name": "Keju Mozarella",
        "item_price": 35000,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 2800
      },
      {
        "name": "Saus Sambal",
        "item_price": 22000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 220
      },
      {
        "name": "Dried Parsley",
        "item_price": 18000,
        "pack_size": 20.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 900
      },
      {
        "name": "Béchamel Sauce",
        "item_price": 0,
        "pack_size": 0.0,
        "pack_unit": "",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "",
        "cost": 0
      }
    ],
    "ingredient_cost": 13073,
    "tax_service": 2000,
    "cost_price": 15073,
    "selling_price": 28000,
    "margin": 12927,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/cheese-bechamel-beef.webp"
  },
  {
    "id": "rcp-kitchen-crispy-garlic-bread",
    "title": "Crispy Garlic Bread",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Rustic Bread",
        "item_price": 1858,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "pcs",
        "cost": 3716
      },
      {
        "name": "Bechamel Sauce",
        "item_price": 2466,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2466
      },
      {
        "name": "Margarin",
        "item_price": 35000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 175
      },
      {
        "name": "Dried Parsley",
        "item_price": 18000,
        "pack_size": 20.0,
        "pack_unit": "gr",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "gr",
        "cost": 900
      }
    ],
    "ingredient_cost": 7257,
    "tax_service": 2000,
    "cost_price": 9257,
    "selling_price": 23000,
    "margin": 13743,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "PREPARATION",
      "Ranch Sauce",
      "Ingredients"
    ],
    "image_url": "/recipes/crispy-garlic-bread.webp"
  },
  {
    "id": "rcp-kitchen-platter-club",
    "title": "Platter Club",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Chicken Pok",
        "item_price": 5327,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 0.5,
        "qty_raw": "0.5",
        "unit": "pcs",
        "cost": 2664
      },
      {
        "name": "French Fries",
        "item_price": 5327,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 0.5,
        "qty_raw": "0.5",
        "unit": "pcs",
        "cost": 2664
      },
      {
        "name": "Cheese Bomb",
        "item_price": 2500,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "pcs",
        "cost": 7500
      },
      {
        "name": "Tortilla Chips",
        "item_price": 65000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "gr",
        "cost": 3900
      },
      {
        "name": "Ranch Sauce",
        "item_price": 2305,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2305
      },
      {
        "name": "Saus Sambal",
        "item_price": 22000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "gr",
        "cost": 660
      }
    ],
    "ingredient_cost": 19692,
    "tax_service": 2000,
    "cost_price": 21692,
    "selling_price": 35000,
    "margin": 13308,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/platter-club.webp"
  },
  {
    "id": "rcp-kitchen-potato-friends",
    "title": "Potato & Friends",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Chicken Pok",
        "item_price": 5327,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 0.5,
        "qty_raw": "0.5",
        "unit": "pcs",
        "cost": 2664
      },
      {
        "name": "French Fries",
        "item_price": 5327,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.5,
        "qty_raw": "1.5",
        "unit": "pcs",
        "cost": 7990
      },
      {
        "name": "Ranch Sauce",
        "item_price": 2305,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2305
      },
      {
        "name": "Saus Sambal",
        "item_price": 22000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "gr",
        "cost": 660
      }
    ],
    "ingredient_cost": 13619,
    "tax_service": 2000,
    "cost_price": 15619,
    "selling_price": 25000,
    "margin": 9381,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [
      "Bechamel Sauce",
      "Ingredients"
    ],
    "image_url": "/recipes/potato-friends.webp"
  },
  {
    "id": "rcp-kitchen-spicy-chicken-cr-pe-roll",
    "title": "Spicy Chicken Crêpe Roll",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Spicy Chicken Risol",
        "item_price": 3000,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "pcs",
        "cost": 9000
      },
      {
        "name": "Ranch Sauce",
        "item_price": 2305,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2305
      }
    ],
    "ingredient_cost": 11305,
    "tax_service": 2000,
    "cost_price": 13305,
    "selling_price": 23000,
    "margin": 9695,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/spicy-chicken-crepe-rol.webp"
  },
  {
    "id": "rcp-kitchen-mozza-beef-spring-roll",
    "title": "Mozza Beef Spring Roll",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Mozza Beef Spring Roll",
        "item_price": 4000,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "pcs",
        "cost": 12000
      },
      {
        "name": "Ranch Sauce",
        "item_price": 2305,
        "pack_size": 1.0,
        "pack_unit": "pcs",
        "qty": 1.0,
        "qty_raw": "1.0",
        "unit": "pcs",
        "cost": 2305
      }
    ],
    "ingredient_cost": 14305,
    "tax_service": 2000,
    "cost_price": 16305,
    "selling_price": 25000,
    "margin": 8695,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/mozza-beef-spring-roll.webp"
  },
  {
    "id": "rcp-kitchen-prep-rustic-bread",
    "title": "Rustic Bread",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Tepung Terigu Protein Tinggi",
        "item_price": 13500,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 400.0,
        "qty_raw": "400.0",
        "unit": "gr",
        "cost": 5400
      },
      {
        "name": "Ragi Instan",
        "item_price": 41000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 3.0,
        "qty_raw": "3.0",
        "unit": "gr",
        "cost": 246
      },
      {
        "name": "Garam",
        "item_price": 5000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 100
      },
      {
        "name": "Air",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 250.0,
        "qty_raw": "250.0",
        "unit": "ml",
        "cost": 263
      }
    ],
    "ingredient_cost": 6009,
    "tax_service": 1000,
    "cost_price": 1858,
    "selling_price": 1858,
    "margin": 0,
    "yield_size": "7.0",
    "yield_unit": "pcs",
    "pax": 7,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-ayam-bumbu-gulai",
    "title": "Ayam Bumbu Gulai",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Bumbu Gulai",
        "item_price": 8000,
        "pack_size": 30.0,
        "pack_unit": "gr",
        "qty": 60.0,
        "qty_raw": "60.0",
        "unit": "gr",
        "cost": 16000
      },
      {
        "name": "Air",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 50.0,
        "qty_raw": "50.0",
        "unit": "ml",
        "cost": 53
      },
      {
        "name": "Gula",
        "item_price": 19000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "gr",
        "cost": 570
      },
      {
        "name": "Minyak",
        "item_price": 18000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 60.0,
        "qty_raw": "60.0",
        "unit": "ml",
        "cost": 1080
      },
      {
        "name": "Ayam Filet",
        "item_price": 48000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "gr",
        "cost": 48000
      }
    ],
    "ingredient_cost": 65703,
    "tax_service": 1000,
    "cost_price": 6475,
    "selling_price": 6475,
    "margin": 0,
    "yield_size": "1200",
    "yield_unit": "gr",
    "pax": 12,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-ground-beef",
    "title": "Ground Beef",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Daging",
        "item_price": 130000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "gr",
        "cost": 65000
      },
      {
        "name": "Garam",
        "item_price": 5000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 20.0,
        "qty_raw": "20.0",
        "unit": "gr",
        "cost": 200
      },
      {
        "name": "Lada Putih Bubuk",
        "item_price": 11000,
        "pack_size": 50.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 2200
      }
    ],
    "ingredient_cost": 67400,
    "tax_service": 1000,
    "cost_price": 8489,
    "selling_price": 7120,
    "margin": -1369,
    "yield_size": "7.0",
    "yield_unit": "pcs",
    "pax": 9,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-bechamel-sauce",
    "title": "Bechamel Sauce",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Susu UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 1600
      },
      {
        "name": "Heavy Cream",
        "item_price": 65000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 80.0,
        "qty_raw": "80.0",
        "unit": "ml",
        "cost": 5200
      },
      {
        "name": "Bawang Bombay",
        "item_price": 5000,
        "pack_size": 250.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 200
      },
      {
        "name": "Tepung Terigu Protein Sedang",
        "item_price": 12500,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "gr",
        "cost": 125
      },
      {
        "name": "Margarin",
        "item_price": 35000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 175
      },
      {
        "name": "Garam",
        "item_price": 5000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "gr",
        "cost": 20
      },
      {
        "name": "Lada Putih Bubuk",
        "item_price": 11000,
        "pack_size": 50.0,
        "pack_unit": "gr",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "gr",
        "cost": 440
      },
      {
        "name": "Kaldu Jamur",
        "item_price": 18000,
        "pack_size": 80.0,
        "pack_unit": "gr",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "gr",
        "cost": 450
      },
      {
        "name": "Pala Bubuk",
        "item_price": 19000,
        "pack_size": 65.0,
        "pack_unit": "gr",
        "qty": 2.0,
        "qty_raw": "2.0",
        "unit": "gr",
        "cost": 585
      }
    ],
    "ingredient_cost": 8795,
    "tax_service": 1000,
    "cost_price": 2466,
    "selling_price": 2466,
    "margin": 0,
    "yield_size": "193",
    "yield_unit": "pcs",
    "pax": 6,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-ranch-sauce",
    "title": "Ranch Sauce",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Mayo",
        "item_price": 28000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "gr",
        "cost": 14000
      },
      {
        "name": "Yogurt",
        "item_price": 10000,
        "pack_size": 120.0,
        "pack_unit": "ml",
        "qty": 330.0,
        "qty_raw": "330.0",
        "unit": "ml",
        "cost": 27500
      },
      {
        "name": "Kental Manis",
        "item_price": 18000,
        "pack_size": 560.0,
        "pack_unit": "gr",
        "qty": 220.0,
        "qty_raw": "220.0",
        "unit": "gr",
        "cost": 7071
      },
      {
        "name": "Susu UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "ml",
        "cost": 10000
      },
      {
        "name": "Lemon",
        "item_price": 35000,
        "pack_size": 300.0,
        "pack_unit": "gr",
        "qty": 40.0,
        "qty_raw": "40.0",
        "unit": "gr",
        "cost": 4667
      },
      {
        "name": "Parsley",
        "item_price": 200,
        "pack_size": 1.0,
        "pack_unit": "pax",
        "qty": 10.0,
        "qty_raw": "10.0",
        "unit": "pax",
        "cost": 2000
      }
    ],
    "ingredient_cost": 65238,
    "tax_service": 1000,
    "cost_price": 2305,
    "selling_price": 2305,
    "margin": 0,
    "yield_size": "1600",
    "yield_unit": "gr",
    "pax": 50,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-french-fries",
    "title": "French Fries",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Kentang",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "gr",
        "cost": 20000
      },
      {
        "name": "Maizena",
        "item_price": 35000,
        "pack_size": 750.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 700
      },
      {
        "name": "Masako Ayam",
        "item_price": 5000,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 5.0,
        "qty_raw": "5.0",
        "unit": "gr",
        "cost": 250
      },
      {
        "name": "Minyak",
        "item_price": 18000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 500.0,
        "qty_raw": "500.0",
        "unit": "ml",
        "cost": 9000
      }
    ],
    "ingredient_cost": 29950,
    "tax_service": 1000,
    "cost_price": 3995,
    "selling_price": 3995,
    "margin": 0,
    "yield_size": "1520",
    "yield_unit": "gr",
    "pax": 10,
    "instructions": []
  },
  {
    "id": "rcp-kitchen-prep-chicken-pok",
    "title": "Chicken Pok",
    "station": "KITCHEN",
    "is_prep": true,
    "ingredients": [
      {
        "name": "Ayam Filet",
        "item_price": 48000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 1000.0,
        "qty_raw": "1000.0",
        "unit": "gr",
        "cost": 48000
      },
      {
        "name": "Garlic Powder",
        "item_price": 19000,
        "pack_size": 80.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 3562
      },
      {
        "name": "Onion Powder",
        "item_price": 21000,
        "pack_size": 90.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 3500
      },
      {
        "name": "Paprika Bubuk",
        "item_price": 21000,
        "pack_size": 70.0,
        "pack_unit": "gr",
        "qty": 30.0,
        "qty_raw": "30.0",
        "unit": "gr",
        "cost": 9000
      },
      {
        "name": "Masako Ayam",
        "item_price": 5000,
        "pack_size": 100.0,
        "pack_unit": "gr",
        "qty": 15.0,
        "qty_raw": "15.0",
        "unit": "gr",
        "cost": 750
      },
      {
        "name": "Telur",
        "item_price": 27000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 130.0,
        "qty_raw": "130.0",
        "unit": "gr",
        "cost": 3510
      },
      {
        "name": "Tepung Kobe",
        "item_price": 24500,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 250.0,
        "qty_raw": "250.0",
        "unit": "gr",
        "cost": 6125
      },
      {
        "name": "Tepung Sasa",
        "item_price": 23000,
        "pack_size": 900.0,
        "pack_unit": "gr",
        "qty": 250.0,
        "qty_raw": "250.0",
        "unit": "gr",
        "cost": 6389
      },
      {
        "name": "Susu UHT",
        "item_price": 20000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 150.0,
        "qty_raw": "150.0",
        "unit": "ml",
        "cost": 3000
      },
      {
        "name": "Minyak",
        "item_price": 18000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 250.0,
        "qty_raw": "250.0",
        "unit": "ml",
        "cost": 4500
      }
    ],
    "ingredient_cost": 88336,
    "tax_service": 1000,
    "cost_price": 5417,
    "selling_price": 5327,
    "margin": -90,
    "yield_size": "2105",
    "yield_unit": "gr",
    "pax": 20,
    "instructions": []
  },
  {
    "id": "rcp-baking-rustic-bread",
    "title": "Rustic Bread",
    "station": "BAKING",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Tepung Terigu Protein Tinggi",
        "item_price": 13500,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Ragi Instan",
        "item_price": 41000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Garam",
        "item_price": 5000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Air",
        "item_price": 20000,
        "pack_size": 19000.0,
        "pack_unit": "ml",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "ml",
        "cost": 0
      }
    ],
    "ingredient_cost": 0,
    "tax_service": 3000,
    "cost_price": 3000,
    "selling_price": 32000,
    "margin": 29000,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-baking-lady-finger",
    "title": "Lady Finger",
    "station": "BAKING",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Tepung Terigu Protein Sedang",
        "item_price": 12500,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Telur",
        "item_price": 27000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Maizena",
        "item_price": 35000,
        "pack_size": 750.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Gula Halus",
        "item_price": 18500,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Gula",
        "item_price": 19000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      }
    ],
    "ingredient_cost": 0,
    "tax_service": 3000,
    "cost_price": 3000,
    "selling_price": 32000,
    "margin": 29000,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": []
  },
  {
    "id": "rcp-baking-burnt-cheese-cake",
    "title": "Burnt Cheese Cake",
    "station": "BAKING",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Cream Cheese",
        "item_price": 165000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Maizena",
        "item_price": 35000,
        "pack_size": 750.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Gula",
        "item_price": 19000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Garam",
        "item_price": 5000,
        "pack_size": 500.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Heavy Cream",
        "item_price": 65000,
        "pack_size": 1000.0,
        "pack_unit": "ml",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "ml",
        "cost": 0
      },
      {
        "name": "Lemon",
        "item_price": 35000,
        "pack_size": 300.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Telur",
        "item_price": 27000,
        "pack_size": 1000.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      },
      {
        "name": "Kental Manis",
        "item_price": 18000,
        "pack_size": 560.0,
        "pack_unit": "gr",
        "qty": 0.0,
        "qty_raw": "",
        "unit": "gr",
        "cost": 0
      }
    ],
    "ingredient_cost": 0,
    "tax_service": 3000,
    "cost_price": 3000,
    "selling_price": 32000,
    "margin": 29000,
    "yield_size": "1.0",
    "yield_unit": "ml",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/burnt-cheese-cake.webp"
  },
  {
    "id": "rcp-kitchen-cheese-b-chamel-beef",
    "title": "Cheese Béchamel Beef",
    "station": "KITCHEN",
    "is_prep": false,
    "ingredients": [
      {
        "name": "Rustic Bread",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "1 slice",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Margarin",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "secukupnya",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Bechamel Sauce",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "secukupnya",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Ground Beef",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "1pcs",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Keju Mozarella",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "secukupnya",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Saus Sambal",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "2 sdt",
        "unit": "",
        "cost": 0
      },
      {
        "name": "Parsley",
        "item_price": 0,
        "pack_size": 0,
        "pack_unit": "",
        "qty": 0.0,
        "qty_raw": "secukupnya",
        "unit": "",
        "cost": 0
      }
    ],
    "ingredient_cost": 0,
    "tax_service": 0,
    "cost_price": 0,
    "selling_price": 0,
    "margin": 0,
    "yield_size": "",
    "yield_unit": "",
    "pax": 1,
    "instructions": [],
    "image_url": "/recipes/cheese-bechamel-beef.webp"
  }
]
