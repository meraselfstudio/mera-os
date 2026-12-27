import React, { useEffect, useState } from 'react'
import {
  Award,
  Bluetooth,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  LogOut,
  Moon,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  Sheet,
  Sun,
  User,
  Wifi,
} from 'lucide-react'
import { bluetoothPrinter, type BluetoothPrinterState } from './bluetoothPrinter'
import { getHauseSheetWebhookUrl, setHauseSheetWebhookUrl } from './hauseSheetSync'
import { CafeReceipt } from './CafeReceipt'
import { CafeProductManagementView } from './CafeProductManagementView'
import {
  DEFAULT_RECEIPT_SETTINGS,
  loadReceiptSettings,
  saveReceiptSettingsToStorage,
  type HauseReceiptSettings,
} from './receiptSettings'
import type { CafeOrder } from './types'
import './cafePos.css'

export { loadReceiptSettings, type HauseReceiptSettings }

interface CafeSettingsViewProps {
  staffName: string
  role: 'owner' | 'crew' | null
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onOpenAttendance: () => void
  onOpenMembers?: () => void
  onLogout: () => void
}

const SAMPLE_PREVIEW_ORDER: CafeOrder = {
  id: 'preview-order',
  order_number: 'MH-2512-008',
  order_type: 'DINE_IN',
  table_number: '4',
  customer_name: 'Nadia',
  subtotal: 55000,
  discount_amount: 0,
  discount_type: 'NONE',
  total_amount: 55000,
  payment_method: 'CASH',
  cash_tendered: 100000,
  change_amount: 45000,
  status: 'PAID',
  cashier_name: 'Nona',
  created_at: new Date().toISOString(),
  items: [
    {
      id: 'sample-1',
      product_id: 'p1',
      product_name: 'Kopi Susu',
      price: 23000,
      quantity: 1,
      notes: 'Less sugar, less ice',
      subtotal: 23000,
    },
    {
      id: 'sample-2',
      product_id: 'p2',
      product_name: 'Golden Aromatic Sandwich',
      price: 32000,
      quantity: 1,
      subtotal: 32000,
    },
  ],
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      role="switch"
      aria-checked={checked}
      style={{
        width: '44px',
        height: '24px',
        borderRadius: '999px',
        border: 'none',
        padding: '2px',
        background: checked ? 'var(--hause-maroon)' : 'var(--hause-border-strong)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: checked ? 'flex-end' : 'flex-start',
        transition: 'background 0.15s ease',
        flexShrink: 0,
      }}
    >
      <span style={{ width: '20px', height: '20px', borderRadius: '999px', background: '#fff', display: 'block', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
    </button>
  )
}

export const CafeSettingsView: React.FC<CafeSettingsViewProps> = ({
  staffName,
  role,
  theme,
  onToggleTheme,
  onOpenAttendance,
  onOpenMembers,
  onLogout,
}) => {
  const [btState, setBtState] = useState<BluetoothPrinterState>(bluetoothPrinter.state)
  const [receipt, setReceipt] = useState<HauseReceiptSettings>(() => loadReceiptSettings())
  const [showPreview, setShowPreview] = useState(true)
  const [savedToast, setSavedToast] = useState<string | null>(null)
  const [printingTest, setPrintingTest] = useState(false)
  const [sheetWebhook, setSheetWebhook] = useState<string>(() => getHauseSheetWebhookUrl())
  const [showProductMgmt, setShowProductMgmt] = useState(false)

  useEffect(() => {
    const unsub = bluetoothPrinter.subscribe((s) => setBtState(s))
    return () => unsub()
  }, [])

  const showToast = (msg: string) => {
    setSavedToast(msg)
    window.setTimeout(() => setSavedToast((c) => (c === msg ? null : c)), 2500)
  }

  const updateReceipt = (patch: Partial<HauseReceiptSettings>, toastMsg?: string) => {
    setReceipt((prev) => {
      const next = { ...prev, ...patch }
      saveReceiptSettingsToStorage(next)
      return next
    })
    if (toastMsg) showToast(toastMsg)
  }

  const handleSaveReceipt = () => {
    saveReceiptSettingsToStorage(receipt)
    showToast('Desain struk disimpan')
  }

  const handleResetReceipt = () => {
    setReceipt({ ...DEFAULT_RECEIPT_SETTINGS })
    saveReceiptSettingsToStorage(DEFAULT_RECEIPT_SETTINGS)
    showToast('Desain struk dikembalikan ke default')
  }

  const handleTestPrint = async () => {
    setPrintingTest(true)
    saveReceiptSettingsToStorage(receipt)
    try {
      const res = await bluetoothPrinter.printReceipt({
        ...SAMPLE_PREVIEW_ORDER,
        cashier_name: staffName,
        created_at: new Date().toISOString(),
      })
      showToast(res.success ? 'Test print berhasil dikirim' : res.message || 'Gagal test print')
    } catch (e: any) {
      showToast(e?.message || 'Printer belum terhubung')
    } finally {
      setPrintingTest(false)
    }
  }

  if (showProductMgmt) {
    return <CafeProductManagementView role={role} onBack={() => setShowProductMgmt(false)} />
  }

  return (
    <div style={{ padding: '16px 14px 108px', display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '640px', margin: '0 auto', width: '100%' }}>
      {savedToast && (
        <div
          style={{
            position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
            background: '#261815', color: '#FAF6F0', border: '1px solid rgba(229,184,135,0.4)',
            padding: '9px 16px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
            zIndex: 9999, boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
          }}
        >
          {savedToast}
        </div>
      )}

      {/* Brand Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 2px 4px' }}>
        <img
          src="/mera%20hause%20logo.png"
          alt="Méra Hause"
          className="hause-logo-img"
          style={{ height: '28px', width: 'auto', objectFit: 'contain' }}
        />
        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-soft)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Setting
        </span>
      </div>

      {/* 1. AKUN & AKSES */}
      <div className="hause-card" style={{ overflow: 'hidden' }}>
        <div
          style={{
            padding: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            borderBottom: '1px solid var(--hause-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--hause-maroon-soft)', color: 'var(--hause-price)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <User size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--hause-ink)' }}>{staffName}</div>
              <div style={{ fontSize: '11.5px', color: 'var(--hause-ink-muted)' }}>
                {role === 'owner' ? 'Owner' : 'Crew Méra Hause'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 12px', borderRadius: '10px',
              border: '1px solid rgba(197, 48, 48, 0.28)', background: 'var(--hause-danger-soft)', color: 'var(--hause-danger)',
              fontSize: '12px', fontWeight: 700, cursor: 'pointer',
            }}
          >
            <LogOut size={14} /> Keluar
          </button>
        </div>

        {role !== 'owner' && (
          <button
            type="button"
            onClick={onOpenAttendance}
            style={{
              width: '100%', padding: '13px 14px', border: 'none',
              borderBottom: '1px solid var(--hause-border)',
              background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer',
              color: 'var(--hause-ink)', textAlign: 'left',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Clock3 size={17} color="var(--hause-price)" />
              <span>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                  Absensi &amp; Clock-Out
                </div>
                <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', marginTop: '1px' }}>
                  Clock-out pulang atau ganti shift
                </div>
              </span>
            </span>
            <ChevronRight size={16} color="var(--hause-ink-soft)" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowProductMgmt(true)}
          style={{
            width: '100%', padding: '13px 14px', border: 'none',
            borderBottom: onOpenMembers ? '1px solid var(--hause-border)' : 'none',
            background: 'transparent',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer',
            color: 'var(--hause-ink)', textAlign: 'left',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Package size={17} color="var(--hause-price)" />
            <span>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
                Product Management
              </div>
              <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', marginTop: '1px' }}>
                Kelola menu, harga, kategori &amp; stok habis
              </div>
            </span>
          </span>
          <ChevronRight size={16} color="var(--hause-ink-soft)" />
        </button>

        {onOpenMembers && (
          <button
            type="button"
            onClick={onOpenMembers}
            style={{
              width: '100%', padding: '13px 14px', border: 'none', background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer',
              color: 'var(--hause-ink)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: 700 }}>
              <Award size={16} color="var(--hause-gold)" />
              Member Management
            </span>
            <ChevronRight size={16} color="var(--hause-ink-soft)" />
          </button>
        )}
      </div>

      {/* 2. TAMPILAN */}
      <div className="hause-card" style={{ padding: '13px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {theme === 'dark' ? <Moon size={17} color="var(--hause-gold)" /> : <Sun size={17} color="var(--hause-gold)" />}
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>Mode Gelap</div>
            <div style={{ fontSize: '11px', color: 'var(--hause-ink-soft)' }}>
              {theme === 'dark' ? 'Roasted Espresso Dark' : 'Warm Editorial Cafe'}
            </div>
          </div>
        </div>
        <ToggleSwitch checked={theme === 'dark'} onChange={onToggleTheme} />
      </div>

      {/* 3. PRINTER BLUETOOTH */}
      <div className="hause-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Bluetooth size={17} color={btState.isConnected ? 'var(--hause-emerald)' : 'var(--hause-ink-muted)'} />
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>Printer Thermal Bluetooth</div>
            <div style={{ fontSize: '11px', color: btState.isConnected ? 'var(--hause-emerald)' : 'var(--hause-ink-soft)', fontWeight: 600 }}>
              {btState.isConnected ? `Terhubung: ${btState.deviceName || 'Thermal BT'}` : 'Belum terhubung'}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            onClick={() => bluetoothPrinter.connect()}
            className="hause-btn-primary"
            style={{ padding: '10px 12px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Bluetooth size={14} />
            {btState.isConnected ? 'Ganti Printer' : 'Sambungkan'}
          </button>

          <button
            type="button"
            disabled={!btState.isConnected || printingTest}
            onClick={handleTestPrint}
            className="hause-btn-secondary"
            style={{
              padding: '10px 12px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              opacity: !btState.isConnected ? 0.5 : 1,
            }}
          >
            <Printer size={14} />
            {printingTest ? 'Mencetak...' : 'Test Print'}
          </button>
        </div>
      </div>

      {/* 4. DESAIN STRUK (DETAILED + LIVE PREVIEW) */}
      <div className="hause-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 800, color: 'var(--hause-ink)' }}>
            <Receipt size={16} color="var(--hause-price)" />
            Desain Struk
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="hause-icon-pill"
              style={{ height: '30px', fontSize: '11px' }}
            >
              <Eye size={13} />
              <span>{showPreview ? 'Tutup Preview' : 'Preview'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetReceipt}
              className="hause-icon-pill"
              style={{ height: '30px', padding: '0 8px' }}
              title="Reset default"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        {/* Live Thermal Receipt Preview */}
        {showPreview && (
          <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--hause-bg)', border: '1px solid var(--hause-border)' }}>
            <CafeReceipt
              order={{ ...SAMPLE_PREVIEW_ORDER, cashier_name: staffName }}
              settingsOverride={receipt}
            />
          </div>
        )}

        {/* Paper Width, Font Size, Divider Style */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Lebar Kertas</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateReceipt({ paperWidth: w })}
                  style={{
                    padding: '6px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: receipt.paperWidth === w ? 'var(--hause-maroon)' : 'transparent',
                    color: receipt.paperWidth === w ? '#fff' : 'var(--hause-ink-muted)',
                  }}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Ukuran Font</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
              {(
                [
                  { id: 'sm', label: 'S' },
                  { id: 'md', label: 'M' },
                  { id: 'lg', label: 'L' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateReceipt({ fontSize: f.id })}
                  style={{
                    padding: '6px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: receipt.fontSize === f.id ? 'var(--hause-maroon)' : 'transparent',
                    color: receipt.fontSize === f.id ? '#fff' : 'var(--hause-ink-muted)',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Gaya Font Struk</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
            {(
              [
                { id: 'modern', label: 'Modern' },
                { id: 'editorial', label: 'Editorial' },
                { id: 'classic', label: 'Klasik' },
              ] as const
            ).map((ff) => (
              <button
                key={ff.id}
                type="button"
                onClick={() => updateReceipt({ fontFamily: ff.id })}
                style={{
                  padding: '6px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                  background: (receipt.fontFamily || 'modern') === ff.id ? 'var(--hause-maroon)' : 'transparent',
                  color: (receipt.fontFamily || 'modern') === ff.id ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                {ff.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Mode Cetak Thermal (Iware MP-58SB)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
            {(
              [
                { id: 'graphic', label: 'Grafis (Logo + Font)' },
                { id: 'text', label: 'Teks Cepat' },
              ] as const
            ).map((tm) => (
              <button
                key={tm.id}
                type="button"
                onClick={() => updateReceipt({ thermalMode: tm.id })}
                style={{
                  padding: '6px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '11.5px', fontWeight: 700,
                  background: (receipt.thermalMode || 'graphic') === tm.id ? 'var(--hause-maroon)' : 'transparent',
                  color: (receipt.thermalMode || 'graphic') === tm.id ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                {tm.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Garis Pemisah</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', background: 'var(--hause-surface-soft)', padding: '3px', borderRadius: '9px' }}>
            {(
              [
                { id: 'dashed', label: '- - -' },
                { id: 'double', label: '= = =' },
                { id: 'dotted', label: '. . .' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => updateReceipt({ dividerStyle: d.id })}
                style={{
                  padding: '6px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 800,
                  background: receipt.dividerStyle === d.id ? 'var(--hause-maroon)' : 'transparent',
                  color: receipt.dividerStyle === d.id ? '#fff' : 'var(--hause-ink-muted)',
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Header Fields */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Nama Outlet</label>
            <input
              value={receipt.outletName}
              onChange={(e) => setReceipt((r) => ({ ...r, outletName: e.target.value }))}
              className="hause-input"
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Tagline</label>
            <input
              value={receipt.tagline}
              onChange={(e) => setReceipt((r) => ({ ...r, tagline: e.target.value }))}
              className="hause-input"
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <input
            value={receipt.address}
            onChange={(e) => setReceipt((r) => ({ ...r, address: e.target.value }))}
            placeholder="Alamat baris 1"
            className="hause-input"
          />
          <input
            value={receipt.addressLine2}
            onChange={(e) => setReceipt((r) => ({ ...r, addressLine2: e.target.value }))}
            placeholder="Alamat baris 2 / No WA (opsional)"
            className="hause-input"
          />
          <input
            value={receipt.instagram}
            onChange={(e) => setReceipt((r) => ({ ...r, instagram: e.target.value }))}
            placeholder="Instagram (misal: @mera.hause)"
            className="hause-input"
          />
        </div>

        {/* Display Toggles */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', padding: '10px 12px', borderRadius: '12px', background: 'var(--hause-surface-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)' }}>Tampilkan Logo Méra Hause</span>
            <ToggleSwitch checked={receipt.showLogo} onChange={() => updateReceipt({ showLogo: !receipt.showLogo })} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)' }}>Tampilkan Nama Kasir</span>
            <ToggleSwitch checked={receipt.showCashier} onChange={() => updateReceipt({ showCashier: !receipt.showCashier })} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)' }}>Tampilkan Pelanggan &amp; Meja</span>
            <ToggleSwitch checked={receipt.showCustomer} onChange={() => updateReceipt({ showCustomer: !receipt.showCustomer })} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)' }}>Tampilkan Catatan Item</span>
            <ToggleSwitch checked={receipt.showItemNotes} onChange={() => updateReceipt({ showItemNotes: !receipt.showItemNotes })} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Wifi size={14} color="var(--hause-price)" /> Cetak Info Wi-Fi
            </span>
            <ToggleSwitch checked={receipt.showWifi} onChange={() => updateReceipt({ showWifi: !receipt.showWifi })} />
          </div>

          {receipt.showWifi && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', paddingTop: '2px' }}>
              <input
                value={receipt.wifiName}
                onChange={(e) => setReceipt((r) => ({ ...r, wifiName: e.target.value }))}
                placeholder="Nama Wi-Fi (SSID)"
                className="hause-input"
              />
              <input
                value={receipt.wifiPassword}
                onChange={(e) => setReceipt((r) => ({ ...r, wifiPassword: e.target.value }))}
                placeholder="Password Wi-Fi"
                className="hause-input"
              />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--hause-border)', paddingTop: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--hause-ink)' }}>Auto-print setelah bayar</span>
            <ToggleSwitch checked={receipt.autoPrint} onChange={() => updateReceipt({ autoPrint: !receipt.autoPrint })} />
          </div>
        </div>

        {/* Footer Lines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>Footer Struk</label>
          <input
            value={receipt.footer}
            onChange={(e) => setReceipt((r) => ({ ...r, footer: e.target.value }))}
            placeholder="Pesan footer baris 1"
            className="hause-input"
          />
          <input
            value={receipt.footerLine2}
            onChange={(e) => setReceipt((r) => ({ ...r, footerLine2: e.target.value }))}
            placeholder="Pesan footer baris 2 (opsional)"
            className="hause-input"
          />
        </div>

        <button
          type="button"
          onClick={handleSaveReceipt}
          className="hause-btn-primary"
          style={{ padding: '12px', fontSize: '13.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          <Check size={15} /> Simpan Desain Struk
        </button>
      </div>

      {/* 5. Auto-Sync Google Sheet (Expenses -> Tab 1-31) */}
      {role === 'owner' && (
        <div
          style={{
            background: 'var(--hause-surface)',
            border: '1px solid var(--hause-border)',
            borderRadius: '16px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sheet size={16} color="var(--hause-emerald)" />
            <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--hause-ink)' }}>
              Auto-Sync Expenses ke Google Sheet
            </span>
          </div>
          <input
            value={sheetWebhook}
            onChange={(e) => setSheetWebhook(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="hause-input"
            style={{ fontSize: '12px' }}
          />
          <button
            type="button"
            onClick={() => {
              const clean = sheetWebhook.trim()
              if (clean && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(clean)) {
                showToast('URL harus berformat https://script.google.com/macros/s/.../exec')
                return
              }
              setHauseSheetWebhookUrl(clean)
              showToast(clean ? 'URL Sync Google Sheet aktif!' : 'URL Sync Google Sheet dihapus')
            }}
            className="hause-btn-primary"
            style={{ padding: '10px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Check size={14} /> Simpan URL Sheet Sync
          </button>
        </div>
      )}
    </div>
  )
}
