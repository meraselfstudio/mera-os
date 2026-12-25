'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { MPC_PRICE_EARLY_RENEWAL } from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'
import styles from './LandingMemberSection.module.css'

export default function LandingMemberSection() {
    const { tr } = useLanguage()

    return (
        <section className={styles.sectionWrap} aria-label="Méra Member Card">
            <div className={styles.editorialSheet}>
                <div className={styles.inner}>
                    {/* 1. Visual Hero + Fanned 4 New Cards */}
                    <div className={styles.heroHeader}>
                        <div className={styles.kicker}>INTRODUCING</div>
                        <Image
                            src="/mera-logo-white.png"
                            alt="Méra"
                            width={136}
                            height={48}
                            className={styles.meraLogo}
                        />
                        <h2 className={styles.heroSerif}>Member Card</h2>
                        <p className={styles.heroTagline}>
                            {tr(
                                'Makin sering FOTO, makin sering NGOPI, makin HEMAT.',
                                'SNAP more, SIP more, and SAVE more.',
                            )}
                        </p>

                        <div className={styles.fanStage}>
                            <div className={`${styles.fanCard} ${styles.fanCard1}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-minimalist-light.png" alt="Minimalist Light Card" />
                            </div>
                            <div className={`${styles.fanCard} ${styles.fanCard2}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-minimalist-dark.png" alt="Minimalist Dark Card" />
                            </div>
                            <div className={`${styles.fanCard} ${styles.fanCard3}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-vintage-light.png" alt="Vintage Light Card" />
                            </div>
                            <div className={`${styles.fanCard} ${styles.fanCard4}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-vintage-dark.png" alt="Vintage Dark Card" />
                            </div>
                        </div>
                    </div>

                    {/* 2. Price Hook */}
                    <div className={styles.priceBadgeRow}>
                        <div className={styles.priceTag}>
                            <span className={styles.priceTagBig}>ONLY 50K</span>
                            <span className={styles.priceTagSub}>/ 90 DAYS</span>
                        </div>
                        <span className={styles.renewPill}>
                            {tr(
                                `4 Desain Baru · Perpanjang mulai ${MPC_PRICE_EARLY_RENEWAL / 1000}K`,
                                `4 New Designs · Renew from ${MPC_PRICE_EARLY_RENEWAL / 1000}K`,
                            )}
                        </span>
                    </div>

                    {/* 3. Ultra-Scannable Benefit Hooks */}
                    <div className={styles.hookStack}>
                        {/* Featured Paper Strip: 10% OFF Méra Hause */}
                        <div className={styles.paperHook}>
                            <div className={styles.hookMetric}>10% OFF</div>
                            <div className={styles.hookCopy}>
                                <div className={styles.hookTitle}>
                                    {tr('DISKON KAFE SETIAP HARI', 'DAILY CAFÉ DISCOUNT')}
                                </div>
                                <div className={styles.hookSub}>
                                    {tr('Potongan 10% setiap transaksi di Méra Hause.', 'Enjoy 10% off every day at Méra Hause.')}
                                </div>
                            </div>
                        </div>

                        {/* 2-Col Punchy Studio & Stamp Hooks */}
                        <div className={styles.darkHookGrid}>
                            <div className={styles.darkHook}>
                                <span className={styles.darkHookBadge}>
                                    {tr('📸 BONUS STUDIO', '📸 STUDIO PERKS')}
                                </span>
                                <span className={styles.darkHookText}>
                                    {tr(
                                        'Free +5 Menit / 1 Print, Free 5 Menit Foto Avatar & Birthday Treat.',
                                        'Free +5 Mins / 1 Print, Free 5-Min Avatar Shoot & Birthday Treat.',
                                    )}
                                </span>
                            </div>

                            <div className={styles.darkHook}>
                                <span className={styles.darkHookBadge}>
                                    {tr('🎁 DUAL-STAMP & VIP', '🎁 DUAL-STAMP & VIP')}
                                </span>
                                <span className={styles.darkHookText}>
                                    {tr(
                                        'Tukar stamp jadi Free Sesi, Produk Hause & Merch Eksklusif Méra.',
                                        'Collect stamps for Free Sessions, Hause Drinks & Exclusive Merch.',
                                    )}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className={styles.microPerk}>
                        {tr(
                            '★ Plus diskon eksklusif sewa Photobooth Méra untuk acaramu',
                            '★ Plus exclusive member discount on Méra Photobooth event rentals',
                        )}
                    </div>

                    {/* 4. Clear High-Contrast CTA */}
                    <div className={styles.ctaWrap}>
                        <Link href="/member#daftar-member" className={styles.primaryCta}>
                            {tr('Daftar Member — Rp 50K →', 'Join Member — Rp 50K →')}
                        </Link>
                        <Link href="/member/login" className={styles.secondaryLink}>
                            {tr('Sudah jadi member? Buka Kartuku', 'Already a member? Open My Card')}
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    )
}
