'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    MPC_CARD_DESIGNS,
    MPC_PRICE_EARLY_RENEWAL,
    MPC_PRICE_NEW,
    MPC_PRICE_RENEWAL,
    type MpcCardDesign,
} from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'
import styles from './LandingMemberSection.module.css'

export default function LandingMemberSection() {
    const { tr } = useLanguage()
    const [selectedDesign, setSelectedDesign] = useState<MpcCardDesign>('minimalist_light')

    return (
        <section className={styles.sectionWrap} aria-label="Méra Member Card">
            <div className={styles.editorialSheet}>
                <div className={styles.inner}>
                    {/* ── 1. INTRODUCING MÉRA MEMBER CARD (Ref: Page 1) ── */}
                    <div className={styles.heroHeader}>
                        <div className={styles.kicker}>INTRODUCING</div>
                        <Image
                            src="/mera-logo-white.png"
                            alt="Méra"
                            width={148}
                            height={52}
                            className={styles.meraLogo}
                        />
                        <h2 className={styles.heroSerif}>Member Card</h2>
                        <p className={styles.heroTagline}>
                            {tr(
                                'Makin sering FOTO, makin sering NGOPI, makin HEMAT.',
                                'SNAP more, SIP more, and SAVE more.',
                            )}
                        </p>

                        {/* Fanned 4-Card Showcase */}
                        <div className={styles.fanStage}>
                            <div
                                className={`${styles.fanCard} ${styles.fanCard1}`}
                                onClick={() => setSelectedDesign('minimalist_light')}
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-minimalist-light.png" alt="Minimalist Light Card" />
                            </div>
                            <div
                                className={`${styles.fanCard} ${styles.fanCard2}`}
                                onClick={() => setSelectedDesign('minimalist_dark')}
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-minimalist-dark.png" alt="Minimalist Dark Card" />
                            </div>
                            <div
                                className={`${styles.fanCard} ${styles.fanCard3}`}
                                onClick={() => setSelectedDesign('vintage_light')}
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-vintage-light.png" alt="Vintage Light Card" />
                            </div>
                            <div
                                className={`${styles.fanCard} ${styles.fanCard4}`}
                                onClick={() => setSelectedDesign('vintage_dark')}
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/card-vintage-dark.png" alt="Vintage Dark Card" />
                            </div>
                        </div>
                    </div>

                    <div className={styles.blockDivider} />

                    {/* ── 2. WHAT YOU WILL GET? (Ref: Page 2) ── */}
                    <div>
                        <div className={styles.whatHeader}>
                            <h3 className={styles.serifHeading}>
                                What you
                                <br />
                                will get?
                            </h3>
                            <div className={styles.sideStampLabel}>
                                MÉRA
                                <br />
                                MEMBER
                                <br />
                                CARD
                            </div>
                        </div>

                        <div className={styles.priceTagRow}>
                            <div className={styles.priceTag}>
                                <span className={styles.priceTagSmall}>ONLY</span>
                                <span className={styles.priceTagBig}>50K</span>
                                <span className={styles.priceTagSub}>/ 90 DAYS</span>
                            </div>
                            <div className={styles.paperNote}>
                                {tr(
                                    'FREE 5 MENIT SESI FOTO AVATAR RESMI + BONUS AWAL 2 STAMP KAFE & 1 STAMP STUDIO',
                                    'FREE 5 MINUTES MEMBER AVATAR PHOTO SESSION + 2 CAFÉ & 1 STUDIO STAMPS',
                                )}
                            </div>
                        </div>

                        <div className={styles.studioHighlightText}>
                            {tr(
                                'GRATIS EXTRA +5 MENIT* ATAU GRATIS 1 PRINT DI SESI STUDIO · KUMPULKAN DUAL-STAMP & DAPAT HADIAH!',
                                'GET FREE EXTRA 5 MINUTES* OR FREE 1 PRINT AT STUDIO SESSIONS · COLLECT THE STAMP!',
                            )}
                        </div>

                        <div className={styles.dailyPaperBanner}>
                            <div>DAILY BENEFIT:</div>
                            <div>
                                {tr(
                                    'DISKON 10% SETIAP HARI & SETIAP TRANSAKSI DI ',
                                    'GET 10% OFF EVERY TRANSACTION & EVERYDAY AT ',
                                )}
                                <span className={styles.dailyPaperBrand}>MÉRA HAUSE</span>
                            </div>
                        </div>
                    </div>

                    <div className={styles.blockDivider} />

                    {/* ── 3. CHOOSE YOUR CARD! (Ref: Page 4) ── */}
                    <div>
                        <h3 className={styles.centerSerif}>Choose your card!</h3>
                        <div className={styles.designGrid}>
                            {MPC_CARD_DESIGNS.map((opt, idx) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setSelectedDesign(opt.id)}
                                    className={`${styles.designCardBtn} ${
                                        selectedDesign === opt.id ? styles.designCardBtnActive : ''
                                    }`}
                                >
                                    <div className={styles.designImgWrap}>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={opt.templatePath} alt={opt.shortLabel} />
                                    </div>
                                    <div className={styles.designLabelRow}>
                                        <span className={styles.designName}>{opt.shortLabel}</span>
                                        <span className={styles.designNum}>{idx + 1}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={styles.blockDivider} />

                    {/* ── 4. THE BENEFIT (Ref: Page 5 Hairline 2-Col Table) ── */}
                    <div>
                        <h3 className={styles.centerSerif}>The Benefit</h3>
                        <div className={styles.benefitTable}>
                            <div className={styles.benefitTableHead}>
                                <div className={styles.benefitTableHeadCell}>Méra Self Studio</div>
                                <div className={styles.benefitTableHeadCell}>Méra Hause</div>
                            </div>
                            <div className={styles.benefitTableBody}>
                                <div className={styles.benefitCol}>
                                    <div className={styles.benefitItem}>
                                        • <strong>Welcome:</strong> {tr('Free 5 Menit Foto Avatar + 1 Stamp Studio', 'Free 5-Min Avatar Shoot + 1 Studio Stamp')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>{tr('Weekday (Sen–Kam):', 'Weekday (Mon–Thu):')}</strong> {tr('Pilih Free +5 Menit ATAU Free 1 Print', 'Choose Free +5 Mins OR Free 1 Print')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>{tr('Weekend (Jum–Min):', 'Weekend (Fri–Sun):')}</strong> {tr('Free 1 Print (paket reguler, 1x/hari)', 'Free 1 Print (regular packages, 1x/day)')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>Birthday Treat:</strong> {tr('Free Sesi Ultah (H-3 s/d H+3 + KTP/ID)', 'Free Birthday Session (D-3 to D+3 + ID)')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>Special Event:</strong> {tr('Diskon Eksklusif Sewa Photobooth Méra', 'Exclusive Méra Photobooth Rental Discount')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>Studio Stamp (5):</strong> {tr('+1/sesi → Stamp #5: Free Sesi + Produk Hause', '+1/session → 5th Stamp: Free Session + Hause Product')}
                                    </div>
                                </div>

                                <div className={styles.benefitCol}>
                                    <div className={styles.benefitItem}>
                                        • <strong>Welcome:</strong> {tr('Langsung dapat +2 Stamp Méra Hause', 'Instantly get +2 Méra Hause Stamps')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>{tr('Diskon 10% Setiap Hari:', '10% Off Daily:')}</strong> {tr('Berlaku 1 struk utama (no split bill)', 'Valid on 1 main receipt (no split bills)')}
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>Café Stamp (10):</strong> {tr('Berlaku tiap hari via foto struk hari yang sama:', 'Valid daily via same-day receipt photo:')}
                                        <br />– Min. 50K → <strong>+1 Stamp</strong>
                                        <br />– Min. 150K → <strong>+2 Stamp</strong>
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>Stamp #10:</strong> <strong>{tr('Free Sesi Foto + Produk Méra Hause', 'Free Photo Session + Méra Hause Product')}</strong>
                                    </div>
                                    <div className={styles.benefitItem}>
                                        • <strong>{tr('Renewal Aman:', 'Safe Renewal:')}</strong> Early Rp {MPC_PRICE_EARLY_RENEWAL.toLocaleString('id-ID')} · Standard Rp {MPC_PRICE_RENEWAL.toLocaleString('id-ID')}{' '}
                                        <em>{tr('(sisa stamp lama tetap lanjut!)', '(unfinished stamps carry over!)')}</em>
                                    </div>
                                </div>
                            </div>
                            <div className={styles.vipStrip}>
                                {tr(
                                    '★ FULL COLLECTION (5 STUDIO + 10 KAFE PENUH): TAMBAHAN MERCH EKSKLUSIF MÉRA + BADGE VIP!',
                                    '★ FULL COLLECTION (5 STUDIO + 10 CAFÉ COMPLETE): BONUS EXCLUSIVE MÉRA MERCH + VIP BADGE!',
                                )}
                            </div>
                        </div>
                    </div>

                    <div className={styles.blockDivider} />

                    {/* ── 5. HOW TO MAKE A MÉRA MEMBER CARD (Ref: Page 3) ── */}
                    <div>
                        <div className={styles.howHeader}>
                            <h3 className={styles.serifHeading} style={{ fontSize: 'clamp(26px, 6vw, 34px)' }}>
                                How to
                                <br />
                                make a
                            </h3>
                            <div className={styles.sideStampLabel} style={{ textAlign: 'left', fontSize: 11 }}>
                                MÉRA
                                <br />
                                MEMBER
                                <br />
                                CARD
                            </div>
                        </div>

                        <div className={styles.howSteps}>
                            <div className={styles.howRow}>
                                <span className={styles.howNum}>1</span>
                                <div className={styles.howText}>
                                    {tr(
                                        'Klik tombol Join Member di bawah & pilih 1 dari 4 desain kartu favoritmu.',
                                        'Tap Join Member below & choose 1 of our 4 new card designs.',
                                    )}
                                </div>
                            </div>
                            <div className={styles.howRow}>
                                <span className={styles.howNum}>2</span>
                                <div className={styles.howText}>
                                    {tr(
                                        'Isi data diri lengkap & tanggal lahirmu (sekaligus untuk klaim Birthday Treat!).',
                                        'Fill in your details & birth date (also unlocks your Birthday Treat!).',
                                    )}
                                </div>
                            </div>
                            <div className={styles.howRow}>
                                <span className={styles.howNum}>3</span>
                                <div className={styles.howText}>
                                    {tr(
                                        `Bayar Rp ${MPC_PRICE_NEW.toLocaleString('id-ID')} di kasir Studio / Méra Hause (cash/QR) atau via QRIS & IG DM.`,
                                        `Pay Rp ${MPC_PRICE_NEW.toLocaleString('id-ID')} at Studio / Méra Hause cashier or via QRIS & IG DM.`,
                                    )}
                                </div>
                            </div>
                            <div className={styles.howRow}>
                                <span className={styles.howNum}>4</span>
                                <div className={styles.howText}>
                                    {tr(
                                        'Langsung klaim Free 5 menit sesi foto avatar resmi di studio & nikmati semua benefitnya!',
                                        'Claim your Free 5-min official avatar photo shoot at our studio & enjoy all perks!',
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className={styles.howFootnote}>
                            {tr(
                                '*Personal use only · Wajib tunjukkan Live Clock WIB di kasir (no screenshot).',
                                '*Personal use only · Live WIB Clock required at cashier (screenshots not accepted).',
                            )}
                        </div>
                    </div>

                    {/* ── CTAs ── */}
                    <div className={styles.ctaWrap}>
                        <Link href="/member#daftar-member" className={styles.primaryCta}>
                            {tr('Join Member →', 'Join Member →')}
                        </Link>
                        <Link href="/member/login" className={styles.secondaryLink}>
                            {tr('Sudah jadi member? Buka Kartu Saya', 'Already a member? Open My Card')}
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    )
}
