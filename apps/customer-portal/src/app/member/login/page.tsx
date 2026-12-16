import type { Metadata } from 'next'
import ClubLoginPage from '@/components/mpc/ClubLoginPage'

export const metadata: Metadata = {
    title: 'Masuk Méra Member Card',
    description: 'Masuk ke dashboard Méra Member Card tanpa password.',
    alternates: {
        canonical: 'https://meraselfstudio.com/member/login',
    },
    openGraph: {
        url: 'https://meraselfstudio.com/member/login',
        title: 'Masuk Méra Member Card',
        description: 'Masuk ke dashboard Méra Member Card tanpa password.',
    },
}

export default function MemberLoginRoute() {
    return <ClubLoginPage />
}
