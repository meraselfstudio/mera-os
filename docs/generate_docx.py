import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
import os

def create_sop_docx(filename):
    doc = docx.Document()

    # Page setup - standard A4 margins
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.7)
        section.right_margin = Inches(0.7)

    MAROON = RGBColor(98, 33, 40)
    DARK_TEXT = RGBColor(46, 27, 31)
    MUTED_TEXT = RGBColor(90, 90, 90)

    # ── Header Table (Title + Logo) ──────────────────────────────────
    header_table = doc.add_table(rows=1, cols=2)
    header_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    header_table.autofit = False

    cell_left = header_table.cell(0, 0)
    cell_right = header_table.cell(0, 1)

    cell_left.width = Inches(5.0)
    cell_right.width = Inches(1.8)

    # Left cell content
    p_title = cell_left.paragraphs[0]
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(2)
    run_title = p_title.add_run("Standart Operational Procedure")
    run_title.font.name = 'Arial'
    run_title.font.size = Pt(20)
    run_title.font.bold = True
    run_title.font.color.rgb = MAROON

    p_sub = cell_left.add_paragraph()
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(0)
    run_sub = p_sub.add_run("Méra SelfStudio — Operational & POS Procedure")
    run_sub.font.name = 'Arial'
    run_sub.font.size = Pt(11)
    run_sub.font.bold = True
    run_sub.font.color.rgb = DARK_TEXT

    # Right cell logo
    p_logo = cell_right.paragraphs[0]
    p_logo.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    logo_path = "/Users/mac2019/méra-os/apps/customer-portal/public/mera-logo-maroon.png"
    if os.path.exists(logo_path):
        p_logo.add_run().add_picture(logo_path, height=Inches(0.65))

    # Add divider line
    p_div = doc.add_paragraph()
    p_div.paragraph_format.space_before = Pt(6)
    p_div.paragraph_format.space_after = Pt(10)
    p_div_border = parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="18" w:space="1" w:color="622128"/></w:pBdr>')
    p_div._p.get_or_add_pPr().append(p_div_border)

    def add_principle_box(title, text):
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = table.cell(0, 0)
        cell.width = Inches(6.8)
        
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="622128"/>')
        cell._tc.get_or_add_tcPr().append(shd)

        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.left_indent = Inches(0.1)
        p.paragraph_format.right_indent = Inches(0.1)
        
        run_t = p.add_run(f"{title}\n")
        run_t.font.name = 'Arial'
        run_t.font.size = Pt(10.5)
        run_t.font.bold = True
        run_t.font.color.rgb = RGBColor(255, 218, 224)

        run_body = p.add_run(text)
        run_body.font.name = 'Arial'
        run_body.font.size = Pt(9.5)
        run_body.font.color.rgb = RGBColor(255, 255, 255)

        p_spacer = doc.add_paragraph()
        p_spacer.paragraph_format.space_before = Pt(0)
        p_spacer.paragraph_format.space_after = Pt(6)

    def add_section_header(title, subtitle):
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = table.cell(0, 0)
        cell.width = Inches(6.8)
        
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="622128"/>')
        cell._tc.get_or_add_tcPr().append(shd)

        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.left_indent = Inches(0.1)
        run = p.add_run(title)
        run.font.name = 'Arial'
        run.font.size = Pt(12)
        run.font.bold = True
        run.font.color.rgb = RGBColor(255, 255, 255)

        p_sub = doc.add_paragraph()
        p_sub.paragraph_format.space_before = Pt(2)
        p_sub.paragraph_format.space_after = Pt(10)
        run_sub = p_sub.add_run(subtitle)
        run_sub.font.name = 'Arial'
        run_sub.font.size = Pt(9.5)
        run_sub.font.italic = True
        run_sub.font.color.rgb = MUTED_TEXT

    def add_h3(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.font.name = 'Arial'
        run.font.size = Pt(11)
        run.font.bold = True
        run.font.color.rgb = MAROON
        
        p_border = parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="6" w:space="1" w:color="E5DADA"/></w:pBdr>')
        p._p.get_or_add_pPr().append(p_border)

    def add_callout(title, text):
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = table.cell(0, 0)
        cell.width = Inches(6.8)
        
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="FCF6F6"/>')
        borders = parse_xml(f'<w:tcBorders {nsdecls("w")}><w:left w:val="single" w:sz="24" w:space="0" w:color="622128"/><w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="none"/></w:tcBorders>')
        cell._tc.get_or_add_tcPr().append(shd)
        cell._tc.get_or_add_tcPr().append(borders)

        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.left_indent = Inches(0.1)
        p.paragraph_format.right_indent = Inches(0.1)
        
        run_t = p.add_run(f"{title}: ")
        run_t.font.name = 'Arial'
        run_t.font.size = Pt(9.5)
        run_t.font.bold = True
        run_t.font.color.rgb = MAROON

        run_body = p.add_run(text)
        run_body.font.name = 'Arial'
        run_body.font.size = Pt(9.5)
        run_body.font.color.rgb = DARK_TEXT

        p_spacer = doc.add_paragraph()
        p_spacer.paragraph_format.space_before = Pt(0)
        p_spacer.paragraph_format.space_after = Pt(4)

    def add_bullet(bold_prefix, text):
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(3)
        if bold_prefix:
            run_b = p.add_run(bold_prefix + " ")
            run_b.font.name = 'Arial'
            run_b.font.size = Pt(10)
            run_b.font.bold = True
            run_b.font.color.rgb = DARK_TEXT
        
        run_t = p.add_run(text)
        run_t.font.name = 'Arial'
        run_t.font.size = Pt(10)
        run_t.font.color.rgb = DARK_TEXT

    # ── PRINCIPLE BOX ─────────────────────────────────────────────
    add_principle_box("PRINSIP UTAMA: ATTENTION TO DETAIL & SIKAP PROAKTIF",
                      "Setiap kru WAJIB peka dan memiliki kejelian (attention to detail) terhadap lingkungan studio. Jika melihat sesuatu yang tidak benar, kotor, atau tidak pada tempatnya (misal: sampah tercecer, aksesoris berantakan, cermin bernoda, kursi miring), WAJIB LANGSUNG DIBENARKAN tanpa menunda atau menunggu diperintah.")

    # ── BAGIAN 1 ───────────────────────────────────────────────────
    add_section_header("BAGIAN 1: OPENING (KEDATANGAN & PERSIAPAN STUDIO)",
                       "Kesan pertama studio yang bersih, rapi, dan siap operasional dibangun sebelum customer pertama datang.")

    add_h3("1. Waktu Kedatangan & Ketentuan Penampilan Kru")
    add_bullet("Weekday (Senin – Kamis):", "Kru wajib tiba di studio paling lambat pukul 11.30 WIB.")
    add_bullet("Weekend (Jumat – Minggu):", "Kru shift 1 (pagi) wajib tiba pukul 08.30 WIB dan shift 2 (siang) wajib tiba pukul 14.30 WIB.")
    add_bullet("Standar Penampilan:", "Berpakaian bebas, rapi, dan estetis/keren. Wajib memakai sepatu tertutup, serta memakai deodorant dan parfum.")

    add_h3("2. Prosedur Absensi Masuk (Clock-In) & Ketentuan Denda")
    add_bullet("Langkah Clock-In:", "Buka browser di iMac, masuk ke sistem POS Dashboard (os.meraselfstudio.com), lalu buka menu Backoffice (/backoffice). Lakukan Clock-In dengan menyalakan webcam dan foto secara jelas.")
    add_callout("Catatan Penalti & Denda Keterlambatan",
                "Toleransi keterlambatan diberikan hingga 9 menit dari jam masuk (misal: 11.39 WIB pada Weekday atau 08.39 WIB / 14.39 WIB pada Weekend). Tepat pada menit ke-10 keterlambatan (misal: pukul 11.40 WIB / 08.40 WIB / 14.40 WIB), sistem secara otomatis memotong gaji kru sebesar Rp 5.000 per blok keterlambatan 10 menit (berlaku kelipatan). Aturan denda ini berlaku untuk status kru PRO dan tidak berlaku untuk kru INTERN.")

    add_h3("3. Bersih-Bersih & Persiapan Area (Lobby, Studio, Cafe Teras, Parkiran & Refill)")
    add_bullet("Area Depan, Lobby & Cafe Teras:", "Sapu dan pel seluruh lantai area depan, lobby, dan area Cafe Teras. Bersihkan & tata meja, kursi, cermin besar, dan display pajangan. Bersihkan seluruh kaca pintu masuk dan jendela dari noda dengan cairan pembersih kaca (glass cleaner). Pastikan pewangi ruangan segar.")
    add_bullet("Area Parkiran:", "Sapu dan bersihkan area parkiran dari sampah plastik, daun, atau puntung rokok agar area depan studio terlihat rapi dan bersih.")
    add_bullet("Area Studio (Basic Studio, Close Up Room, Pas Photo):", "Sapu dan bersihkan area dalam setiap studio. Rapikan seluruh properti foto ke tempat semula. Cek kebersihan background foto dari kotoran atau bekas pijakan.")
    add_bullet("Checklist Refill Bahan & Perlengkapan Wajib:", "1) Tisu wajah di setiap studio & meja rias.  2) Tisu roll & sabun cair di kamar mandi.  3) Sabun handwash di wastafel.  4) Trashbag (kantong sampah) baru di tempat sampah.  5) Cairan pembersih kaca & lap micro-fiber.")

    add_h3("4. Kesiapan Perangkat & Sistem POS")
    add_bullet("Peralatan Elektronik & Fotografi:", "Nyalakan sistem pencahayaan (lighting/flash), kamera, monitor display studio, dan printer cetak. Cek stok kertas foto, tinta printer, dan packaging fisik (pastikan cukup min. 2 hari operasional).")
    add_bullet("Akses Sistem Operasional:", "Pada iMac, pastikan terhubung ke POS Dashboard (os.meraselfstudio.com) di halaman Booking Management (/booking-management). Siapkan HP Android operasional khusus verifikasi mutasi Livin' Mandiri.")

    # ── BAGIAN 2 ───────────────────────────────────────────────────
    add_section_header("BAGIAN 2: OPERASIONAL (CUSTOMER FLOW & SESI FOTO)",
                       "Meliputi seluruh perjalanan customer mulai tiba di studio, sesi foto, transaksi kasir, distribusi, pembersihan studio, hingga pergantian shift.")

    add_h3("1. Penyambutan Customer (Hospitality 5S)")
    add_bullet("Budaya 5S:", "Sambut setiap tamu yang datang dengan menerapkan budaya 5S (Senyum, Salam, Sapa, Sopan, Santun). Tanyakan apakah customer sudah melakukan reservasi online atau hendak walk-in.")

    add_h3("2. Alur Check-In & Verifikasi Reservasi")
    add_bullet("Customer Walk-In (Langsung Datang):", "Arahkan customer untuk membuka situs Customer Portal (meraselfstudio.com) dari HP mereka (atau dibantu via sistem), pilih studio, paket foto, dan jadwal jam yang tersedia hingga melakukan pendaftaran.")
    add_bullet("Customer Reservasi Online:", "Minta customer menunjukkan screenshot tiket reservasi. Buka halaman Booking Management (os.meraselfstudio.com/booking-management) di iMac. Cari data reservasi (status PENDING).")
    add_bullet("• Verifikasi Tiket ONLINE_QRIS (Kuning):", "Cek mutasi masuk Rp 50.000 pada Livin' Mandiri HP Android. Jika terverifikasi, klik Tandai Hadir / Verified di iMac.")
    add_bullet("• Verifikasi Tiket ONLINE_KEEPSLOT (Oranye):", "Langsung klik Tandai Hadir / Verified di iMac. Tagihan dilunasi saat checkout akhir. (Slot otomatis EXPIRED jika customer tidak datang lewat 6 jam).")

    add_h3("3. Briefing Customer Sebelum Sesi")
    add_bullet("Instruksi Ruangan:", "Arahkan customer ke studio yang sesuai (Basic Studio, Close Up Room, atau Pas Photo). Jelaskan aturan sesi foto: durasi sesi foto & pemilihan foto, cara penggunaan tombol shutter remote control, serta rekomendasi warna background.")

    add_h3("4. Pelaksanaan Sesi Foto & Emotional Window")
    add_bullet("Mulai Sesi (Buka Transaksi):", "Di sistem Booking Management, ubah status reservasi customer dari VERIFIED menjadi PROCESSED. Sistem otomatis membuat sesi Transaksi Aktif (Active Transaction).")
    add_bullet("Sesi Foto & Timer:", "Jalankan timer sesuai durasi paket. Masuk sejenak ke studio untuk tes foto percobaan & memasang preset, lalu tinggalkan ruangan agar customer leluasa.")
    add_bullet("Selesai Sesi Foto:", "Saat timer berbunyi, informasikan bahwa sesi foto utama selesai. Ekspor seluruh foto dari kamera ke sistem pemilihan foto.")
    add_callout("SOP Upselling Wajib (The Emotional Window)",
                "Sambil customer memilih foto yang akan dicetak, ajak mengobrol santai mengenai kesan mereka berfoto di Méra. WAJIB tawarkan Add-Ons tambahan (cetak foto ekstra, bingkai/frame, atau varian warna cetak). Jika customer menambah item Add-On, masukkan item tersebut langsung ke dalam Transaksi Aktif customer di iMac.")

    add_h3("5. Proses Kasir, Pembayaran & Distribusi")
    add_bullet("Proses Kasir (Checkout):", "Buka Transaksi Aktif customer di Booking Management (os.meraselfstudio.com/booking-management). Pastikan semua paket & Add-Ons terinput. Masukkan potongan diskon jika ada (wajib sertakan alasan diskon). Tanyakan metode pembayaran (Cash, Transfer, atau QRIS). Selesaikan pembayaran hingga status berubah menjadi PAID.")
    add_bullet("Distribusi Cetak Fisik:", "Print foto sesuai paket/Add-On. Generate dan cetak Receipt/Struk JPG langsung dari sistem iMac (fitur Receipt Preview). Masukkan foto cetak & struk ke dalam packaging resmi Méra, lalu serahkan kepada customer dengan ramah.")
    add_bullet("Distribusi Soft File Digital:", "Unggah seluruh soft file foto ke Google Drive dengan format folder: (Tanggal) - (Nama Customer). Kirimkan link Google Drive hanya melalui DM Instagram @mera.selfstudio menggunakan template message sistem.")

    add_h3("6. Pembersihan Studio, Pengecekan Kamar Mandi & Pasca-Sesi")
    add_bullet("Pembersihan Studio Pasca-Sesi:", "Setelah customer keluar, segera bersihkan studio: rapikan properti ke tempat semula, bersihkan lantai studio, dan pastikan kondisi alat (kamera, lampu, remote) aman.")
    add_bullet("Pengecekan Berkala Kamar Mandi:", "Lakukan pengecekan & pembersihan kamar mandi secara berkala (minimal setiap 2 jam sekali atau setelah pemakaian padat). Pastikan lantai tidak becek/licin, serta tisu roll & sabun mandi selalu terisi penuh.")
    add_bullet("Insiden & Kerusakan:", "Jika ada kerusakan properti/background, komunikasikan secara ramah merujuk pada Aturan Studio. Jika terjadi gangguan teknis alat saat sesi, berikan Compliment (tambahan waktu/print) dan laporkan ke grup WA internal.")

    add_h3("7. Prosedur Pergantian Shift & Mini-Closing (Khusus Weekend / 14.30 WIB)")
    add_bullet("Pembersihan & Mini-Closing oleh Kru Shift 1:", "Sebelum pergantian shift (pukul 14.00 – 14.30 WIB), Kru Shift 1 WAJIB melakukan pembersihan mini-closing: menyapu & mengepel studio, merapikan area lobby, cafe teras, parkiran, serta pembersihan kamar mandi. Lakukan refill tisu studio, tisu roll, sabun, dan kantong sampah (trashbag) agar kru Shift 2 siap beroperasi tanpa hambatan. Kru Shift 1 melakukan Clock-Out di menu Backoffice (os.meraselfstudio.com/backoffice) saat pergantian shift.")
    add_bullet("Absensi Kru Shift 2:", "Kru Shift 2 (14.30 – 21.00 WIB) wajib hadir paling lambat pukul 14.30 WIB dan melakukan Clock-In via foto webcam. (Toleransi 9 menit, tepat 14.40 WIB denda Rp 5.000/10m dipotong otomatis oleh sistem).")
    add_bullet("Serah Terima Operasional & Uang Kas (Handover):", "Hitung fisik uang kas (cash count) di laci kasir bersama antara kru Shift 1 & Shift 2 untuk memastikan kesesuaian dengan transaksi Cash di sistem. Serahkan data transaksi berjalan (sesi foto aktif, antrean cetak, atau soft file yang belum selesai). Briefing singkat mengenai kondisi alat studio, kebersihan ruangan, dan sisa stok bahan fisik (kertas foto, tinta, packaging) kepada kru Shift 2.")

    # ── BAGIAN 3 ───────────────────────────────────────────────────
    add_section_header("BAGIAN 3: CLOSING (PENUTUPAN OPERASIONAL STUDIO)",
                       "Prosedur yang dilakukan secara tertib saat jam operasional studio berakhir.")

    add_h3("1. Pengecekan Akhir Seluruh Area Studio")
    add_bullet("Pemeriksaan Ruangan:", "Pastikan seluruh sesi foto customer telah selesai dan tidak ada customer atau barang pribadi yang tertinggal di seluruh ruangan (Lobby, Basic Studio, Close Up Room, Pas Photo, Cafe Teras, Parkiran). Lakukan penyisiran dan pembersihan akhir.")

    add_h3("2. Pengembalian Properti, Penataan Ulang & Refill Akhir")
    add_bullet("Penataan Ulang & Refill Akhir:", "Kembalikan seluruh properti foto, kursi, dan aksesoris ke posisi standar opening. Bersihkan area front desk dan rapikan sisa bahan cetak/packaging. Lakukan refill ulang seluruh perlengkapan (tisu studio, tisu roll, sabun mandi, sabun handwash, trashbag) untuk persiapan operasional besok pagi.")

    add_h3("3. Pemutusan & Pengamanan Perangkat Elektronik")
    add_bullet("Pengamanan Elektronik:", "Matikan komputer iMac dengan aman (shut down), seluruh peralatan fotografi (kamera, lampu studio, printer cetak), pendingin ruangan (AC), kipas angin, serta lampu penerangan di studio, lobby, cafe teras, dan parkiran.")

    add_h3("4. Rekapitulasi Harian (Finance & Transaksi) & Pelaporan Stok")
    add_callout("Prosedur Rekapitulasi Keuangan Harian (Finance Recap)",
                "1. Buka menu Backoffice (/backoffice) pada halaman Finance Dashboard di os.meraselfstudio.com.\n"
                "2. Periksa total omzet harian transaksi berstatus PAID (Cash, QRIS, Transfer).\n"
                "3. Lakukan hitung fisik (cash count) uang di laci kasir dan pastikan cocok dengan Total Cash sistem.\n"
                "4. Cocokkan mutasi QRIS & Transfer dengan aplikasi bank (Livin' Mandiri).\n"
                "5. Pastikan pengeluaran operasional/kas kecil (jika ada) sudah diinput di menu Expenses.\n"
                "6. Kirimkan laporan rekap harian (Cash, QRIS/Transfer, Diskon, Expenses, Total Omzet) ke grup WA internal/Owner.")
    add_bullet("Pelaporan Stok:", "Cek sisa stok fisik kertas foto, tinta, dan packaging. Jika menipis, sertakan catatan pada pesan laporan penutupan di grup WA.")

    add_h3("5. Absensi Keluar Kru (Clock-Out) & Penguncian Studio")
    add_bullet("Clock-Out & Penguncian:", "Buka menu Backoffice (/backoffice) pada os.meraselfstudio.com dan lakukan Clock-Out menggunakan foto webcam. Matikan saklar listrik utama yang tidak diperlukan, kunci seluruh pintu studio rapat-rapat, dan pastikan area luar studio dan parkiran aman sebelum pulang.")

    # Save document
    doc.save(filename)
    print(f"Successfully saved {filename}")

if __name__ == "__main__":
    create_sop_docx("/Users/mac2019/méra-os/docs/SOP Méra 3.0.docx")
    create_sop_docx("/Users/mac2019/méra-os/docs/SOP Méra 2.0.docx")
