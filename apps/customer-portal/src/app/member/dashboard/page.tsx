import type { Metadata } from 'next'
import ClubDashboardPage from '@/components/mpc/ClubDashboardPage'

export const metadata: Metadata = {
    title: 'Dashboard Méra Member Card',
    description: 'Kartu digital, dual-stamp progress, dan klaim struk Méra Member Card.',
    alternates: {
        canonical: 'https://meraselfstudio.com/member/dashboard',
    },
    openGraph: {
        url: 'https://meraselfstudio.com/member/dashboard',
        title: 'Dashboard Méra Member Card',
        description: 'Kartu digital, dual-stamp progress, dan klaim struk Méra Member Card.',
    },
}

export default function MemberDashboardRoute() {
    return <ClubDashboardPage />
}
