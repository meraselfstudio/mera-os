import type { CafeCategory, CafeProduct } from './types'

// Synced from Méra Hause Master Google Sheet (7 categories, 45 menus)
export const DEFAULT_CAFE_CATEGORIES: CafeCategory[] = [
  {
    "id": "cat-togo",
    "name": "TO-GO",
    "icon": "🥤",
    "sort_order": 1,
    "is_active": true
  },
  {
    "id": "cat-espresso",
    "name": "ESPRESSO",
    "icon": "☕",
    "sort_order": 2,
    "is_active": true
  },
  {
    "id": "cat-milk",
    "name": "MILK",
    "icon": "🥛",
    "sort_order": 3,
    "is_active": true
  },
  {
    "id": "cat-refresher",
    "name": "REFRESHER",
    "icon": "🍋",
    "sort_order": 4,
    "is_active": true
  },
  {
    "id": "cat-dessert",
    "name": "DESSERT",
    "icon": "🍰",
    "sort_order": 5,
    "is_active": true
  },
  {
    "id": "cat-sandwich",
    "name": "SANDWICH",
    "icon": "🥪",
    "sort_order": 6,
    "is_active": true
  },
  {
    "id": "cat-snack",
    "name": "SNACK",
    "icon": "🍟",
    "sort_order": 7,
    "is_active": true
  }
]

export const DEFAULT_CAFE_PRODUCTS: CafeProduct[] = [
  {
    "id": "prod-botol-ks",
    "category_id": "cat-togo",
    "code": "BOTOL-KS",
    "name": "Kopi Susu Botol",
    "description": "TO-GO · SKU BOTOL-KS",
    "price": 23000,
    "cost_price": 10000,
    "is_available": true,
    "sort_order": 1
  },
  {
    "id": "prod-botol-bs",
    "category_id": "cat-togo",
    "code": "BOTOL-BS",
    "name": "Butterscotch Botol",
    "description": "TO-GO · SKU BOTOL-BS",
    "price": 23000,
    "cost_price": 10000,
    "is_available": true,
    "sort_order": 2
  },
  {
    "id": "prod-botol-gt",
    "category_id": "cat-togo",
    "code": "BOTOL-GT",
    "name": "Green Tea Latte Botol",
    "description": "TO-GO · SKU BOTOL-GT",
    "price": 23000,
    "cost_price": 10000,
    "is_available": true,
    "sort_order": 3
  },
  {
    "id": "prod-esprs-ks",
    "category_id": "cat-espresso",
    "code": "ESPRS-KS",
    "name": "Kopi Susu",
    "description": "ESPRESSO · SKU ESPRS-KS",
    "price": 23000,
    "cost_price": 9500,
    "is_available": true,
    "sort_order": 4
  },
  {
    "id": "prod-esprs-bs",
    "category_id": "cat-espresso",
    "code": "ESPRS-BS",
    "name": "Butterscotch",
    "description": "ESPRESSO · SKU ESPRS-BS",
    "price": 23000,
    "cost_price": 12000,
    "is_available": true,
    "sort_order": 5
  },
  {
    "id": "prod-esprs-tr",
    "category_id": "cat-espresso",
    "code": "ESPRS-TR",
    "name": "Tiramisu",
    "description": "ESPRESSO · SKU ESPRS-TR",
    "price": 23000,
    "cost_price": 11000,
    "is_available": true,
    "sort_order": 6
  },
  {
    "id": "prod-esprs-am",
    "category_id": "cat-espresso",
    "code": "ESPRS-AM",
    "name": "Americano",
    "description": "ESPRESSO · SKU ESPRS-AM",
    "price": 20000,
    "cost_price": 8000,
    "is_available": true,
    "sort_order": 7
  },
  {
    "id": "prod-esprs-mr",
    "category_id": "cat-espresso",
    "code": "ESPRS-MR",
    "name": "Meraricano",
    "description": "ESPRESSO · SKU ESPRS-MR",
    "price": 23000,
    "cost_price": 11000,
    "is_available": true,
    "sort_order": 8
  },
  {
    "id": "prod-esprs-fr",
    "category_id": "cat-espresso",
    "code": "ESPRS-FR",
    "name": "Floraricano",
    "description": "ESPRESSO · SKU ESPRS-FR",
    "price": 23000,
    "cost_price": 11000,
    "is_available": true,
    "sort_order": 9
  },
  {
    "id": "prod-esprs-mb",
    "category_id": "cat-espresso",
    "code": "ESPRS-MB",
    "name": "Mont Blue",
    "description": "ESPRESSO · SKU ESPRS-MB",
    "price": 23000,
    "cost_price": 8500,
    "is_available": true,
    "sort_order": 10
  },
  {
    "id": "prod-esprs-cp",
    "category_id": "cat-espresso",
    "code": "ESPRS-CP",
    "name": "Cloudy Pistachio",
    "description": "ESPRESSO · SKU ESPRS-CP",
    "price": 23000,
    "cost_price": 8500,
    "is_available": true,
    "sort_order": 11
  },
  {
    "id": "prod-milk-cb",
    "category_id": "cat-milk",
    "code": "MILK-CB",
    "name": "Choco Berries",
    "description": "MILK · SKU MILK-CB",
    "price": 23000,
    "cost_price": 10000,
    "is_available": true,
    "sort_order": 12
  },
  {
    "id": "prod-milk-cp",
    "category_id": "cat-milk",
    "code": "MILK-CP",
    "name": "Choco Pistachio",
    "description": "MILK · SKU MILK-CP",
    "price": 23000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 13
  },
  {
    "id": "prod-milk-cm",
    "category_id": "cat-milk",
    "code": "MILK-CM",
    "name": "Choco Mint",
    "description": "MILK · SKU MILK-CM",
    "price": 23000,
    "cost_price": 9000,
    "is_available": true,
    "sort_order": 14
  },
  {
    "id": "prod-milk-bs",
    "category_id": "cat-milk",
    "code": "MILK-BS",
    "name": "Blueberry Sundae",
    "description": "MILK · SKU MILK-BS",
    "price": 23000,
    "cost_price": 10000,
    "is_available": true,
    "sort_order": 15
  },
  {
    "id": "prod-milk-ml",
    "category_id": "cat-milk",
    "code": "MILK-ML",
    "name": "Matcha Latte",
    "description": "MILK · SKU MILK-ML",
    "price": 23000,
    "cost_price": 8099,
    "is_available": true,
    "sort_order": 16
  },
  {
    "id": "prod-milk-mb",
    "category_id": "cat-milk",
    "code": "MILK-MB",
    "name": "Matcha Berries",
    "description": "MILK · SKU MILK-MB",
    "price": 23000,
    "cost_price": 12000,
    "is_available": true,
    "sort_order": 17
  },
  {
    "id": "prod-rfrsh-tb",
    "category_id": "cat-refresher",
    "code": "RFRSH-TB",
    "name": "Tropical Blush",
    "description": "REFRESHER · SKU RFRSH-TB",
    "price": 20000,
    "cost_price": 5500,
    "is_available": true,
    "sort_order": 18
  },
  {
    "id": "prod-rfrsh-bp",
    "category_id": "cat-refresher",
    "code": "RFRSH-BP",
    "name": "Bloomy Peachy",
    "description": "REFRESHER · SKU RFRSH-BP",
    "price": 20000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 19
  },
  {
    "id": "prod-rfrsh-sp",
    "category_id": "cat-refresher",
    "code": "RFRSH-SP",
    "name": "Scarlett Peachy",
    "description": "REFRESHER · SKU RFRSH-SP",
    "price": 20000,
    "cost_price": 8000,
    "is_available": true,
    "sort_order": 20
  },
  {
    "id": "prod-rfrsh-mb",
    "category_id": "cat-refresher",
    "code": "RFRSH-MB",
    "name": "Mint Bluey",
    "description": "REFRESHER · SKU RFRSH-MB",
    "price": 20000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 21
  },
  {
    "id": "prod-rfrsh-hlt",
    "category_id": "cat-refresher",
    "code": "RFRSH-HLT",
    "name": "Honey Lemon Tea",
    "description": "REFRESHER · SKU RFRSH-HLT",
    "price": 20000,
    "cost_price": 8000,
    "is_available": true,
    "sort_order": 22
  },
  {
    "id": "prod-rfrsh-lmt",
    "category_id": "cat-refresher",
    "code": "RFRSH-LMT",
    "name": "Lychee Mint Tea",
    "description": "REFRESHER · SKU RFRSH-LMT",
    "price": 20000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 23
  },
  {
    "id": "prod-rfrsh-gl",
    "category_id": "cat-refresher",
    "code": "RFRSH-GL",
    "name": "Green Limuna",
    "description": "REFRESHER · SKU RFRSH-GL",
    "price": 20000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 24
  },
  {
    "id": "prod-rfrsh-rl",
    "category_id": "cat-refresher",
    "code": "RFRSH-RL",
    "name": "Rosellic",
    "description": "REFRESHER · SKU RFRSH-RL",
    "price": 20000,
    "cost_price": 7000,
    "is_available": true,
    "sort_order": 25
  },
  {
    "id": "prod-dssrt-lcc",
    "category_id": "cat-dessert",
    "code": "DSSRT-LCC",
    "name": "London Choco Cake",
    "description": "DESSERT · SKU DSSRT-LCC",
    "price": 30000,
    "cost_price": 21500,
    "is_available": true,
    "sort_order": 26
  },
  {
    "id": "prod-dssrt-bcc",
    "category_id": "cat-dessert",
    "code": "DSSRT-BCC",
    "name": "Blueberry Cheese Cake",
    "description": "DESSERT · SKU DSSRT-BCC",
    "price": 28000,
    "cost_price": 16000,
    "is_available": true,
    "sort_order": 27
  },
  {
    "id": "prod-dssrt-scc",
    "category_id": "cat-dessert",
    "code": "DSSRT-SCC",
    "name": "Strawberry Cheese Cake",
    "description": "DESSERT · SKU DSSRT-SCC",
    "price": 28000,
    "cost_price": 16000,
    "is_available": true,
    "sort_order": 28
  },
  {
    "id": "prod-dssrt-mcc",
    "category_id": "cat-dessert",
    "code": "DSSRT-MCC",
    "name": "Matcha Cheese Cake",
    "description": "DESSERT · SKU DSSRT-MCC",
    "price": 25000,
    "cost_price": 20000,
    "is_available": true,
    "sort_order": 29
  },
  {
    "id": "prod-dssrt-brc",
    "category_id": "cat-dessert",
    "code": "DSSRT-BRC",
    "name": "Burnt Cheese Cake",
    "description": "DESSERT · SKU DSSRT-BRC",
    "price": 23000,
    "cost_price": 18000,
    "is_available": true,
    "sort_order": 30
  },
  {
    "id": "prod-dssrt-mmo",
    "category_id": "cat-dessert",
    "code": "DSSRT-MMO",
    "name": "Meramisu Coffee",
    "description": "DESSERT · SKU DSSRT-MMO",
    "price": 28000,
    "cost_price": 15000,
    "is_available": true,
    "sort_order": 31
  },
  {
    "id": "prod-dssrt-mmb",
    "category_id": "cat-dessert",
    "code": "DSSRT-MMB",
    "name": "Meramisu Biscoff",
    "description": "DESSERT · SKU DSSRT-MMB",
    "price": 28000,
    "cost_price": 15000,
    "is_available": true,
    "sort_order": 32
  },
  {
    "id": "prod-dssrt-mms",
    "category_id": "cat-dessert",
    "code": "DSSRT-MMS",
    "name": "Meramisu Strawberry",
    "description": "DESSERT · SKU DSSRT-MMS",
    "price": 28000,
    "cost_price": 15000,
    "is_available": true,
    "sort_order": 33
  },
  {
    "id": "prod-dssrt-cp",
    "category_id": "cat-dessert",
    "code": "DSSRT-CP",
    "name": "Caramel Puding",
    "description": "DESSERT · SKU DSSRT-CP",
    "price": 23000,
    "cost_price": 15000,
    "is_available": true,
    "sort_order": 34
  },
  {
    "id": "prod-snwc-gas",
    "category_id": "cat-sandwich",
    "code": "SNWC-GAS",
    "name": "Golden Aromatic Sandwich",
    "description": "SANDWICH · SKU SNWC-GAS",
    "price": 32000,
    "cost_price": 16500,
    "is_available": true,
    "sort_order": 35
  },
  {
    "id": "prod-snwc-sbs",
    "category_id": "cat-sandwich",
    "code": "SNWC-SBS",
    "name": "Smoky BBQ Sandwich",
    "description": "SANDWICH · SKU SNWC-SBS",
    "price": 35000,
    "cost_price": 20000,
    "is_available": true,
    "sort_order": 36
  },
  {
    "id": "prod-snwc-cbb",
    "category_id": "cat-sandwich",
    "code": "SNWC-CBB",
    "name": "Cheesy Bechamel Beef",
    "description": "SANDWICH · SKU SNWC-CBB",
    "price": 28000,
    "cost_price": 17500,
    "is_available": true,
    "sort_order": 37
  },
  {
    "id": "prod-snack-co",
    "category_id": "cat-snack",
    "code": "SNACK-CO",
    "name": "Cookies",
    "description": "SNACK · SKU SNACK-CO",
    "price": 15000,
    "cost_price": 7500,
    "is_available": true,
    "sort_order": 38
  },
  {
    "id": "prod-snack-cgb",
    "category_id": "cat-snack",
    "code": "SNACK-CGB",
    "name": "Crispy Garlic Bread",
    "description": "SNACK · SKU SNACK-CGB",
    "price": 23000,
    "cost_price": 9500,
    "is_available": true,
    "sort_order": 39
  },
  {
    "id": "prod-snack-ptt",
    "category_id": "cat-snack",
    "code": "SNACK-PTT",
    "name": "Potato & Friends",
    "description": "SNACK · SKU SNACK-PTT",
    "price": 25000,
    "cost_price": 14000,
    "is_available": true,
    "sort_order": 40
  },
  {
    "id": "prod-snack-scc",
    "category_id": "cat-snack",
    "code": "SNACK-SCC",
    "name": "Spicy Chicken Crepe Roll",
    "description": "SNACK · SKU SNACK-SCC",
    "price": 23000,
    "cost_price": 13500,
    "is_available": true,
    "sort_order": 41
  },
  {
    "id": "prod-snack-mbs",
    "category_id": "cat-snack",
    "code": "SNACK-MBS",
    "name": "Mozza Beef Spring Roll",
    "description": "SNACK · SKU SNACK-MBS",
    "price": 25000,
    "cost_price": 16500,
    "is_available": true,
    "sort_order": 42
  },
  {
    "id": "prod-snack-plc",
    "category_id": "cat-snack",
    "code": "SNACK-PLC",
    "name": "Platter Club",
    "description": "SNACK · SKU SNACK-PLC",
    "price": 35000,
    "cost_price": 21500,
    "is_available": true,
    "sort_order": 43
  },
  {
    "id": "prod-snack-cl1",
    "category_id": "cat-snack",
    "code": "SNACK-CL1",
    "name": "Air Cleo 750ml",
    "description": "SNACK · SKU SNACK-CL1",
    "price": 8000,
    "cost_price": 4500,
    "is_available": true,
    "sort_order": 44
  },
  {
    "id": "prod-snack-cl2",
    "category_id": "cat-snack",
    "code": "SNACK-CL2",
    "name": "Air Cleo 500ml",
    "description": "SNACK · SKU SNACK-CL2",
    "price": 5000,
    "cost_price": 2500,
    "is_available": true,
    "sort_order": 45
  },
  {
    "id": "prod-dssrt-cct",
    "category_id": "cat-dessert",
    "code": "DSSRT-CCT",
    "name": "Choco Crunchy Twisted",
    "description": "DESSERT · SKU DSSRT-CCT",
    "image_url": "/recipes/choco-crunchy-twisted.webp",
    "price": 0,
    "cost_price": 0,
    "is_available": true,
    "sort_order": 46
  },
  {
    "id": "prod-dssrt-icc",
    "category_id": "cat-dessert",
    "code": "DSSRT-ICC",
    "name": "Iceberg Cheese Cake",
    "description": "DESSERT · SKU DSSRT-ICC",
    "image_url": "/recipes/iceberg-cheese-cake.webp",
    "price": 25000,
    "cost_price": 0,
    "is_available": true,
    "sort_order": 47
  }
]
