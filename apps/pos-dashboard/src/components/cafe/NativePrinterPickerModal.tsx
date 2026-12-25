import React, { useState } from 'react'
import { Bluetooth, CheckCircle2, Printer, RefreshCw, X } from 'lucide-react'
import { bluetoothPrinter, type BluetoothPrinterState } from './bluetoothPrinter'

interface NativePrinterPickerModalProps {
  btState: BluetoothPrinterState
  onToast?: (msg: string) => void
}

export const NativePrinterPickerModal: React.FC<NativePrinterPickerModalProps> = ({
  btState,
  onToast,
}) => {
  const [testing, setTesting] = useState(false)

  if (!btState.isNativeSpp || !btState.showPicker) return null

  const handleSelect = async (address: string, name: string) => {
    const ok = await bluetoothPrinter.connectByAddress(address, name)
    if (ok) {
      onToast?.(`Terhubung ke printer ${name}`)
    }
  }

  const handleTestPrint = async () => {
    setTesting(true)
    const res = await bluetoothPrinter.printTest()
    setTesting(false)
    onToast?.(res.message)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={() => bluetoothPrinter.closePicker()}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          background: '#1C1414',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 20,
          padding: 20,
          color: '#FFF',
          boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: 'rgba(139, 46, 56, 0.3)',
                color: '#F5D08A',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Bluetooth size={18} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800 }}>Printer Thermal Bluetooth</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>
                Mode Native SPP (Iware MP-58SB)
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => bluetoothPrinter.closePicker()}
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              border: 'none',
              background: 'rgba(255,255,255,0.08)',
              color: '#FFF',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Status Bar */}
        {btState.isConnected && btState.deviceName && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <CheckCircle2 size={16} color="#34D399" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#A7F3D0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Terhubung: {btState.deviceName}
                </div>
                {btState.deviceAddress && (
                  <div style={{ fontSize: 10, color: 'rgba(167,243,208,0.75)' }}>{btState.deviceAddress}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestPrint}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 10,
                border: 'none',
                background: '#10B981',
                color: '#062016',
                fontSize: 12,
                fontWeight: 800,
                cursor: testing ? 'wait' : 'pointer',
                flexShrink: 0,
              }}
            >
              <Printer size={14} />
              {testing ? 'Mencetak...' : 'Test Print'}
            </button>
          </div>
        )}

        {btState.error && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#FCA5A5',
              fontSize: 12,
              marginBottom: 12,
              lineHeight: 1.45,
            }}
          >
            {btState.error}
          </div>
        )}

        {/* Paired Devices List */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)' }}>
            Perangkat Bluetooth Ter-pair
          </span>
          <button
            type="button"
            onClick={() => void bluetoothPrinter.refreshPairedDevices()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              border: 'none',
              background: 'transparent',
              color: '#F5D08A',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>

        <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {btState.pairedDevices.length === 0 ? (
            <div
              style={{
                padding: 16,
                borderRadius: 12,
                background: 'rgba(255,255,255,0.04)',
                fontSize: 12,
                color: 'rgba(255,255,255,0.65)',
                textAlign: 'center',
                lineHeight: 1.5,
              }}
            >
              Belum ada printer yang ter-pair di tablet ini.
              <br />
              Buka <b>Pengaturan → Bluetooth</b> Android lalu pasangkan <b>MP-58SB / Iware</b> (PIN biasanya <code>0000</code> atau <code>1234</code>), lalu klik <b>Refresh</b>.
            </div>
          ) : (
            btState.pairedDevices.map((dev) => {
              const isSelected = btState.deviceAddress === dev.address && btState.isConnected
              return (
                <button
                  key={dev.address}
                  type="button"
                  disabled={btState.isConnecting}
                  onClick={() => void handleSelect(dev.address, dev.name)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: isSelected
                      ? '1px solid rgba(52, 211, 153, 0.5)'
                      : dev.isLikelyPrinter
                        ? '1px solid rgba(245, 208, 138, 0.35)'
                        : '1px solid rgba(255,255,255,0.08)',
                    background: isSelected
                      ? 'rgba(16, 185, 129, 0.14)'
                      : dev.isLikelyPrinter
                        ? 'rgba(245, 208, 138, 0.08)'
                        : 'rgba(255,255,255,0.04)',
                    color: '#FFF',
                    cursor: btState.isConnecting ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{dev.name}</span>
                      {dev.isLikelyPrinter && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: 99,
                            background: 'rgba(245, 208, 138, 0.2)',
                            color: '#F5D08A',
                          }}
                        >
                          PRINTER
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 2 }}>
                      {dev.address}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: isSelected ? '#34D399' : '#F5D08A', flexShrink: 0 }}>
                    {btState.isConnecting ? 'Menyambung...' : isSelected ? 'Aktif' : 'Pilih'}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div style={{ marginTop: 12, fontSize: 11, color: 'rgba(255,255,255,0.45)', lineHeight: 1.45 }}>
          Tip: Printer yang dipilih otomatis tersimpan dan akan auto-reconnect tiap kali kamu cetak struk.
        </div>
      </div>
    </div>
  )
}
