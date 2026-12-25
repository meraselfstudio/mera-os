'use client'

import React from 'react'
import {
    MPC_PRICE_EARLY_RENEWAL,
    MPC_PRICE_NEW,
    MPC_PRICE_RENEWAL,
} from '@mera/supabase'
import { useLanguage } from '@/lib/i18n'

const CARD = '#FFFFFF'
const MAROON = '#622128'
const WOOD = '#2C1810'
const TEXT_MUTED = '#6E6E73'
const BORDER = 'rgba(98, 33, 40, 0.12)'

interface MemberGuideSectionProps {
    defaultOpen?: boolean
}

export default function MemberGuideSection({ defaultOpen = true }: MemberGuideSectionProps) {
    const { tr } = useLanguage()

    return (
        <section
            style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                boxSizing: 'border-box',
            }}
        >
            {/* Main Customer Guide Accordion / Card */}
            <details
                open={defaultOpen}
                style={{
                    width: '100%',
                    background: CARD,
                    border: `1px solid ${BORDER}`,
                    borderRadius: 20,
                    padding: '16px 18px',
                    boxShadow: '0 8px 24px rgba(44, 24, 16, 0.05)',
                    boxSizing: 'border-box',
                }}
            >
                <summary
                    style={{
                        cursor: 'pointer',
                        fontWeight: 800,
                        fontSize: 14.5,
                        color: MAROON,
                        listStyle: 'none',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                    }}
                >
                    <span>{tr('✨ Yang Perlu Kamu Tahu Tentang Méra Member Card', '✨ Everything You Need to Know About Méra Member Card')}</span>
                    <span style={{ fontSize: 11, color: TEXT_MUTED, fontWeight: 700, flexShrink: 0 }}>▾</span>
                </summary>

                <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 12.5, lineHeight: 1.6, color: WOOD }}>
                    {/* 1. Biaya & Renewal */}
                    <div style={{ background: '#FAF8F5', borderRadius: 14, padding: '12px 14px', border: `1px solid ${BORDER}` }}>
                        <div style={{ fontWeight: 800, color: MAROON, marginBottom: 4 }}>
                            {tr('1. Biaya, Masa Aktif & Perpanjangan', '1. Pricing, Validity & Renewal')}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, color: TEXT_MUTED }}>
                            <li><strong>{tr('Daftar Baru:', 'New Member:')}</strong> Rp {MPC_PRICE_NEW.toLocaleString('id-ID')} / {tr('90 hari sejak aktivasi.', '90 days from activation.')}</li>
                            <li><strong>Early Renewal:</strong> Rp {MPC_PRICE_EARLY_RENEWAL.toLocaleString('id-ID')} (+90 {tr('hari, sebelum masa aktif habis', 'days, before expiry')}).</li>
                            <li><strong>Standard Renewal:</strong> Rp {MPC_PRICE_RENEWAL.toLocaleString('id-ID')} (+90 {tr('hari, setelah masa aktif habis', 'days, after expiry')}).</li>
                            <li><strong>{tr('Sisa Stamp Aman!', 'Remaining Stamps Carry Over!')}</strong> {tr('Tiap renewal dapat jatah slot stamp kosong baru, namun sisa stamp periode sebelumnya tidak hangus dan tetap bisa diteruskan sampai penuh.', 'Each renewal gives fresh blank stamp slots, and any unfinished stamps from your previous period stay valid and can be continued.')}</li>
                        </ul>
                    </div>

                    {/* 2. Welcome Perks & Benefit Harian */}
                    <div style={{ background: '#FAF8F5', borderRadius: 14, padding: '12px 14px', border: `1px solid ${BORDER}` }}>
                        <div style={{ fontWeight: 800, color: MAROON, marginBottom: 4 }}>
                            {tr('2. Welcome Perks & Benefit Harian', '2. Welcome Perks & Daily Benefits')}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, color: TEXT_MUTED }}>
                            <li><strong>Welcome Perks:</strong> {tr('Langsung dapat +2 Stamp Méra Hause, +1 Stamp Méra Self Studio, dan Gratis 5 Menit Sesi Foto Profil resmi (1x).', 'Instantly get +2 Méra Hause Stamps, +1 Méra Self Studio Stamp, and a Free 5-Min Official Avatar Shoot (1x).')}</li>
                            <li><strong>{tr('Benefit Harian Studio (paket reguler, maks. 1x/hari):', 'Daily Studio Perks (regular packages, max 1x/day):')}</strong>
                                <br />• <strong>{tr('Weekday (Sen–Kam):', 'Weekday (Mon–Thu):')}</strong> {tr('Pilih Gratis +5 Menit waktu foto ATAU Gratis 1 Print.', 'Choose Free +5 Minutes extra time OR Free 1 Print.')}
                                <br />• <strong>{tr('Weekend (Jum–Min):', 'Weekend (Fri–Sun):')}</strong> {tr('Gratis 1 Print.', 'Free 1 Print.')}
                            </li>
                            <li><strong>{tr('Diskon 10% Méra Hause:', '10% Off Méra Hause:')}</strong> {tr('Berlaku setiap hari untuk 1 struk utama per kunjungan (no split bill).', 'Valid daily on 1 main receipt per visit (no split bills).')}</li>
                            <li><strong>Birthday Treat:</strong> {tr('Gratis sesi foto / treat ultah (1x) pada H-3 s/d H+3 tanggal lahir (tunjukkan KTP/SIM/Kartu Pelajar).', '1x Birthday Treat (D-3 to D+3 of your birthday; show valid ID).')}</li>
                            <li><strong>Special Event:</strong> {tr('Diskon eksklusif khusus member untuk menyewa layanan Photobooth Méra di acaramu (ultah, wedding, gathering, dll.).', 'Exclusive member discount when renting Méra Photobooth for your private events.')}</li>
                        </ul>
                    </div>

                    {/* 3. Dual-Stamp & Hadiah */}
                    <div style={{ background: '#FAF8F5', borderRadius: 14, padding: '12px 14px', border: `1px solid ${BORDER}` }}>
                        <div style={{ fontWeight: 800, color: MAROON, marginBottom: 4 }}>
                            {tr('3. Sistem Dual-Stamp & Hadiah Milestone', '3. Dual-Stamp System & Rewards')}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, color: TEXT_MUTED }}>
                            <li><strong>Studio Stamp (Target 5):</strong> {tr('+1 Stamp per sesi foto (Weekday maupun Weekend) → Stamp ke-5: Free Sesi Foto + Free Produk Méra Hause.', '+1 Stamp per photo session (daily) → 5th Stamp: Free Photo Session + Free Méra Hause Product.')}</li>
                            <li><strong>Café Stamp (Target 10):</strong> {tr('Berlaku tiap hari lewat upload foto struk hari yang sama di Dashboard — Min. Rp 50.000 (+1 Stamp), Min. Rp 150.000 (+2 Stamp) → Stamp ke-10: Free Sesi Foto + Free Produk Méra Hause.', 'Valid daily via same-day receipt upload in Dashboard — Min. Rp 50.000 (+1 Stamp), Min. Rp 150.000 (+2 Stamps) → 10th Stamp: Free Photo Session + Free Méra Hause Product.')}</li>
                            <li><strong>★ Full Collection (5 Studio + 10 Kafe Penuh):</strong> {tr('Dapat tambahan Merch Eksklusif Méra + Badge VIP selain hadiah Free Sesi Foto & Free Produk Méra Hause!', 'Earn bonus Exclusive Méra Merch + VIP Badge on top of your Free Photo Session & Free Méra Hause Product!')}</li>
                        </ul>
                    </div>

                    {/* 4. Syarat & Ketentuan */}
                    <div style={{ background: '#F4EFE9', borderRadius: 14, padding: '12px 14px' }}>
                        <div style={{ fontWeight: 800, color: WOOD, marginBottom: 4 }}>
                            {tr('4. Syarat & Ketentuan Singkat (T&C)', '4. Terms & Conditions')}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, color: TEXT_MUTED }}>
                            <li>{tr('Personal use only (1 kartu = 1 orang, tidak dapat dipindahtangankan).', 'Personal use only (1 card = 1 person, non-transferable).')}</li>
                            <li>{tr('Wajib menunjukkan halaman kartu digital asli dengan Live Clock WIB berjalan di kasir (screenshot tidak diterima).', 'Live Clock WIB validation required at cashier (screenshots are not accepted).')}</li>
                            <li>{tr('Benefit harian studio hanya berlaku untuk paket reguler (tidak berlaku Pas Photo atau print-only / add-on saja), maks. 1x/hari.', 'Daily studio perks apply to regular studio packages only (excludes Pas Photo / print-only add-ons), max 1x/day.')}</li>
                            <li>{tr('Diskon 10% & klaim stamp kafe berlaku untuk 1 struk utama (no split bill), tanggal hari yang sama (WIB), maks. 1x klaim struk/hari.', '10% discount & café stamp claims apply to 1 main receipt (no split bills), same-day WIB date, max 1 receipt claim/day.')}</li>
                            <li>{tr('Birthday Treat wajib menunjukkan KTP / SIM / Kartu Pelajar di kasir.', 'Birthday Treat requires showing a valid ID card at the cashier.')}</li>
                        </ul>
                    </div>

                    {/* 5. Mini FAQ */}
                    <div style={{ background: '#FAF8F5', borderRadius: 14, padding: '12px 14px', border: `1px solid ${BORDER}` }}>
                        <div style={{ fontWeight: 800, color: MAROON, marginBottom: 6 }}>
                            {tr('5. Pertanyaan yang Sering Ditanyakan (FAQ)', '5. Frequently Asked Questions')}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, color: TEXT_MUTED }}>
                            <div>
                                <strong style={{ color: WOOD }}>{tr('Q: Kalau perpanjang kartu, stamp lamaku hangus nggak?', 'Q: Do my old stamps expire when I renew?')}</strong>
                                <div>{tr('A: Tidak! Kamu dapat jatah slot stamp baru yang kosong, dan sisa stamp dari periode sebelumnya tetap berlaku & bisa diteruskan.', 'A: No! You get fresh blank stamp slots, and any unfinished stamps from your previous period stay valid and can be continued.')}</div>
                            </div>
                            <div>
                                <strong style={{ color: WOOD }}>{tr('Q: Kalau jajan di Méra Hause di bawah Rp 50.000, tetap dapat diskon?', 'Q: If I spend under Rp 50.000 at Méra Hause, do I still get the discount?')}</strong>
                                <div>{tr('A: Tetap dapat Diskon 10% setiap hari! Untuk tambahan +1 Stamp Kafe, minimal belanja Rp 50.000 dalam 1 struk (Rp 150.000 untuk +2 Stamp).', 'A: Yes, you still get 10% off daily! Café stamps require a minimum spend of Rp 50.000 (+1) or Rp 150.000 (+2) on 1 receipt.')}</div>
                            </div>
                            <div>
                                <strong style={{ color: WOOD }}>{tr('Q: Boleh pakai screenshot atau dipinjamkan ke teman?', 'Q: Can I use a screenshot or share my card with a friend?')}</strong>
                                <div>{tr('A: Tidak bisa ya — 1 kartu khusus untuk 1 pemilik terdaftar dan di kasir wajib menunjukkan halaman kartu asli dengan Live Clock WIB.', 'A: No — 1 card is strictly personal, and our cashier must verify the live WIB clock on your digital card.')}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </details>
        </section>
    )
}
