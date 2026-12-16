import type { Metadata } from 'next'
import CaraBookingClient from '../../components/CaraBookingClient'

export const metadata: Metadata = {
    title: 'How to Book?',
}

export default function CaraBookingPage() {
    return <CaraBookingClient />
}
