import type { Metadata } from 'next'
import ClubLandingPage from '@/components/mpc/ClubLandingPage'

export const metadata: Metadata = {
    title: 'Méra Member Card',
    description: 'Program keanggotaan Méra Self Studio & Méra Hause. Diskon kafe 10%, bonus waktu/print studio, dan dual-stamp berhadiah.',
    alternates: {
        canonical: 'https://meraselfstudio.com/member',
    },
    openGraph: {
        url: 'https://meraselfstudio.com/member',
        title: 'Méra Member Card',
        description: 'Program keanggotaan Méra Self Studio & Méra Hause. Diskon kafe 10%, bonus waktu/print studio, dan dual-stamp berhadiah.',
    },
}

export default function MemberPage() {
    return <ClubLandingPage />
}
