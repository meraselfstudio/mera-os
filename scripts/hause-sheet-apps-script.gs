/**
 * Méra Hause — Auto-Sync Expenses ke Google Sheet Rekap (Tab 1–31)
 * Cara pasang:
 * 1. Buka Google Sheet Rekap Méra Hause → Extensions → Apps Script
 * 2. Hapus isi default, paste seluruh kode ini, lalu klik Save (Ctrl/Cmd+S)
 * 3. Klik Deploy → New deployment → Type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy Web App URL (https://script.google.com/macros/s/.../exec)
 * 5. Tempel di aplikasi Méra Hause → Setting → Auto-Sync Google Sheet
 */

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var day = String(parseInt(payload.day, 10) || new Date().getDate());
    var items = Array.isArray(payload.items) ? payload.items : [];

    if (items.length === 0) {
      return jsonOut({ ok: false, error: 'Tidak ada item untuk disimpan' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(day);
    if (!sheet) {
      return jsonOut({ ok: false, error: 'Tab tanggal "' + day + '" tidak ditemukan di Sheet' });
    }

    // Cari baris kosong pertama di Kolom B mulai dari baris 6
    // (Kolom B = Item, C = Nominal, D = Kriteria, E = Pembayaran; F:G rumus tidak disentuh)
    var maxCheck = Math.max(sheet.getLastRow() + 5, 60);
    var colB = sheet.getRange(6, 2, maxCheck - 5, 1).getValues();
    var nextRow = 6;
    for (var i = 0; i < colB.length; i++) {
      if (String(colB[i][0] || '').trim() === '') {
        nextRow = 6 + i;
        break;
      }
      nextRow = 6 + i + 1;
    }

    var written = 0;
    for (var j = 0; j < items.length; j++) {
      var it = items[j] || {};
      var name = String(it.name || '').trim();
      var amount = Number(it.amount) || 0;
      var category = String(it.category || 'Bahan Baku').trim();
      var payment = String(it.payment || 'Cash').trim();
      if (!name || amount <= 0) continue;

      sheet.getRange(nextRow, 2, 1, 4).setValues([[name, amount, category, payment]]);
      nextRow++;
      written++;
    }

    return jsonOut({ ok: true, sheet: day, written: written });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doGet() {
  return jsonOut({ ok: true, service: 'Mera Hause Sheet Sync' });
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
