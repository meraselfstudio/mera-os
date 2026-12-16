import type { Metadata } from 'next'
import ClubPublicCardPage from '@/components/mpc/ClubPublicCardPage'

export const metadata: Metadata = {
    title: 'Méra Member Card Verification',
    description: 'Verify Méra Member Card membership status & dual-stamp progress.',
    openGraph: {
        title: 'Méra Member Card Verification',
        description: 'Verify Méra Member Card membership status & dual-stamp progress.',
    },
}

export default async function MemberCardRoute({
    params,
}: {
    params: Promise<{ memberCode: string }>
}) {
    const { memberCode } = await params
    return <ClubPublicCardPage memberCode={memberCode} />
}
