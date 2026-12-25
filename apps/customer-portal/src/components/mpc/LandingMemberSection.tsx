'use client'

import React, { useId } from 'react'
import Link from 'next/link'
import { MPC_PRICE_NEW } from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'
import styles from './LandingMemberSection.module.css'

const CARD_DESIGNS = [
    { src: '/card-minimalist-light.png', alt: 'Méra Member Card — Minimalist Light', className: styles.fanCard1 },
    { src: '/card-minimalist-dark.png', alt: 'Méra Member Card — Minimalist Dark', className: styles.fanCard2 },
    { src: '/card-vintage-light.png', alt: 'Méra Member Card — Vintage Light', className: styles.fanCard3 },
    { src: '/card-vintage-dark.png', alt: 'Méra Member Card — Vintage Dark', className: styles.fanCard4 },
]

export default function LandingMemberSection() {
    const { tr } = useLanguage()
    const headingId = useId()

    const priceK = Math.round(MPC_PRICE_NEW / 1000)

    const benefits = [
        {
            badge: 'Disc 10% Everyday',
            label: tr('Diskon Méra Hause setiap hari', 'Daily discount at Méra Hause'),
        },
        {
            badge: 'Studio Extra Treats',
            label: tr('Bonus sesi studio & Birthday Treat', 'Studio session perk & Birthday Treat'),
        },
        {
            badge: 'Stamp Collection',
            label: tr('Tukar stamp jadi Free Sesi, Minuman & Merch', 'Collect stamps for Free Sessions, Drinks & Merch'),
        },
    ]

    return (
        <section className={styles.sectionWrap} aria-labelledby={headingId}>
            <article className={styles.card}>
                {/* Header */}
                <header className={styles.header}>
                    <span className={styles.kicker}>
                        {tr('MÉRA MEMBER CARD', 'MÉRA MEMBER CARD')}
                    </span>
                    <h2 id={headingId} className={styles.title}>
                        {tr('Sip More, Snap Move, Save More!', 'Sip More, Snap Move, Save More!')}
                    </h2>
                    <p className={styles.tagline}>
                        {tr(
                            'Nikmati benefit harian di Méra Self Studio & Méra Hause.',
                            'Enjoy daily benefits at Méra Self Studio & Méra Hause.',
                        )}
                    </p>
                </header>

                {/* Compact 4-Card Visual Stage */}
                <div className={styles.stage}>
                    {CARD_DESIGNS.map((card) => (
                        <div key={card.src} className={`${styles.fanCard} ${card.className}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={card.src}
                                alt={card.alt}
                                width={1011}
                                height={639}
                                loading="lazy"
                                decoding="async"
                            />
                        </div>
                    ))}
                </div>

                {/* Price Anchor */}
                <div className={styles.priceBar}>
                    <div className={styles.priceMain}>
                        <span className={styles.priceAmount}>
                            Rp {MPC_PRICE_NEW.toLocaleString('id-ID')}
                        </span>
                        <span className={styles.pricePeriod}>
                            {tr('/ 90 hari', '/ 90 days')}
                        </span>
                    </div>
                </div>

                {/* 3 Concise Benefit Rows */}
                <ul className={styles.benefitList} role="list">
                    {benefits.map((item) => (
                        <li key={item.badge} className={styles.benefitItem}>
                            <span className={styles.benefitBadge}>{item.badge}</span>
                            <span className={styles.benefitText}>{item.label}</span>
                        </li>
                    ))}
                </ul>

                {/* Conversion CTAs */}
                <footer className={styles.actions}>
                    <Link href="/member#daftar-member" className={styles.primaryCta}>
                        <span>{tr(`Daftar Member`, `Join Member`)}</span>
                        <span aria-hidden="true"></span>
                    </Link>
                    <Link href="/member/login" className={styles.secondaryLink}>
                        {tr('Sudah jadi member? Buka Kartu', 'Already a member? Open Card')}
                    </Link>
                </footer>
            </article>
        </section>
    )
}
