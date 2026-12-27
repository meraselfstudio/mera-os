import React from 'react'
import type { CafeOrder } from './types'
import { loadReceiptSettings, type HauseReceiptSettings } from './receiptSettings'

interface CafeReceiptProps {
  order: CafeOrder
  settingsOverride?: HauseReceiptSettings
  mode?: 'customer' | 'checker'
}

export const CafeReceipt: React.FC<CafeReceiptProps> = ({
  order,
  settingsOverride,
  mode = 'customer',
}) => {
  const items = order.items ?? []
  const cfg = settingsOverride || loadReceiptSettings()
  const totalQty = items.reduce((s, it) => s + it.quantity, 0)

  const baseFontPx = cfg.fontSize === 'sm' ? 11 : cfg.fontSize === 'lg' ? 13 : 12
  const maxWidthPx = cfg.paperWidth === '80mm' ? 380 : 300
  const receiptFontFamily =
    cfg.fontFamily === 'classic'
      ? "'Courier New', Courier, monospace"
      : cfg.fontFamily === 'editorial'
      ? "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
  const headingFontFamily =
    cfg.fontFamily === 'editorial' ? "Georgia, 'Times New Roman', serif" : receiptFontFamily
  const borderStyle =
    cfg.dividerStyle === 'double'
      ? '3px double #333'
      : cfg.dividerStyle === 'dotted'
      ? '1px dotted #444'
      : '1px dashed #444'

  return (
    <>
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #cafe-thermal-receipt-container,
          #cafe-thermal-receipt-container * {
            visibility: visible;
          }
          #cafe-thermal-receipt-container {
            position: absolute;
            left: 0;
            top: 0;
            width: ${cfg.paperWidth};
            margin: 0;
            padding: 2mm;
            background: #fff !important;
            color: #000 !important;
            box-shadow: none !important;
            border: none !important;
          }
          @page {
            size: ${cfg.paperWidth} auto;
            margin: 0;
          }
        }
      `}</style>

      <div
        id="cafe-thermal-receipt-container"
        style={{
          width: '100%',
          maxWidth: `${maxWidthPx}px`,
          margin: '0 auto',
          background: '#fff',
          color: '#111',
          fontFamily: receiptFontFamily,
          fontVariantNumeric: 'tabular-nums',
          fontSize: `${baseFontPx}px`,
          lineHeight: '1.42',
          padding: '18px 14px',
          borderRadius: '10px',
          border: '1px solid #e5e0d8',
          boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        {mode === 'checker' ? (
          <>
            <div style={{ textAlign: 'center', marginBottom: '10px' }}>
              <div style={{ fontSize: `${baseFontPx + 6}px`, fontWeight: 'bold', letterSpacing: '1.5px' }}>
                *** CHECKER ***
              </div>
              <div style={{ fontSize: `${baseFontPx + 1}px`, fontWeight: 700, marginTop: '2px' }}>
                {order.order_type === 'DINE_IN' ? 'DINE IN' : 'TAKEAWAY'}
                {order.table_number ? ` · MEJA ${order.table_number}` : ''}
              </div>
            </div>

            <div style={{ borderTop: '2px solid #000', margin: '8px 0' }} />

            <div style={{ fontSize: `${baseFontPx}px`, marginBottom: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Order:</span>
                <span>{order.order_number}</span>
              </div>
              {order.customer_name && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                  <span>Nama:</span>
                  <span>{order.customer_name}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Jam:</span>
                <span>
                  {new Date(order.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  {order.cashier_name ? ` (${order.cashier_name})` : ''}
                </span>
              </div>
            </div>

            <div style={{ borderTop: '2px solid #000', margin: '8px 0' }} />

            <div style={{ marginBottom: '10px' }}>
              {items.map((item, idx) => (
                <div key={item.id || idx} style={{ marginBottom: '8px' }}>
                  <div style={{ fontWeight: 800, fontSize: `${baseFontPx + 1}px`, wordBreak: 'break-word' }}>
                    [ ] {item.quantity}x {item.product_name}
                  </div>
                  {item.notes && (
                    <div style={{ paddingLeft: '22px', fontSize: `${baseFontPx - 1}px`, color: '#333', fontStyle: 'italic' }}>
                      * {item.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ borderTop: borderStyle, margin: '8px 0' }} />

            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: `${baseFontPx + 1}px` }}>
              <span>TOTAL ITEM</span>
              <span>{totalQty} pcs</span>
            </div>
            {order.notes && (
              <div style={{ marginTop: '6px', fontSize: `${baseFontPx - 1}px`, color: '#333' }}>
                Catatan: {order.notes}
              </div>
            )}
          </>
        ) : (
        <>
        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
          {cfg.showLogo && (
            <img
              src="/mera%20hause%20logo.png"
              alt={cfg.outletName}
              style={{
                height: cfg.paperWidth === '80mm' ? '56px' : '46px',
                maxWidth: '88%',
                width: 'auto',
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto 8px',
                filter: 'grayscale(1) contrast(1.5)',
              }}
            />
          )}
          {!cfg.showLogo && (
            <div style={{ fontSize: `${baseFontPx + 6}px`, fontWeight: 'bold', letterSpacing: '1px', fontFamily: headingFontFamily }}>
              {cfg.outletName}
            </div>
          )}
          {cfg.tagline && (
            <div style={{ fontSize: `${baseFontPx - 1}px`, color: '#333', fontWeight: 600, fontFamily: headingFontFamily }}>
              {cfg.tagline}
            </div>
          )}
          {cfg.address && (
            <div style={{ fontSize: `${baseFontPx - 2}px`, color: '#555', marginTop: '2px' }}>
              {cfg.address}
            </div>
          )}
          {cfg.addressLine2 && (
            <div style={{ fontSize: `${baseFontPx - 2}px`, color: '#555' }}>
              {cfg.addressLine2}
            </div>
          )}
          {cfg.instagram && (
            <div style={{ fontSize: `${baseFontPx - 2}px`, color: '#444', marginTop: '1px' }}>
              IG: {cfg.instagram}
            </div>
          )}
        </div>

        <div style={{ borderTop: borderStyle, margin: '8px 0' }} />

        {/* Order Details */}
        <div style={{ fontSize: `${baseFontPx - 1}px`, marginBottom: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>No Order:</span>
            <span style={{ fontWeight: 'bold' }}>{order.order_number}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Waktu:</span>
            <span>{new Date(order.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Tipe:</span>
            <span>
              {order.order_type === 'DINE_IN' ? 'Dine In' : 'Takeaway'}
              {cfg.showCustomer && order.table_number ? ` (Meja ${order.table_number})` : ''}
            </span>
          </div>
          {cfg.showCustomer && order.customer_name && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Pelanggan:</span>
              <span>{order.customer_name}</span>
            </div>
          )}
          {cfg.showCashier && order.cashier_name && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Kasir:</span>
              <span>{order.cashier_name}</span>
            </div>
          )}
        </div>

        <div style={{ borderTop: '1px solid #000', margin: '8px 0' }} />

        {/* Item List */}
        <div style={{ marginBottom: '8px' }}>
          {items.map((item, idx) => (
            <div key={item.id || idx} style={{ marginBottom: '6px' }}>
              <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{item.product_name}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingLeft: '8px', color: '#222' }}>
                <span>
                  {item.quantity} x @{item.price.toLocaleString('id-ID')}
                </span>
                <span>Rp {item.subtotal.toLocaleString('id-ID')}</span>
              </div>
              {cfg.showItemNotes && item.notes && (
                <div style={{ paddingLeft: '8px', fontSize: `${baseFontPx - 2}px`, color: '#555', fontStyle: 'italic' }}>
                  * {item.notes}
                </div>
              )}
            </div>
          ))}
        </div>

        <div style={{ borderTop: borderStyle, margin: '8px 0' }} />

        {/* Financial Summary */}
        <div style={{ fontSize: `${baseFontPx - 1}px`, marginBottom: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
            <span>Subtotal:</span>
            <span>Rp {order.subtotal.toLocaleString('id-ID')}</span>
          </div>
          {order.discount_amount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', color: '#111' }}>
              <span>Diskon:</span>
              <span>-Rp {order.discount_amount.toLocaleString('id-ID')}</span>
            </div>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontWeight: 'bold',
              fontSize: `${baseFontPx + 2}px`,
              borderTop: '1px solid #000',
              paddingTop: '4px',
              marginTop: '4px',
            }}
          >
            <span>TOTAL:</span>
            <span>Rp {order.total_amount.toLocaleString('id-ID')}</span>
          </div>
        </div>

        <div style={{ borderTop: borderStyle, margin: '8px 0' }} />

        {/* Payment Summary */}
        <div style={{ fontSize: `${baseFontPx - 1}px`, marginBottom: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Metode Bayar:</span>
            <span style={{ fontWeight: 'bold' }}>{order.payment_method || 'CASH'}</span>
          </div>
          {order.payment_method === 'CASH' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Uang Diterima:</span>
                <span>Rp {order.cash_tendered.toLocaleString('id-ID')}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Kembalian:</span>
                <span>Rp {order.change_amount.toLocaleString('id-ID')}</span>
              </div>
            </>
          )}
        </div>

        {/* Optional Member Stamp Progress */}
        {order.member_name && (
          <div
            style={{
              border: '1px solid #222',
              borderRadius: '4px',
              padding: '6px 8px',
              textAlign: 'center',
              fontSize: `${baseFontPx - 2}px`,
              marginBottom: '10px',
            }}
          >
            <div style={{ fontWeight: 700 }}>
              MEMBER: {order.member_name} {order.member_code ? `(${order.member_code})` : ''}
            </div>
            {typeof order.member_stamps_after === 'number' && (
              <div style={{ marginTop: '2px', fontWeight: 700 }}>
                Stamp Méra Hause: {order.member_stamps_after}/10
                {order.member_stamps_after >= 10 ? ' (REWARD SIAP KLAIM!)' : ''}
              </div>
            )}
          </div>
        )}

        {/* Optional Wi-Fi Box */}
        {cfg.showWifi && cfg.wifiName && (
          <div
            style={{
              border: '1px dashed #333',
              borderRadius: '4px',
              padding: '6px 8px',
              textAlign: 'center',
              fontSize: `${baseFontPx - 2}px`,
              marginBottom: '10px',
            }}
          >
            <div style={{ fontWeight: 700 }}>FREE WI-FI</div>
            <div>SSID: {cfg.wifiName}</div>
            {cfg.wifiPassword && <div>Pass: {cfg.wifiPassword}</div>}
          </div>
        )}

        <div style={{ borderTop: borderStyle, margin: '8px 0' }} />

        {/* Footer */}
        <div style={{ textAlign: 'center', fontSize: `${baseFontPx - 2}px`, color: '#444', marginTop: '8px' }}>
          {cfg.footer && <div>{cfg.footer}</div>}
          {cfg.footerLine2 && <div style={{ marginTop: '2px' }}>{cfg.footerLine2}</div>}
        </div>
        </>
        )}
      </div>
    </>
  )
}
