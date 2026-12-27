import React, { useState, useEffect } from 'react'
import {
  X,
  CreditCard,
  Banknote,
  QrCode,
  Printer,
  Bluetooth,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Sparkles,
  ClipboardCheck,
} from 'lucide-react'
import type { CafeOrder, CafePaymentMethod } from './types'
import { bluetoothPrinter, type BluetoothPrinterState } from './bluetoothPrinter'
import { CafeReceipt } from './CafeReceipt'
import { calcHauseStampReward, HAUSE_STAMP_TARGET } from './cafeMemberSync'

interface CafeCheckoutModalProps {
  order: CafeOrder
  onClose: () => void
  onComplete: (completedOrder: CafeOrder) => void
}

export const CafeCheckoutModal: React.FC<CafeCheckoutModalProps> = ({
  order,
  onClose,
  onComplete,
}) => {
  const [method, setMethod] = useState<CafePaymentMethod>(order.payment_method || 'CASH')
  const [cashTendered, setCashTendered] = useState<number>(order.total_amount)
  const [customCashInput, setCustomCashInput] = useState<string>(order.total_amount.toString())
  const [splitCashInput, setSplitCashInput] = useState<string>(
    order.payment_method === 'CASH_QRIS' ? String(Math.floor(order.total_amount / 2)) : ''
  )
  const [discountNominal, setDiscountNominal] = useState<number>(order.discount_amount || 0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [finalOrder, setFinalOrder] = useState<CafeOrder>(order)
  const [printStatus, setPrintStatus] = useState<string | null>(null)
  const [printMode, setPrintMode] = useState<'customer' | 'checker'>('customer')
  const [btState, setBtState] = useState<BluetoothPrinterState>(bluetoothPrinter.state)

  useEffect(() => {
    const unsub = bluetoothPrinter.subscribe((state) => {
      setBtState(state)
    })
    return () => unsub()
  }, [])

  const currentTotal = Math.max(0, order.subtotal - discountNominal)
  const splitCashAmount = Math.min(currentTotal, Math.max(0, Number(splitCashInput.replace(/\D/g, '')) || 0))
  const splitQrisAmount = Math.max(0, currentTotal - splitCashAmount)
  const changeAmount = method === 'CASH' ? Math.max(0, cashTendered - currentTotal) : 0
  const isCashSufficient =
    method === 'CASH'
      ? cashTendered >= currentTotal
      : method === 'CASH_QRIS'
      ? splitCashAmount > 0 && splitQrisAmount > 0
      : true

  // Standard Indonesian cash denominations
  const denominationPresets = [
    { label: 'Uang Pas', value: currentTotal },
    { label: 'Rp 20.000', value: 20000 },
    { label: 'Rp 50.000', value: 50000 },
    { label: 'Rp 100.000', value: 100000 },
    { label: 'Rp 150.000', value: 150000 },
    { label: 'Rp 200.000', value: 200000 },
  ]

  const addDenominationBills = [
    { label: '+5rb', delta: 5000 },
    { label: '+10rb', delta: 10000 },
    { label: '+20rb', delta: 20000 },
    { label: '+50rb', delta: 50000 },
  ]

  const handleCustomCash = (val: string) => {
    const clean = val.replace(/\D/g, '')
    setCustomCashInput(clean)
    setCashTendered(Number(clean) || 0)
  }

  const handleSelectQuickCash = (amt: number) => {
    setCashTendered(amt)
    setCustomCashInput(amt.toString())
  }

  const handleConnectBluetooth = async () => {
    await bluetoothPrinter.connect()
  }

  const handleFinishPayment = async () => {
    if (!isCashSufficient) return

    setIsProcessing(true)

    const splitNote =
      method === 'CASH_QRIS'
        ? `Split Cash Rp ${splitCashAmount.toLocaleString('id-ID')} + QRIS Rp ${splitQrisAmount.toLocaleString('id-ID')}`
        : null

    const baseMemberStamps =
      typeof order.member_stamps_after === 'number'
        ? Math.max(0, order.member_stamps_after - calcHauseStampReward(order.total_amount))
        : null

    const updatedOrder: CafeOrder = {
      ...order,
      subtotal: order.subtotal,
      discount_amount: discountNominal,
      total_amount: currentTotal,
      payment_method: method,
      cash_tendered:
        method === 'CASH'
          ? cashTendered
          : method === 'CASH_QRIS'
          ? splitCashAmount
          : currentTotal,
      change_amount: changeAmount,
      notes: splitNote ? [order.notes, splitNote].filter(Boolean).join(' · ') : order.notes,
      member_stamps_after:
        baseMemberStamps !== null
          ? Math.min(HAUSE_STAMP_TARGET, baseMemberStamps + calcHauseStampReward(currentTotal))
          : order.member_stamps_after,
      status: 'PAID',
    }

    setFinalOrder(updatedOrder)

    // Trigger immediate direct print to Bluetooth Thermal Printer!
    const res = await bluetoothPrinter.printReceipt(updatedOrder)
    setPrintStatus(res.message)

    setIsProcessing(false)
    setIsFinished(true)
    onComplete(updatedOrder)
  }

  const handleReprint = async () => {
    setPrintMode('customer')
    const res = await bluetoothPrinter.printReceipt(finalOrder)
    setPrintStatus(res.message)
  }

  const handlePrintChecker = async () => {
    setPrintMode('checker')
    const res = await bluetoothPrinter.printChecker(finalOrder)
    setPrintStatus(res.message)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
        fontFamily: 'var(--mera-font, system-ui, sans-serif)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: isFinished ? '420px' : '580px',
          background: 'var(--hause-surface-elevated)',
          border: '1px solid var(--hause-border-strong)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90vh',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--hause-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255, 255, 255, 0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: isFinished ? 'rgba(168, 197, 160, 0.2)' : 'rgba(98, 33, 40, 0.25)',
                color: isFinished ? '#A8C5A0' : '#E0B88A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isFinished ? <CheckCircle2 size={18} /> : <CreditCard size={18} />}
            </div>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--hause-ink)', margin: 0 }}>
                {isFinished ? 'Pembayaran Sukses' : 'Pembayaran POS Méra Hause'}
              </h2>
              <p style={{ fontSize: '11px', color: 'var(--hause-ink-soft)', margin: 0 }}>
                Order #{order.order_number} • {order.items?.length || 0} item
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--hause-ink-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
          {isFinished ? (
            /* Post-Payment Success View */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
              <div
                style={{
                  background: 'rgba(34, 197, 94, 0.1)',
                  border: '1px solid rgba(34, 197, 94, 0.25)',
                  borderRadius: '12px',
                  padding: '14px',
                  width: '100%',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--hause-emerald)' }}>
                  Transaksi Selesai & Berhasil Dicatat!
                </div>
                {printStatus && (
                  <div style={{ fontSize: '11px', color: 'var(--hause-ink-muted)', marginTop: '4px' }}>
                    {printStatus}
                  </div>
                )}
              </div>

              {/* Receipt / Checker Preview */}
              <CafeReceipt order={finalOrder} mode={printMode} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '100%' }}>
                  <button
                    onClick={handleReprint}
                    style={{
                      padding: '11px 10px',
                      borderRadius: '10px',
                      border: '1px solid var(--hause-border-strong)',
                      background: 'var(--hause-surface-soft)',
                      color: 'var(--hause-ink)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    <Printer size={15} /> Print Struk
                  </button>

                  <button
                    onClick={handlePrintChecker}
                    style={{
                      padding: '11px 10px',
                      borderRadius: '10px',
                      border: '1px solid var(--hause-maroon)',
                      background: 'var(--hause-maroon-soft)',
                      color: 'var(--hause-price)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    <ClipboardCheck size={15} /> Print Checker
                  </button>
                </div>

                <button
                  onClick={onClose}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#622128',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '13.5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={16} /> Transaksi Baru
                </button>
              </div>
            </div>
          ) : (
            /* Active Checkout Form */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Bluetooth Printer Status Banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  background: btState.isConnected
                    ? 'rgba(34, 197, 94, 0.1)'
                    : 'var(--hause-surface-soft)',
                  border: `1px solid ${
                    btState.isConnected ? 'rgba(34, 197, 94, 0.3)' : 'var(--hause-border)'
                  }`,
                  borderRadius: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bluetooth
                    size={16}
                    color={btState.isConnected ? 'var(--hause-emerald)' : 'var(--hause-ink-soft)'}
                  />
                  <div style={{ fontSize: '11px' }}>
                    <span style={{ color: 'var(--hause-ink-muted)' }}>Printer Thermal: </span>
                    <span style={{ color: btState.isConnected ? 'var(--hause-emerald)' : 'var(--hause-ink)', fontWeight: 600 }}>
                      {btState.isConnected
                        ? `${btState.deviceName || 'Thermal BT'}`
                        : 'Belum Tersambung'}
                    </span>
                  </div>
                </div>

                {!btState.isConnected && (
                  <button
                    onClick={handleConnectBluetooth}
                    style={{
                      padding: '4px 10px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '6px',
                      border: '1px solid rgba(139, 26, 26, 0.6)',
                      background: 'rgba(98, 33, 40, 0.25)',
                      color: 'var(--hause-price)',
                      cursor: 'pointer',
                    }}
                  >
                    Sambungkan BT
                  </button>
                )}
              </div>

              {/* Total Summary Card */}
              <div
                style={{
                  background: 'rgba(98, 33, 40, 0.2)',
                  border: '1px solid rgba(139, 26, 26, 0.4)',
                  borderRadius: '12px',
                  padding: '16px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '11px', color: 'var(--hause-price)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Total Tagihan
                </div>
                <div style={{ fontSize: '30px', fontWeight: 800, color: 'var(--hause-ink)', marginTop: '4px' }} className="hause-num">
                  Rp {currentTotal.toLocaleString('id-ID')}
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <div style={{ fontSize: '12px', color: 'var(--hause-ink-muted)', marginBottom: '8px', fontWeight: 600 }}>
                  Metode Pembayaran
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {(
                    [
                      { id: 'CASH', label: 'Cash', icon: Banknote },
                      { id: 'QRIS', label: 'QRIS', icon: QrCode },
                      { id: 'TRANSFER', label: 'Transfer', icon: CreditCard },
                    ] as const
                  ).map((m) => {
                    const active = method === m.id
                    const Icon = m.icon
                    return (
                      <button
                        key={m.id}
                        onClick={() => setMethod(m.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '12px 8px',
                          borderRadius: '11px',
                          border: active ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                          background: active ? 'var(--hause-maroon)' : 'var(--hause-surface)',
                          color: active ? '#fff' : 'var(--hause-ink-muted)',
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '12.5px',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <Icon size={16} />
                        <span>{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Split Payment Cash + QRIS Inputs */}
              {method === 'CASH_QRIS' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                    padding: '12px',
                    borderRadius: '12px',
                    background: 'var(--hause-surface)',
                    border: '1px solid var(--hause-border)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                      Nominal Cash (Rp)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={splitCashInput}
                      onChange={(e) => setSplitCashInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="0"
                      className="hause-input"
                      style={{ fontSize: '15px', fontWeight: 800 }}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--hause-ink-muted)' }}>
                      Sisa via QRIS (Otomatis)
                    </label>
                    <div
                      className="hause-num"
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        background: 'var(--hause-surface-soft)',
                        border: '1px solid var(--hause-border)',
                        fontSize: '15px',
                        fontWeight: 800,
                        color: 'var(--hause-price)',
                      }}
                    >
                      Rp {splitQrisAmount.toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>
              )}

              {/* Cash Input & Quick Chips */}
              {method === 'CASH' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--hause-ink-muted)', fontWeight: 600 }}>
                    Uang Tunai Diterima
                  </div>

                  <div style={{ position: 'relative' }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: '14px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--hause-ink-soft)',
                        fontSize: '15px',
                        fontWeight: 600,
                      }}
                    >
                      Rp
                    </span>
                    <input
                      type="text"
                      value={Number(customCashInput).toLocaleString('id-ID')}
                      onChange={(e) => handleCustomCash(e.target.value)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '12px 14px 12px 42px',
                        borderRadius: '10px',
                        background: 'var(--hause-surface)',
                        border: '1px solid var(--hause-border-strong)',
                        color: 'var(--hause-ink)',
                        fontSize: '18px',
                        fontWeight: 700,
                        outline: 'none',
                      }}
                    />
                  </div>

                  {/* Nominal Pecahan Uang (Set Langsung) */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
                    {denominationPresets.map((preset) => {
                      const active = cashTendered === preset.value
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleSelectQuickCash(preset.value)}
                          className="hause-num"
                          style={{
                            padding: '9px 6px',
                            borderRadius: '9px',
                            border: active ? '1.5px solid var(--hause-maroon)' : '1px solid var(--hause-border)',
                            background: active ? 'var(--hause-maroon)' : 'var(--hause-surface)',
                            color: active ? '#fff' : 'var(--hause-ink)',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                  </div>

                  {/* Tambah Pecahan Cepat (+5rb, +10rb, +20rb, +50rb) */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }}>
                    {addDenominationBills.map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => handleSelectQuickCash(cashTendered + b.delta)}
                        className="hause-num"
                        style={{
                          padding: '7px 4px',
                          borderRadius: '8px',
                          border: '1px dashed var(--hause-border-strong)',
                          background: 'var(--hause-surface-soft)',
                          color: 'var(--hause-price)',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>

                  {/* Change Calculation Box */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 14px',
                      background: 'var(--hause-surface)',
                      borderRadius: '10px',
                      border: '1px solid var(--hause-border)',
                      marginTop: '4px',
                    }}
                  >
                    <span style={{ fontSize: '13px', color: 'var(--hause-ink-muted)' }}>Kembalian:</span>
                    <span
                      style={{
                        fontSize: '16px',
                        fontWeight: 700,
                        color: isCashSufficient ? '#4ade80' : '#ef4444',
                      }}
                    >
                      {isCashSufficient ? `Rp ${changeAmount.toLocaleString('id-ID')}` : 'Uang Kurang!'}
                    </span>
                  </div>
                </div>
              )}

              {/* QRIS / Transfer Hint */}
              {method !== 'CASH' && (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'var(--hause-surface)',
                    border: '1px solid var(--hause-border)',
                    textAlign: 'center',
                    fontSize: '12px',
                    color: 'var(--hause-ink-muted)',
                  }}
                >
                  Pastikan pembayaran via {method} telah diterima di rekening / QRIS Méra Hause sebelum menyelesaikan transaksi.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!isFinished && (
          <div
            style={{
              padding: '16px 20px',
              borderTop: '1px solid var(--hause-border)',
              background: 'rgba(255, 255, 255, 0.02)',
              display: 'flex',
              gap: '10px',
            }}
          >
            <button
              onClick={onClose}
              style={{
                flex: 1,
                padding: '12px',
                borderRadius: '10px',
                border: '1px solid var(--hause-border-strong)',
                background: 'transparent',
                color: 'var(--hause-ink-muted)',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Batal
            </button>

            <button
              onClick={handleFinishPayment}
              disabled={!isCashSufficient || isProcessing}
              style={{
                flex: 2,
                padding: '12px',
                borderRadius: '10px',
                border: 'none',
                background: isCashSufficient && !isProcessing ? '#622128' : 'var(--hause-surface-soft)',
                color: isCashSufficient && !isProcessing ? '#fff' : 'var(--hause-ink-soft)',
                fontWeight: 700,
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: isCashSufficient && !isProcessing ? 'pointer' : 'not-allowed',
                boxShadow: isCashSufficient ? '0 4px 16px rgba(98, 33, 40, 0.4)' : 'none',
              }}
            >
              <Printer size={18} />
              <span>{isProcessing ? 'Memproses...' : 'Bayar & Cetak Struk'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
