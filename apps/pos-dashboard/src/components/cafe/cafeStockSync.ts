import { createPOSClient } from '@mera/supabase'
import type { CafeOrder } from './types'

const supabase = createPOSClient()

export interface StockDeductResult {
  deductedIngredients: number
  mutationsLogged: number
}

/**
 * Automatically deducts raw ingredient stock in Supabase (`cafe_ingredients`)
 * based on BOM recipes (`cafe_recipes`) for every item sold in a PAID order,
 * and logs each deduction as a `SALE` mutation in `cafe_stock_mutations`.
 */
export async function deductStockForOrder(
  order: CafeOrder,
  cashierName = 'Kasir Méra Hause'
): Promise<StockDeductResult> {
  const items = order.items || []
  if (items.length === 0) return { deductedIngredients: 0, mutationsLogged: 0 }

  try {
    // 1. Resolve product IDs (including name fallback if product_id isn't a UUID from DB)
    const productIds = Array.from(
      new Set(items.map((it) => it.product_id).filter(Boolean) as string[])
    )

    let recipes: Array<{ product_id: string; ingredient_id: string; quantity: number }> = []
    if (productIds.length > 0) {
      const { data } = await (supabase.from('cafe_recipes') as any)
        .select('product_id, ingredient_id, quantity')
        .in('product_id', productIds)
      if (Array.isArray(data)) recipes = data
    }

    // Fallback: if any sold items didn't match by product_id, resolve via cafe_products.name
    const matchedProdIds = new Set(recipes.map((r) => String(r.product_id)))
    const unmatchedNames = Array.from(
      new Set(
        items
          .filter((it) => !it.product_id || !matchedProdIds.has(String(it.product_id)))
          .map((it) => it.product_name.trim())
          .filter(Boolean)
      )
    )

    const nameToDbId = new Map<string, string>()
    if (unmatchedNames.length > 0) {
      const { data: dbProds } = await (supabase.from('cafe_products') as any)
        .select('id, name')
        .eq('is_available', true)
      if (Array.isArray(dbProds)) {
        for (const p of dbProds) {
          nameToDbId.set(String(p.name).trim().toLowerCase(), String(p.id))
        }
        const extraIds = unmatchedNames
          .map((n) => nameToDbId.get(n.toLowerCase()))
          .filter(Boolean) as string[]
        if (extraIds.length > 0) {
          const { data: extraRecipes } = await (supabase.from('cafe_recipes') as any)
            .select('product_id, ingredient_id, quantity')
            .in('product_id', extraIds)
          if (Array.isArray(extraRecipes)) {
            recipes = [...recipes, ...extraRecipes]
          }
        }
      }
    }

    if (recipes.length === 0) return { deductedIngredients: 0, mutationsLogged: 0 }

    // 2. Group recipes by product_id
    const recipesByProd = new Map<string, Array<{ ingredient_id: string; quantity: number }>>()
    for (const r of recipes) {
      const pid = String(r.product_id)
      const arr = recipesByProd.get(pid) || []
      arr.push({ ingredient_id: r.ingredient_id, quantity: Number(r.quantity) || 0 })
      recipesByProd.set(pid, arr)
    }

    // 3. Aggregate total deduction per ingredient_id
    const deductByIng = new Map<string, number>()
    for (const it of items) {
      const soldQty = Number(it.quantity) || 1
      const pid =
        (it.product_id && recipesByProd.has(String(it.product_id)) ? String(it.product_id) : null) ||
        nameToDbId.get(it.product_name.trim().toLowerCase()) ||
        null
      if (!pid) continue
      const bom = recipesByProd.get(pid) || []
      for (const b of bom) {
        if (b.quantity <= 0) continue
        deductByIng.set(
          b.ingredient_id,
          (deductByIng.get(b.ingredient_id) || 0) + b.quantity * soldQty
        )
      }
    }

    if (deductByIng.size === 0) return { deductedIngredients: 0, mutationsLogged: 0 }

    // 4. Fetch current stocks & apply deductions
    const ingIds = Array.from(deductByIng.keys())
    const { data: ingRows, error: ingErr } = await (supabase.from('cafe_ingredients') as any)
      .select('id, name, current_stock')
      .in('id', ingIds)
    if (ingErr || !Array.isArray(ingRows)) return { deductedIngredients: 0, mutationsLogged: 0 }

    const nowIso = new Date().toISOString()
    const mutationsToInsert: Array<Record<string, any>> = []
    let deductedCount = 0

    for (const ing of ingRows) {
      const deduct = deductByIng.get(ing.id) || 0
      if (deduct <= 0) continue
      const prevStock = Number(ing.current_stock) || 0
      const finalStock = Math.max(0, Math.round((prevStock - deduct) * 100) / 100)

      const { error: updErr } = await (supabase.from('cafe_ingredients') as any)
        .update({ current_stock: finalStock, updated_at: nowIso })
        .eq('id', ing.id)

      if (!updErr) {
        deductedCount++
        mutationsToInsert.push({
          id: `sale-${order.order_number}-${ing.id}-${Date.now()}`.slice(0, 80),
          ingredient_id: ing.id,
          ingredient_name: ing.name,
          type: 'SALE',
          quantity: -Math.round(deduct * 100) / 100,
          previous_stock: prevStock,
          final_stock: finalStock,
          reference_id: order.order_number,
          notes: `Penjualan #${order.order_number}`,
          created_by: cashierName,
        })
      }
    }

    if (mutationsToInsert.length > 0) {
      await (supabase.from('cafe_stock_mutations') as any).insert(mutationsToInsert)
    }

    return {
      deductedIngredients: deductedCount,
      mutationsLogged: mutationsToInsert.length,
    }
  } catch (err) {
    console.error('[StockSync] Failed to deduct stock for order:', err)
    return { deductedIngredients: 0, mutationsLogged: 0 }
  }
}

/**
 * Restores previously deducted `SALE` stock mutations when an Owner voids/cancels a PAID order.
 */
export async function restoreStockForVoidedOrder(
  orderNumber: string,
  staffName = 'Owner'
): Promise<number> {
  try {
    const { data: saleMuts } = await (supabase.from('cafe_stock_mutations') as any)
      .select('ingredient_id, ingredient_name, quantity')
      .eq('reference_id', orderNumber)
      .eq('type', 'SALE')

    if (!Array.isArray(saleMuts) || saleMuts.length === 0) return 0

    const ingIds = Array.from(new Set(saleMuts.map((m) => m.ingredient_id)))
    const { data: ingRows } = await (supabase.from('cafe_ingredients') as any)
      .select('id, name, current_stock')
      .in('id', ingIds)
    if (!Array.isArray(ingRows)) return 0

    const ingMap = new Map(ingRows.map((i: any) => [i.id, i]))
    const nowIso = new Date().toISOString()
    const restoreMuts: Array<Record<string, any>> = []

    for (const m of saleMuts) {
      const restoreQty = Math.abs(Number(m.quantity) || 0)
      if (restoreQty <= 0) continue
      const ing: any = ingMap.get(m.ingredient_id)
      if (!ing) continue
      const prevStock = Number(ing.current_stock) || 0
      const finalStock = Math.round((prevStock + restoreQty) * 100) / 100
      ing.current_stock = finalStock

      await (supabase.from('cafe_ingredients') as any)
        .update({ current_stock: finalStock, updated_at: nowIso })
        .eq('id', ing.id)

      restoreMuts.push({
        id: `void-${orderNumber}-${ing.id}-${Date.now()}`.slice(0, 80),
        ingredient_id: ing.id,
        ingredient_name: ing.name,
        type: 'CANCEL_RESTORE',
        quantity: restoreQty,
        previous_stock: prevStock,
        final_stock: finalStock,
        reference_id: orderNumber,
        notes: `Batal transaksi #${orderNumber}`,
        created_by: staffName,
      })
    }

    if (restoreMuts.length > 0) {
      await (supabase.from('cafe_stock_mutations') as any).insert(restoreMuts)
    }

    return restoreMuts.length
  } catch (err) {
    console.error('[StockSync] Failed to restore stock for voided order:', err)
    return 0
  }
}
