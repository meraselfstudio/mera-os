// =============================================================
// Méra Hause — ESC/POS Raster Bitmap Receipt Renderer
// Prints real PNG logo + Modern/Editorial fonts on 58mm (384px)
// & 80mm (576px) thermal printers like Iware MP-58SB via GS v 0
// =============================================================

import type { CafeOrder } from './types'
import type { HauseReceiptSettings, ReceiptFontFamily } from './receiptSettings'

function getCanvasFontFamily(family: ReceiptFontFamily): { body: string; heading: string } {
  if (family === 'editorial') {
    return {
      heading: "Georgia, 'Times New Roman', serif",
      body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    }
  }
  if (family === 'classic') {
    return {
      heading: "'Courier New', Courier, monospace",
      body: "'Courier New', Courier, monospace",
    }
  }
  return {
    heading: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      lines.push(current)
      current = words[i]
    }
  }
  lines.push(current)
  return lines
}

/**
 * Convert HTML5 Canvas (width must be multiple of 8) into ESC/POS GS v 0 raster bytes
 * Split into 128px-tall horizontal bands so 58mm printers like Iware MP-58SB never overflow buffer.
 */
function canvasToEscPosRaster(canvas: HTMLCanvasElement): Uint8Array {
  const width = canvas.width
  const height = canvas.height
  const bytesPerRow = Math.ceil(width / 8)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')

  const imgData = ctx.getImageData(0, 0, width, height).data
  const chunks: Uint8Array[] = []

  // ESC @ (Reset) + Align Center
  chunks.push(new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01]))

  const bandHeight = 128
  for (let yStart = 0; yStart < height; yStart += bandHeight) {
    const h = Math.min(bandHeight, height - yStart)
    const header = new Uint8Array([
      0x1d,
      0x76,
      0x30,
      0x00, // m = 0 (normal 1x1)
      bytesPerRow & 0xff,
      (bytesPerRow >> 8) & 0xff,
      h & 0xff,
      (h >> 8) & 0xff,
    ])
    const band = new Uint8Array(bytesPerRow * h)

    for (let row = 0; row < h; row++) {
      const y = yStart + row
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4
        const a = imgData[idx + 3]
        if (a < 64) continue
        // Perceived luminance
        const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2]
        if (lum < 165) {
          band[row * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7)
        }
      }
    }

    chunks.push(header, band)
  }

  // Feed 4 lines + Cut paper
  chunks.push(new Uint8Array([0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x41, 0x00]))

  const totalLen = chunks.reduce((s, c) => s + c.length, 0)
  const out = new Uint8Array(totalLen)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

export async function renderReceiptToEscPosRaster(
  order: CafeOrder,
  cfg: HauseReceiptSettings
): Promise<Uint8Array> {
  const width = cfg.paperWidth === '80mm' ? 576 : 384
  const padX = cfg.paperWidth === '80mm' ? 16 : 10
  const contentW = width - padX * 2
  const fonts = getCanvasFontFamily(cfg.fontFamily || 'modern')

  const baseSize = cfg.fontSize === 'sm' ? 18 : cfg.fontSize === 'lg' ? 23 : 20
  const smallSize = baseSize - 2
  const lineH = Math.round(baseSize * 1.42)

  const logoImg = cfg.showLogo ? await loadImage('/mera%20hause%20logo.png') : null

  // Two-pass layout: pass 1 measures height on a scratch canvas, pass 2 draws on exact-height canvas
  const draw = (canvas: HTMLCanvasElement, measureOnly: boolean): number => {
    const ctx = canvas.getContext('2d')!
    if (!measureOnly) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#000000'
      ctx.strokeStyle = '#000000'
    }
    ctx.textBaseline = 'top'

    let y = 14

    const drawCenterText = (text: string, size: number, bold = false, family = fonts.body) => {
      ctx.font = `${bold ? '700' : '500'} ${size}px ${family}`
      const lines = wrapText(ctx, text, contentW)
      for (const line of lines) {
        if (!measureOnly) {
          ctx.textAlign = 'center'
          ctx.fillText(line, width / 2, y)
        }
        y += Math.round(size * 1.38)
      }
    }

    const drawRow = (left: string, right: string, size = baseSize, bold = false) => {
      ctx.font = `${bold ? '700' : '500'} ${size}px ${fonts.body}`
      if (!measureOnly) {
        ctx.textAlign = 'left'
        ctx.fillText(left, padX, y)
        ctx.textAlign = 'right'
        ctx.fillText(right, width - padX, y)
      }
      y += Math.round(size * 1.4)
    }

    const drawDivider = (style: 'dashed' | 'double' | 'dotted' | 'solid' = cfg.dividerStyle) => {
      y += 6
      if (!measureOnly) {
        ctx.save()
        ctx.lineWidth = style === 'solid' ? 2 : 1.5
        if (style === 'dashed') ctx.setLineDash([7, 5])
        else if (style === 'dotted') ctx.setLineDash([2, 4])
        ctx.beginPath()
        ctx.moveTo(padX, y)
        ctx.lineTo(width - padX, y)
        ctx.stroke()
        if (style === 'double') {
          ctx.beginPath()
          ctx.moveTo(padX, y + 4)
          ctx.lineTo(width - padX, y + 4)
          ctx.stroke()
        }
        ctx.restore()
      }
      y += style === 'double' ? 14 : 10
    }

    // 1. Header Logo or Outlet Name
    if (cfg.showLogo && logoImg && logoImg.naturalWidth > 0) {
      const targetH = cfg.paperWidth === '80mm' ? 96 : 78
      const ratio = logoImg.naturalWidth / logoImg.naturalHeight
      const maxW = contentW * 0.9
      let drawW = targetH * ratio
      let drawH = targetH
      if (drawW > maxW) {
        drawW = maxW
        drawH = drawW / ratio
      }
      if (!measureOnly) {
        ctx.drawImage(logoImg, (width - drawW) / 2, y, drawW, drawH)
      }
      y += Math.round(drawH) + 8
    } else {
      drawCenterText(cfg.outletName || 'MÉRA HAUSE', baseSize + 10, true, fonts.heading)
    }

    if (cfg.tagline) drawCenterText(cfg.tagline, smallSize, true, fonts.heading)
    if (cfg.address) drawCenterText(cfg.address, smallSize - 1, false)
    if (cfg.addressLine2) drawCenterText(cfg.addressLine2, smallSize - 1, false)
    if (cfg.instagram) drawCenterText(`IG: ${cfg.instagram}`, smallSize - 1, false)

    drawDivider(cfg.dividerStyle)

    // 2. Order Info
    const timeStr = new Date(order.created_at).toLocaleString('id-ID', {
      dateStyle: 'short',
      timeStyle: 'short',
    })
    drawRow('No Order', order.order_number, smallSize, true)
    drawRow('Waktu', timeStr, smallSize)
    const tipeLabel =
      (order.order_type === 'DINE_IN' ? 'Dine In' : 'Takeaway') +
      (cfg.showCustomer && order.table_number ? ` (Meja ${order.table_number})` : '')
    drawRow('Tipe', tipeLabel, smallSize)
    if (cfg.showCustomer && order.customer_name) {
      drawRow('Pelanggan', order.customer_name, smallSize)
    }
    if (cfg.showCashier && order.cashier_name) {
      drawRow('Kasir', order.cashier_name, smallSize)
    }

    drawDivider('solid')

    // 3. Items
    const items = order.items ?? []
    for (const item of items) {
      ctx.font = `700 ${baseSize}px ${fonts.body}`
      const nameLines = wrapText(ctx, item.product_name, contentW)
      for (const ln of nameLines) {
        if (!measureOnly) {
          ctx.textAlign = 'left'
          ctx.fillText(ln, padX, y)
        }
        y += lineH
      }
      drawRow(
        `  ${item.quantity} x @${item.price.toLocaleString('id-ID')}`,
        `Rp ${item.subtotal.toLocaleString('id-ID')}`,
        smallSize
      )
      if (cfg.showItemNotes && item.notes) {
        ctx.font = `italic 500 ${smallSize - 1}px ${fonts.body}`
        const noteLines = wrapText(ctx, `* ${item.notes}`, contentW - 14)
        for (const nl of noteLines) {
          if (!measureOnly) {
            ctx.textAlign = 'left'
            ctx.fillText(nl, padX + 12, y)
          }
          y += Math.round((smallSize - 1) * 1.35)
        }
      }
      y += 4
    }

    drawDivider(cfg.dividerStyle)

    // 4. Totals
    drawRow('Subtotal', `Rp ${order.subtotal.toLocaleString('id-ID')}`, smallSize)
    if (order.discount_amount > 0) {
      drawRow('Diskon', `-Rp ${order.discount_amount.toLocaleString('id-ID')}`, smallSize, true)
    }
    drawDivider('solid')
    drawRow('TOTAL', `Rp ${order.total_amount.toLocaleString('id-ID')}`, baseSize + 4, true)
    drawDivider(cfg.dividerStyle)

    // 5. Payment
    drawRow('Metode Bayar', order.payment_method || 'CASH', smallSize, true)
    if (order.payment_method === 'CASH') {
      drawRow('Uang Diterima', `Rp ${order.cash_tendered.toLocaleString('id-ID')}`, smallSize)
      drawRow('Kembalian', `Rp ${order.change_amount.toLocaleString('id-ID')}`, smallSize, true)
    }

    // 6. Member Stamp Box
    if (order.member_name) {
      y += 6
      const boxTop = y
      y += 8
      drawCenterText(
        `MEMBER: ${order.member_name}${order.member_code ? ` (${order.member_code})` : ''}`,
        smallSize - 1,
        true
      )
      if (typeof order.member_stamps_after === 'number') {
        drawCenterText(
          `Stamp Méra Hause: ${order.member_stamps_after}/10${order.member_stamps_after >= 10 ? ' (REWARD!)' : ''}`,
          smallSize - 1,
          true
        )
      }
      y += 6
      if (!measureOnly) {
        ctx.lineWidth = 1.5
        ctx.strokeRect(padX, boxTop, contentW, y - boxTop)
      }
      y += 8
    }

    // 7. Wi-Fi Box
    if (cfg.showWifi && cfg.wifiName) {
      y += 4
      const boxTop = y
      y += 8
      drawCenterText('FREE WI-FI', smallSize - 1, true)
      drawCenterText(`SSID: ${cfg.wifiName}`, smallSize - 1, false)
      if (cfg.wifiPassword) drawCenterText(`Pass: ${cfg.wifiPassword}`, smallSize - 1, false)
      y += 6
      if (!measureOnly) {
        ctx.save()
        ctx.setLineDash([5, 4])
        ctx.lineWidth = 1.5
        ctx.strokeRect(padX, boxTop, contentW, y - boxTop)
        ctx.restore()
      }
      y += 8
    }

    drawDivider(cfg.dividerStyle)

    // 8. Footer
    if (cfg.footer) drawCenterText(cfg.footer, smallSize - 1, false)
    if (cfg.footerLine2) drawCenterText(cfg.footerLine2, smallSize - 1, false)

    y += 18
    return y
  }

  const scratch = document.createElement('canvas')
  scratch.width = width
  scratch.height = 100
  const totalHeight = draw(scratch, true)

  const finalCanvas = document.createElement('canvas')
  finalCanvas.width = width
  finalCanvas.height = Math.max(100, totalHeight)
  draw(finalCanvas, false)

  return canvasToEscPosRaster(finalCanvas)
}
