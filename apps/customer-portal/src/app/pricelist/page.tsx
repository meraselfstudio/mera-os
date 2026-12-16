import type { Metadata } from 'next'
import { supabase } from '@mera/supabase/client'
import type { Product, Studio } from '@mera/supabase'
import PricelistClient from '../../components/PricelistClient'

export const revalidate = 60 // ISR: regenerate every 60 seconds

export const metadata: Metadata = {
    title: 'Pricelist',
}

export default async function PricelistPage() {
    const [productsRes, studiosRes] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('id'),
        supabase.from('studios').select('*').eq('is_active', true).order('sort_order'),
    ])

    const products = (productsRes.data || []) as Product[]
    const studios = (studiosRes.data || []) as Studio[]
    const addons = products.filter(p => p.is_addon)

    return <PricelistClient products={products} studios={studios} addons={addons} />
}
