'use client'

import Link from 'next/link'
import Image from 'next/image'
import styles from './LandingPage.module.css'
import PhotoStrip from './PhotoStrip'
import { useLanguage } from '../lib/i18n'

type LandingPhoto = {
    src: string
    alt: string
}

type LandingPageProps = {
    photos: LandingPhoto[]
    fontClassName: string
}

const FALLBACK_PHOTOS: LandingPhoto[] = [
    { src: '/photo-basic-mr-1.png', alt: 'Basic studio' },
    { src: '/photo-yearbook-1.png', alt: 'Pas photo' },
    // { src: '/photo-majestic-1.png', alt: 'Majestic studio' },
    // { src: '/photo-elevator-1.png', alt: 'Elevator studio' },
]

export default function LandingPage({ photos, fontClassName }: LandingPageProps) {
    const base = photos.length > 0 ? photos : FALLBACK_PHOTOS
    const { tr } = useLanguage()

    return (
        <main className={`${styles.landing} ${fontClassName}`}>
            {/* Nav */}
            <nav style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', background: 'hsla(33, 24%, 93%, 0.85)', borderBottom: '1px solid rgba(98, 33, 40, 0.08)', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Link href="/member" style={{ fontSize: 12.5, color: '#622128', textDecoration: 'none', fontWeight: 800, background: 'rgba(98, 33, 40, 0.1)', padding: '4px 11px', borderRadius: 999 }}>Member</Link>
                    <Link href="/photobooth" style={{ fontSize: 13, color: '#4a3438', textDecoration: 'none', fontWeight: 600, opacity: 0.7 }}>PhoneBooth</Link>
                    <Link href="/pricelist" style={{ fontSize: 13, color: '#4a3438', textDecoration: 'none', fontWeight: 600, opacity: 0.7 }}>{tr('Daftar Harga', 'Pricelist')}</Link>
                    <Link href="/cara-booking" style={{ fontSize: 13, color: '#4a3438', textDecoration: 'none', fontWeight: 600, opacity: 0.7 }}>{tr('Cara Booking?', 'How to Book?')}</Link>
                </div>
            </nav>

            <div className={styles.heroContent}>
                <Image
                    src="/mera-logo-maroon.png"
                    alt="Mera Self Studio"
                    width={160}
                    height={60}
                    priority
                    className={styles.brand}
                />
                <h1 className={styles.title}>
                    {tr('Rasakan Serunya', 'Experience the Fun')}<br />{tr('Foto Sendiri di Méra!', 'All by Yourself!')}
                </h1>
                <p className={styles.tagline}>{tr('Self Photo Studio Terbaik di Mojokerto', 'Finest Self Photo Studio in Town')}</p>
                <p className={styles.subTagline}>{tr('Ruang Bebas untuk Jadi Dirimu Sendiri!', 'Give You a Space to Be Real You!')}</p>
                <Link href="/booking" className={styles.cta}>{tr('Booking Sekarang!', 'Book Now!')}</Link>
            </div>

            <div className={styles.stripSection}>
                <PhotoStrip photos={base} />

                {/* Scallop — 12 cubic-bezier semicircles overlapping bottom of photo cards */}
                <svg
                    className={styles.scallop}
                    viewBox="0 0 390 80"
                    preserveAspectRatio="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    style={{ marginTop: '-32px', marginBottom: '20px', position: 'relative' }}
                >
                    <path
                        d="M0,16.25 C0,7.25 7.25,0 16.25,0 C25.25,0 32.5,7.25 32.5,16.25 C32.5,7.25 39.75,0 48.75,0 C57.75,0 65,7.25 65,16.25 C65,7.25 72.25,0 81.25,0 C90.25,0 97.5,7.25 97.5,16.25 C97.5,7.25 104.75,0 113.75,0 C122.75,0 130,7.25 130,16.25 C130,7.25 137.25,0 146.25,0 C155.25,0 162.5,7.25 162.5,16.25 C162.5,7.25 169.75,0 178.75,0 C187.75,0 195,7.25 195,16.25 C195,7.25 202.25,0 211.25,0 C220.25,0 227.5,7.25 227.5,16.25 C227.5,7.25 234.75,0 243.75,0 C252.75,0 260,7.25 260,16.25 C260,7.25 267.25,0 276.25,0 C285.25,0 292.5,7.25 292.5,16.25 C292.5,7.25 299.75,0 308.75,0 C317.75,0 325,7.25 325,16.25 C325,7.25 332.25,0 341.25,0 C350.25,0 357.5,7.25 357.5,16.25 C357.5,7.25 364.75,0 373.75,0 C382.75,0 390,7.25 390,16.25 L390,80 L0,80 Z"
                        fill="#622128"
                    />
                </svg>

                <section className={styles.photoboothSection} style={{ position: 'relative', zIndex: 2, marginTop: '-32px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255, 255, 255, 0.15)', border: '1px solid rgba(255, 255, 255, 0.25)', padding: '5px 14px', borderRadius: 999, marginBottom: 12, backdropFilter: 'blur(8px)' }}>
                        <span style={{ fontSize: 13 }}>✨</span>
                        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#FFEBEF' }}>
                            {tr('COBA GRATIS', 'TRY IT FOR FREE')}
                        </span>
                    </div>

                    <h2 className={styles.photoboothHeading}>
                        <Image src="/mera-logo-white.png" alt="Méra" width={100} height={36} className={styles.photoboothLogo} />
                        <span>PhoneBooth</span>
                    </h2>
                    <p className={styles.photoboothTagline}>{tr('Ubah selfiemu jadi photostrip kece!', 'Turn your selfies into photostrip!')}</p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, maxWidth: 360, margin: '0 auto 20px' }}>
                        {[
                            tr('⚡️ Jepret Sepuasnya', '⚡️ Unlimited Snap'),
                            tr('🎞️ 3 Frame Méra', '🎞️ 3 Méra Frame'),
                            '✨ Filter',
                            tr('📲 Simpan & Bagikan', '📲 Save & Share'),
                        ].map((f, i) => (
                            <span key={i} style={{ fontSize: 11, fontWeight: 600, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.95)', padding: '4px 10px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.15)' }}>
                                {f}
                            </span>
                        ))}
                    </div>

                    <div className={styles.stripShowcase}>
                        <Link href="/photobooth" className={`${styles.stripPreview} ${styles.stripTiltLeft}`}>
                            <Image src="/mera-photostrips-black.jpg" alt="Black photostrip" width={602} height={1795} className={styles.stripImg} />
                            <span className={styles.stripLabel}></span>
                        </Link>

                        <Link href="/photobooth" className={`${styles.stripPreview} ${styles.stripTiltCenter}`}>
                            <Image src="/mera-photostrips-whitejpg.jpg" alt="White photostrip" width={602} height={1795} className={styles.stripImg} />
                            <span className={styles.stripLabel}></span>
                        </Link>

                        <Link href="/photobooth" className={`${styles.stripPreview} ${styles.stripTiltRight}`}>
                            <Image src="/mera-photostrips-maroon.jpg" alt="Maroon photostrip" width={602} height={1795} className={styles.stripImg} />
                            <span className={styles.stripLabel}></span>
                        </Link>
                    </div>

                    <Link href="/photobooth" className={styles.photoboothCta}>{tr('📸 Photostrip Gratis! →', '📸 Free Photostrip! →')}</Link>
                </section>

                {/* Méra Member Card section */}
                <section
                    style={{
                        width: '100%',
                        maxWidth: 520,
                        margin: '32px auto 12px',
                        padding: '0 16px',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                    }}
                >

                    <h2 className={styles.title} style={{ margin: '0 0 8px' }}>
                        Méra Member Card
                    </h2>
                    <p style={{ margin: '0 auto 18px', fontSize: 13, color: '#4a3438', opacity: 0.85, maxWidth: 360, lineHeight: 1.5 }}>
                        {tr('Makin sering FOTO, makin sering NGOPI, makin HEMAT.', 'SNAP more, SIP more and SAVE more.')}
                    </p>

                    {/* Bento Benefits Showcase */}
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                            maxWidth: 440,
                            margin: '0 auto 18px',
                            textAlign: 'left',
                        }}
                    >
                        {/* 1. STUDIO TREATS (Featured Maroon Card) */}
                        <div
                            style={{
                                borderRadius: 20,
                                padding: '16px 18px',
                                background: 'linear-gradient(135deg, #52181E 0%, #622128 55%, #3A1A14 100%)',
                                color: '#FAF7F4',
                                boxShadow: '0 12px 28px rgba(98, 33, 40, 0.22)',
                                position: 'relative',
                                overflow: 'hidden',
                            }}
                        >
                            <div style={{ position: 'absolute', top: -35, right: -35, width: 110, height: 110, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,208,138,0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />
                            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: '#F5D08A', textTransform: 'uppercase', position: 'relative' }}>
                            </div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6, lineHeight: 1.2, letterSpacing: '0.01em', position: 'relative' }}>
                                {tr('BONUS STUDIO', 'STUDIO TREATS')}
                            </div>
                            <div style={{ fontSize: 12, color: 'rgba(250,247,244,0.88)', marginTop: 5, lineHeight: 1.5, position: 'relative' }}>
                                {tr(
                                    'Gratis +5 Menit Tambahan Sesi Foto & Gratis 1 Print — plus Gratis Sesi Foto spesial di Hari Ulang Tahunmu!',
                                    'Get Free +5 Minutes Extra Time for Photo Session and Free 1 Print — plus a Free Birthday Session special on Your Birthday!',
                                )}
                            </div>
                        </div>

                        {/* 2. MÉRA HAUSE 10% DISCOUNT (Featured Maroon Card) */}
                        <div
                            style={{
                                borderRadius: 20,
                                padding: '16px 18px',
                                background: 'linear-gradient(135deg, #52181E 0%, #622128 55%, #3A1A14 100%)',
                                color: '#FAF7F4',
                                boxShadow: '0 12px 28px rgba(98, 33, 40, 0.22)',
                                position: 'relative',
                                overflow: 'hidden',
                            }}
                        >
                            <div style={{ position: 'absolute', top: -35, right: -35, width: 110, height: 110, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,208,138,0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />
                            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: '#F5D08A', textTransform: 'uppercase', position: 'relative' }}>
                            </div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6, lineHeight: 1.2, letterSpacing: '0.01em', position: 'relative' }}>
                                {tr('DISKON 10% MÉRA HAUSE', 'MÉRA HAUSE 10% DISCOUNT')}
                            </div>
                            <div style={{ fontSize: 12, color: 'rgba(250,247,244,0.88)', marginTop: 5, lineHeight: 1.5, position: 'relative' }}>
                                {tr('Nikmati Diskon 10% untuk kopi harianmu — setiap hari di Méra Hause!', 'Get 10% Discount for your daily coffee — every day at Méra Hause!')}
                            </div>
                        </div>

                        {/* 3 & 4. 2-Column Benefit Cards */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div
                                style={{
                                    borderRadius: 18,
                                    padding: '14px 14px',
                                    background: '#FFFFFF',
                                    border: '1px solid rgba(98, 33, 40, 0.12)',
                                    boxShadow: '0 4px 14px rgba(44, 24, 16, 0.05)',
                                }}
                            >
                                <div style={{ fontSize: 20, marginBottom: 6 }}>✨</div>
                                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#622128', lineHeight: 1.25, letterSpacing: '0.02em' }}>
                                    {tr('GRATIS SESI FOTO AVATAR', 'FREE AVATAR PHOTO SESSION')}
                                </div>
                                <div style={{ fontSize: 11, color: '#4a3438', opacity: 0.8, marginTop: 5, lineHeight: 1.45 }}>
                                    {tr('Gratis 5 menit sesi foto avatar resmi untuk Member Card-mu.', 'Get a Free 5 Minutes of Avatar Photo Session for your Member Card.')}
                                </div>
                            </div>

                            <div
                                style={{
                                    borderRadius: 18,
                                    padding: '14px 14px',
                                    background: '#FFFFFF',
                                    border: '1px solid rgba(180, 83, 9, 0.22)',
                                    boxShadow: '0 4px 14px rgba(44, 24, 16, 0.05)',
                                }}
                            >
                                <div style={{ fontSize: 20, marginBottom: 6 }}>🎁</div>
                                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#622128', lineHeight: 1.25, letterSpacing: '0.02em' }}>
                                    {tr('KUMPULKAN STAMP, DAPAT HADIAH!', 'COLLECT STAMPS, GET THE PRIZE!')}
                                </div>
                                <div style={{ fontSize: 11, color: '#4a3438', opacity: 0.8, marginTop: 5, lineHeight: 1.45 }}>
                                    {tr('Tukar stamp jadi Minuman Gratis, Sesi Foto Gratis, Merch & VIP!', 'Redeem stamps for Free Drinks, Free Photo Sessions, Merch & VIP!')}
                                </div>
                            </div>
                        </div>

                        {/* Compact Price Strip */}
                        <div
                            style={{
                                borderRadius: 14,
                                padding: '10px 14px',
                                background: 'rgba(98, 33, 40, 0.06)',
                                border: '1px dashed rgba(98, 33, 40, 0.24)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 6,
                                fontSize: 12,
                                color: '#2C1810',
                            }}
                        >
                            <span>
                                {tr('Gabung hanya ', 'Join for ')}<strong style={{ color: '#622128' }}>Rp 50.000</strong> / {tr('90 hari', '90 days')}
                            </span>
                            <span style={{ fontSize: 11, color: '#622128', fontWeight: 700 }}>
                                {tr('Perpanjang mulai Rp 30.000', 'Renew from Rp 30.000')}
                            </span>
                        </div>
                    </div>

                    {/* Member CTAs */}
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <Link
                            href="/member#daftar-member"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '12px 24px',
                                borderRadius: 26,
                                background: '#622128',
                                color: '#FFFFFF',
                                fontWeight: 700,
                                fontSize: 14,
                                textDecoration: 'none',
                                boxShadow: '0 6px 18px rgba(98, 33, 40, 0.24)',
                            }}
                        >
                            {tr('Daftar Member →', 'Join Member →')}
                        </Link>
                    </div>
                </section>

                {/* Location section */}
                <div style={{ width: '100%', maxWidth: 520, margin: '0 auto', marginTop: '8px', marginBottom: '40px', padding: '0 16px', boxSizing: 'border-box' }}>
                    {/* Section header */}
                    <div style={{ textAlign: 'center', marginBottom: 16 }}>
                        <p style={{ margin: 30, fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)' }}></p>
                        <h2 style={{ margin: '4px 0 2px', fontFamily: 'Times New Roman Condensed, Times New Roman, Times, serif', fontStyle: 'italic', fontSize: 22, fontWeight: 800, color: '#622128', lineHeight: 1.2 }}>{tr('Lokasi Kami', 'Our Location')}</h2>
                        <p style={{ margin: 10, fontSize: 10, color: '#622128' }}>Jalan Sawunggaling no.4, Magersari, Mojokerto</p>
                    </div>

                    {/* Map card */}
                    <div style={{ borderRadius: 16, overflow: 'hidden', boxShadow: '0 8px 32px rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <iframe
                            title="Méra Self Studio Location"
                            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3955.805668331364!2d112.4400146!3d-7.486698199999999!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2e780d7da3e1e85d%3A0x6ac2f354ab61a4f4!2sMera%20Selfstudio!5e0!3m2!1sid!2sid!4v1776132096243!5m2!1sid!2sid"
                            width="100%"
                            height="240"
                            style={{ border: 0, display: 'block' }}
                            allowFullScreen={true}
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                        />
                    </div>

                    {/* OTW button */}
                    <a
                        href="https://www.google.com/maps/dir/?api=1&destination=-7.486698199999999,112.4400146&destination_place_id=0x2e780d7da3e1e85d:0x6ac2f354ab61a4f4"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            marginTop: 12,
                            padding: '14px 24px',
                            borderRadius: 26,
                            background: '#622128',
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: 15,
                            textDecoration: 'none',
                            transition: 'opacity 0.15s',
                        }}
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" fill="white" />
                        </svg>
                        {tr('OTW ke Méra', 'Get Directions')}
                    </a>
                </div>

                <footer style={{ borderTop: '1px solid rgba(98,33,40,0.08)', padding: '24px 20px', textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 11, color: '#000000ff', opacity: 0.3 }}>
                        © 2026 Mera Self Studio</p>
                </footer>
            </div>
        </main>
    );
}