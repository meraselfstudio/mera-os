// =============================================================
// Méra Hause — ESC/POS Thermal Printer Driver
// 1) Native Android APK (Capacitor ThermalPrinter SPP plugin)
//    -> Direct Bluetooth Classic RFCOMM for Iware MP-58SB (58mm)
// 2) Web Browser fallback -> Web Bluetooth (BLE) / window.print()
// =============================================================

import { Capacitor, registerPlugin } from '@capacitor/core'
import type { CafeOrder } from './types'
import { loadReceiptSettings } from './receiptSettings'
import { renderReceiptToEscPosRaster } from './receiptRaster'

export interface PairedBluetoothDevice {
  name: string
  address: string
  isLikelyPrinter?: boolean
}

interface ThermalPrinterPluginInterface {
  listPairedDevices(): Promise<{ devices: PairedBluetoothDevice[] }>
  connect(options: { address: string }): Promise<{
    isConnected: boolean
    deviceName: string | null
    deviceAddress: string | null
  }>
  disconnect(): Promise<{ isConnected: boolean }>
  getStatus(): Promise<{
    isConnected: boolean
    deviceName: string | null
    deviceAddress: string | null
  }>
  writeBase64(options: { data: string; address?: string }): Promise<{
    success: boolean
    deviceName: string | null
    deviceAddress: string | null
  }>
}

const NativeThermalPrinter = registerPlugin<ThermalPrinterPluginInterface>('ThermalPrinter')

const STORAGE_NAME_KEY = 'mera_bt_printer_name'
const STORAGE_ADDR_KEY = 'mera_bt_printer_address'

// Known thermal printer BLE service UUIDs (browser Web Bluetooth fallback)
const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard 18F0
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Standard FFE0 (HC-05/06 / GOOJPRT / Panda)
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent UART
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Posiflex / Zijiang
]

// ESC/POS Command Constants
const ESC = '\x1B'
const GS = '\x1D'

const CMD = {
  RESET: `${ESC}@`,
  ALIGN_LEFT: `${ESC}a\x00`,
  ALIGN_CENTER: `${ESC}a\x01`,
  ALIGN_RIGHT: `${ESC}a\x02`,
  BOLD_ON: `${ESC}E\x01`,
  BOLD_OFF: `${ESC}E\x00`,
  TEXT_NORMAL: `${GS}!\x00`,
  TEXT_DOUBLE_HEIGHT: `${GS}!\x01`,
  TEXT_DOUBLE_WIDTH: `${GS}!\x10`,
  TEXT_LARGE: `${GS}!\x11`,
  FEED_3: '\n\n\n',
  FEED_4: '\n\n\n\n',
  CUT_PAPER: `${GS}V\x41\x00`,
}

export interface BluetoothPrinterState {
  isSupported: boolean
  isNativeSpp: boolean
  isConnected: boolean
  isConnecting: boolean
  deviceName: string | null
  deviceAddress: string | null
  error: string | null
  showPicker: boolean
  pairedDevices: PairedBluetoothDevice[]
}

export interface CafeRecapPrintData {
  dateStr: string
  printedAt: string
  cashierName: string
  orderCount: number
  totalCups: number
  omset: number
  cashTotal: number
  qrisTotal: number
  transferTotal: number
  expenseTotal: number
  cashExpenses: number
  drawerFloat?: number
  netCashInDrawer: number
  topItems?: Array<{ name: string; qty: number; revenue: number }>
  expenses?: Array<{ keterangan: string; jumlah: number; metode_bayar: string }>
}

function isAndroidNativeSpp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

/**
 * Strip diacritics (e.g. "Méra" -> "Mera") so 58mm ASCII/CP437 thermal printers
 * like Iware MP-58SB never print garbled UTF-8 multi-byte symbols.
 */
function sanitizeEscPosText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

class BluetoothPrinterManager {
  private device: any = null
  private characteristic: any = null
  private listeners: Array<(state: BluetoothPrinterState) => void> = []

  public state: BluetoothPrinterState = {
    isSupported: isAndroidNativeSpp() || (typeof navigator !== 'undefined' && 'bluetooth' in navigator),
    isNativeSpp: isAndroidNativeSpp(),
    isConnected: false,
    isConnecting: false,
    deviceName: null,
    deviceAddress: null,
    error: null,
    showPicker: false,
    pairedDevices: [],
  }

  constructor() {
    if (typeof window !== 'undefined') {
      const savedName = localStorage.getItem(STORAGE_NAME_KEY)
      const savedAddr = localStorage.getItem(STORAGE_ADDR_KEY)
      if (savedName) this.state.deviceName = savedName
      if (savedAddr) this.state.deviceAddress = savedAddr

      if (this.state.isNativeSpp) {
        void this.syncNativeStatus(savedAddr)
      }
    }
  }

  private async syncNativeStatus(savedAddr: string | null) {
    try {
      const status = await NativeThermalPrinter.getStatus()
      if (status.isConnected) {
        this.state.isConnected = true
        if (status.deviceName) this.state.deviceName = status.deviceName
        if (status.deviceAddress) this.state.deviceAddress = status.deviceAddress
        this.notify()
        return
      }
      // Silent auto-reconnect to last saved printer (e.g. Iware MP-58SB) on app open
      if (savedAddr) {
        const res = await NativeThermalPrinter.connect({ address: savedAddr })
        if (res.isConnected) {
          this.state.isConnected = true
          if (res.deviceName) {
            this.state.deviceName = res.deviceName
            localStorage.setItem(STORAGE_NAME_KEY, res.deviceName)
          }
          if (res.deviceAddress) {
            this.state.deviceAddress = res.deviceAddress
            localStorage.setItem(STORAGE_ADDR_KEY, res.deviceAddress)
          }
          this.state.error = null
          this.notify()
        }
      }
    } catch {
      // Printer might be turned off at app start; will auto-reconnect on print or manual connect
    }
  }

  public subscribe(listener: (state: BluetoothPrinterState) => void) {
    this.listeners.push(listener)
    listener({ ...this.state })
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener)
    }
  }

  private notify() {
    const snapshot = { ...this.state }
    this.listeners.forEach((l) => l(snapshot))
  }

  public closePicker() {
    this.state.showPicker = false
    this.notify()
  }

  public async refreshPairedDevices(): Promise<PairedBluetoothDevice[]> {
    if (!this.state.isNativeSpp) return []
    try {
      this.state.error = null
      const res = await NativeThermalPrinter.listPairedDevices()
      this.state.pairedDevices = res.devices || []
      this.notify()
      return this.state.pairedDevices
    } catch (err: any) {
      this.state.error = err?.message || 'Gagal membaca daftar Bluetooth Android.'
      this.notify()
      return []
    }
  }

  public async connectByAddress(address: string, name?: string): Promise<boolean> {
    if (!this.state.isNativeSpp) return false
    try {
      this.state.isConnecting = true
      this.state.error = null
      this.notify()

      const res = await NativeThermalPrinter.connect({ address })
      this.state.isConnecting = false
      this.state.isConnected = Boolean(res.isConnected)
      this.state.deviceAddress = res.deviceAddress || address
      this.state.deviceName = res.deviceName || name || 'Iware MP-58SB'
      this.state.showPicker = false

      if (this.state.deviceName) localStorage.setItem(STORAGE_NAME_KEY, this.state.deviceName)
      if (this.state.deviceAddress) localStorage.setItem(STORAGE_ADDR_KEY, this.state.deviceAddress)

      this.notify()
      return this.state.isConnected
    } catch (err: any) {
      this.state.isConnecting = false
      this.state.isConnected = false
      this.state.error = err?.message || 'Gagal menyambung ke printer Bluetooth.'
      this.notify()
      return false
    }
  }

  public async connect(): Promise<boolean> {
    // ── Path 1: Native Android APK (Bluetooth Classic SPP) ──
    if (this.state.isNativeSpp) {
      const devices = await this.refreshPairedDevices()
      this.state.showPicker = true
      this.notify()
      return devices.length > 0
    }

    // ── Path 2: Web Browser Fallback (Web Bluetooth BLE) ──
    if (!this.state.isSupported) {
      this.state.error = 'Browser ini belum mendukung Web Bluetooth. Gunakan APK Méra POS di Android atau Chrome.'
      this.notify()
      return false
    }

    try {
      this.state.error = null
      this.state.isConnecting = true
      this.notify()

      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: PRINTER_SERVICES,
      })

      if (!device) {
        this.state.isConnecting = false
        this.notify()
        return false
      }

      this.device = device
      this.state.deviceName = device.name || 'Thermal Printer'
      if (this.state.deviceName) {
        localStorage.setItem(STORAGE_NAME_KEY, this.state.deviceName)
      }

      device.addEventListener('gattserverdisconnected', () => {
        this.state.isConnected = false
        this.characteristic = null
        this.notify()
      })

      const server = await device.gatt.connect()

      let writableChar: any = null

      for (const serviceUuid of PRINTER_SERVICES) {
        try {
          const service = await server.getPrimaryService(serviceUuid)
          const characteristics = await service.getCharacteristics()
          for (const char of characteristics) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
              writableChar = char
              break
            }
          }
          if (writableChar) break
        } catch {
          // Continue searching other services
        }
      }

      if (!writableChar) {
        try {
          const services = await server.getPrimaryServices()
          for (const service of services) {
            try {
              const characteristics = await service.getCharacteristics()
              for (const char of characteristics) {
                if (char.properties.write || char.properties.writeWithoutResponse) {
                  writableChar = char
                  break
                }
              }
              if (writableChar) break
            } catch {
              // skip
            }
          }
        } catch {
          // ignore
        }
      }

      if (!writableChar) {
        throw new Error('Tidak menemukan port tulis (characteristic) pada printer ini.')
      }

      this.characteristic = writableChar
      this.state.isConnecting = false
      this.state.isConnected = true
      this.state.error = null
      this.notify()
      return true
    } catch (err: any) {
      this.state.isConnecting = false
      if (err.name === 'NotFoundError') {
        this.notify()
        return false
      }
      this.state.error = err.message || 'Gagal menyambungkan printer Bluetooth'
      this.state.isConnected = false
      this.notify()
      return false
    }
  }

  public async disconnect() {
    if (this.state.isNativeSpp) {
      try {
        await NativeThermalPrinter.disconnect()
      } catch {
        // ignore
      }
      this.state.isConnected = false
      this.notify()
      return
    }

    if (this.device && this.device.gatt?.connected) {
      this.device.gatt.disconnect()
    }
    this.device = null
    this.characteristic = null
    this.state.isConnected = false
    this.notify()
  }

  /**
   * Send raw ESC/POS bytes via Native Android SPP or Web Bluetooth BLE
   */
  public async writeRawBytes(bytes: Uint8Array): Promise<boolean> {
    if (this.state.isNativeSpp) {
      const targetAddress = this.state.deviceAddress || localStorage.getItem(STORAGE_ADDR_KEY) || undefined
      const base64 = bytesToBase64(bytes)
      const res = await NativeThermalPrinter.writeBase64({
        data: base64,
        address: targetAddress,
      })
      this.state.isConnected = true
      if (res.deviceName) this.state.deviceName = res.deviceName
      if (res.deviceAddress) this.state.deviceAddress = res.deviceAddress
      this.state.error = null
      this.notify()
      return true
    }

    if (!this.characteristic) {
      throw new Error('Printer Bluetooth belum terhubung.')
    }

    const chunkSize = 80 // Safe BLE MTU chunk
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize)
      if (this.characteristic.writeValueWithoutResponse) {
        await this.characteristic.writeValueWithoutResponse(chunk)
      } else {
        await this.characteristic.writeValue(chunk)
      }
      await new Promise((r) => setTimeout(r, 20))
    }
    return true
  }

  /**
   * Print a quick 58mm test slip to verify Iware MP-58SB connection
   */
  public async printTest(): Promise<{ success: boolean; message: string }> {
    const out =
      CMD.RESET +
      CMD.ALIGN_CENTER +
      CMD.BOLD_ON +
      CMD.TEXT_DOUBLE_HEIGHT +
      'MERA HAUSE\n' +
      CMD.TEXT_NORMAL +
      CMD.BOLD_OFF +
      '================================\n' +
      'TEST PRINT BERHASIL!\n' +
      `Printer: ${this.state.deviceName || 'Iware MP-58SB'}\n` +
      `Waktu  : ${new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}\n` +
      '================================\n' +
      CMD.FEED_3 +
      CMD.CUT_PAPER

    try {
      const encoder = new TextEncoder()
      const bytes = encoder.encode(sanitizeEscPosText(out))
      await this.writeRawBytes(bytes)
      return { success: true, message: `Test print berhasil dikirim ke ${this.state.deviceName || 'printer'}!` }
    } catch (err: any) {
      this.state.error = err?.message || 'Test print gagal.'
      this.notify()
      return { success: false, message: this.state.error || 'Test print gagal.' }
    }
  }

  /**
   * Format receipt text to 58mm (32 chars per line)
   */
  public formatReceiptText(order: CafeOrder, lineWidthOverride?: number): string {
    const cfg = loadReceiptSettings()
    const lineWidth = lineWidthOverride ?? (cfg.paperWidth === '80mm' ? 48 : 32)
    const pad = (left: string, right: string, width = lineWidth) => {
      const spaces = Math.max(1, width - left.length - right.length)
      return left + ' '.repeat(spaces) + right
    }

    const divChar = cfg.dividerStyle === 'double' ? '=' : cfg.dividerStyle === 'dotted' ? '.' : '-'
    const divider = divChar.repeat(lineWidth)
    const doubleDivider = '='.repeat(lineWidth)

    let out = ''
    out += CMD.RESET
    out += CMD.ALIGN_CENTER
    out += CMD.BOLD_ON
    out += CMD.TEXT_LARGE
    out += `${cfg.outletName || 'MERA HAUSE'}\n`
    out += CMD.TEXT_NORMAL
    out += CMD.BOLD_OFF
    if (cfg.tagline) out += `${cfg.tagline}\n`
    if (cfg.address) out += `${cfg.address}\n`
    if (cfg.addressLine2) out += `${cfg.addressLine2}\n`
    if (cfg.instagram) out += `IG: ${cfg.instagram}\n`
    out += divider + '\n'

    // Order Info
    out += CMD.ALIGN_LEFT
    out += `No Order : ${order.order_number}\n`
    out += `Waktu    : ${new Date(order.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}\n`
    out += `Tipe     : ${order.order_type === 'DINE_IN' ? 'Dine In' : 'Takeaway'}`
    if (cfg.showCustomer && order.table_number) out += ` (Meja ${order.table_number})`
    out += '\n'
    if (cfg.showCustomer && order.customer_name) {
      out += `Customer : ${order.customer_name}\n`
    }
    if (cfg.showCashier && order.cashier_name) {
      out += `Kasir    : ${order.cashier_name}\n`
    }
    out += doubleDivider + '\n'

    // Items
    const items = order.items ?? []
    for (const item of items) {
      const nameLine = `${item.product_name}`
      const qtyPrice = `${item.quantity}x @${item.price.toLocaleString('id-ID')}`
      const sub = `Rp ${item.subtotal.toLocaleString('id-ID')}`
      out += `${nameLine}\n`
      out += pad(`  ${qtyPrice}`, sub) + '\n'
      if (cfg.showItemNotes && item.notes) {
        out += `  * ${item.notes}\n`
      }
    }

    out += divider + '\n'

    // Totals
    out += pad('Subtotal:', `Rp ${order.subtotal.toLocaleString('id-ID')}`) + '\n'
    if (order.discount_amount > 0) {
      out += pad('Diskon:', `-Rp ${order.discount_amount.toLocaleString('id-ID')}`) + '\n'
    }

    out += CMD.BOLD_ON
    out += pad('TOTAL:', `Rp ${order.total_amount.toLocaleString('id-ID')}`) + '\n'
    out += CMD.BOLD_OFF

    out += divider + '\n'

    // Payment Info
    out += pad('Metode:', order.payment_method || 'CASH') + '\n'
    if (order.payment_method === 'CASH') {
      out += pad('Tunai:', `Rp ${order.cash_tendered.toLocaleString('id-ID')}`) + '\n'
      out += pad('Kembalian:', `Rp ${order.change_amount.toLocaleString('id-ID')}`) + '\n'
    }

    if (order.member_name) {
      out += divider + '\n'
      out += CMD.ALIGN_CENTER
      out += CMD.BOLD_ON
      out += `MEMBER: ${order.member_name}\n`
      out += CMD.BOLD_OFF
      if (typeof order.member_stamps_after === 'number') {
        out += `Stamp Hause: ${order.member_stamps_after}/10\n`
      }
    }

    if (cfg.showWifi && cfg.wifiName) {
      out += divider + '\n'
      out += CMD.ALIGN_CENTER
      out += `WI-FI: ${cfg.wifiName}\n`
      if (cfg.wifiPassword) out += `PASS : ${cfg.wifiPassword}\n`
    }

    out += divider + '\n'
    out += CMD.ALIGN_CENTER
    if (cfg.footer) out += `${cfg.footer}\n`
    if (cfg.footerLine2) out += `${cfg.footerLine2}\n`
    out += CMD.FEED_4
    out += CMD.CUT_PAPER

    return out
  }

  /**
   * Format Bar/Kitchen Checker ticket (no prices, large qty + checkbox + notes)
   */
  public formatCheckerText(order: CafeOrder): string {
    const cfg = loadReceiptSettings()
    const lineWidth = cfg.paperWidth === '80mm' ? 42 : 32
    const divider = '-'.repeat(lineWidth)
    const doubleDivider = '='.repeat(lineWidth)

    const items = order.items ?? []
    const totalQty = items.reduce((s, it) => s + it.quantity, 0)
    const timeStr = new Date(order.created_at).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })

    let out = ''
    out += CMD.RESET
    out += CMD.ALIGN_CENTER
    out += CMD.BOLD_ON
    out += CMD.TEXT_DOUBLE_HEIGHT
    out += '*** CHECKER ***\n'
    out += CMD.TEXT_NORMAL
    out += `${order.order_type === 'DINE_IN' ? 'DINE IN' : 'TAKEAWAY'}${order.table_number ? ` · MEJA ${order.table_number}` : ''}\n`
    out += CMD.BOLD_OFF
    out += doubleDivider + '\n'

    out += CMD.ALIGN_LEFT
    out += CMD.BOLD_ON
    out += `Order : ${order.order_number}\n`
    if (order.customer_name) {
      out += `Nama  : ${order.customer_name}\n`
    }
    out += CMD.BOLD_OFF
    out += `Jam   : ${timeStr}`
    if (order.cashier_name) out += `  (${order.cashier_name})`
    out += '\n'
    out += doubleDivider + '\n'

    for (const item of items) {
      out += CMD.BOLD_ON
      out += `[ ] ${item.quantity}x ${item.product_name}\n`
      out += CMD.BOLD_OFF
      if (item.notes) {
        out += `    * ${item.notes}\n`
      }
    }

    out += divider + '\n'
    out += CMD.BOLD_ON
    out += `TOTAL ITEM : ${totalQty} pcs\n`
    out += CMD.BOLD_OFF
    if (order.notes) {
      out += `Catatan: ${order.notes}\n`
    }
    out += CMD.FEED_4
    out += CMD.CUT_PAPER

    return out
  }

  /**
   * Print Bar/Kitchen Checker ticket
   */
  public async printChecker(order: CafeOrder): Promise<{ success: boolean; method: 'bluetooth' | 'browser' | 'none'; message: string }> {
    const canUseNative = this.state.isNativeSpp && Boolean(this.state.isConnected || this.state.deviceAddress)
    const canUseBle = !this.state.isNativeSpp && this.state.isConnected && Boolean(this.characteristic)

    if (canUseNative || canUseBle) {
      try {
        const text = sanitizeEscPosText(this.formatCheckerText(order))
        const encoder = new TextEncoder()
        const bytes = encoder.encode(text)
        await this.writeRawBytes(bytes)
        return {
          success: true,
          method: 'bluetooth',
          message: `Struk Checker berhasil dicetak ke Bluetooth (${this.state.deviceName || 'Iware MP-58SB'})!`,
        }
      } catch (err: any) {
        console.error('Bluetooth checker print failed:', err)
        this.state.error = err?.message || 'Gagal cetak checker ke printer Bluetooth.'
        this.notify()
        if (this.state.isNativeSpp) {
          return {
            success: false,
            method: 'bluetooth',
            message: this.state.error || 'Gagal mencetak checker ke printer Bluetooth. Pastikan printer menyala.',
          }
        }
      }
    }

    if (this.state.isNativeSpp) {
      await this.connect()
      return {
        success: false,
        method: 'none',
        message: 'Pilih printer Bluetooth (Iware MP-58SB) terlebih dahulu.',
      }
    }

    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.print()
      }, 220)
      return {
        success: true,
        method: 'browser',
        message: 'Printer Bluetooth belum tersambung. Membuka dialog cetak checker sistem...',
      }
    }

    return {
      success: false,
      method: 'none',
      message: 'Tidak ada printer yang tersedia.',
    }
  }

  /**
   * Main print method called after checkout
   */
  public async printReceipt(order: CafeOrder): Promise<{ success: boolean; method: 'bluetooth' | 'browser' | 'none'; message: string }> {
    const canUseNative = this.state.isNativeSpp && Boolean(this.state.isConnected || this.state.deviceAddress)
    const canUseBle = !this.state.isNativeSpp && this.state.isConnected && Boolean(this.characteristic)

    if (canUseNative || canUseBle) {
      try {
        const cfg = loadReceiptSettings()
        let bytes: Uint8Array
        if (cfg.thermalMode !== 'text' && typeof document !== 'undefined') {
          try {
            bytes = await renderReceiptToEscPosRaster(order, cfg)
          } catch (rasterErr) {
            console.warn('Raster render fallback to ESC/POS text:', rasterErr)
            const text = sanitizeEscPosText(this.formatReceiptText(order))
            bytes = new TextEncoder().encode(text)
          }
        } else {
          const text = sanitizeEscPosText(this.formatReceiptText(order))
          bytes = new TextEncoder().encode(text)
        }
        await this.writeRawBytes(bytes)
        return {
          success: true,
          method: 'bluetooth',
          message: `Struk berhasil dicetak ke printer Bluetooth (${this.state.deviceName || 'Iware MP-58SB'})!`,
        }
      } catch (err: any) {
        console.error('Bluetooth print failed:', err)
        this.state.error = err?.message || 'Gagal cetak ke printer Bluetooth.'
        this.notify()
        if (this.state.isNativeSpp) {
          return {
            success: false,
            method: 'bluetooth',
            message: this.state.error || 'Gagal mencetak ke printer Bluetooth. Pastikan Iware MP-58SB menyala.',
          }
        }
      }
    }

    // If inside Android APK but no printer selected yet, open picker
    if (this.state.isNativeSpp) {
      await this.connect()
      return {
        success: false,
        method: 'none',
        message: 'Pilih printer Bluetooth (Iware MP-58SB) terlebih dahulu.',
      }
    }

    // Fallback: Trigger browser thermal print
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.print()
      }, 200)
      return {
        success: true,
        method: 'browser',
        message: 'Printer Bluetooth belum tersambung. Membuka dialog cetak struk sistem...',
      }
    }

    return {
      success: false,
      method: 'none',
      message: 'Tidak ada printer yang tersedia.',
    }
  }

  /**
   * Format closing financial recap text to 58mm (32 chars per line)
   */
  public formatRecapText(recap: CafeRecapPrintData, lineWidth = 32): string {
    const pad = (left: string, right: string, width = lineWidth) => {
      const spaces = Math.max(1, width - left.length - right.length)
      return left + ' '.repeat(spaces) + right
    }

    const divider = '-'.repeat(lineWidth)
    const doubleDivider = '='.repeat(lineWidth)

    let out = ''
    out += CMD.RESET
    out += CMD.ALIGN_CENTER
    out += CMD.BOLD_ON
    out += CMD.TEXT_DOUBLE_HEIGHT
    out += 'MERA HAUSE\n'
    out += CMD.TEXT_NORMAL
    out += CMD.BOLD_OFF
    out += 'LAPORAN CLOSING KEUANGAN\n'
    out += doubleDivider + '\n'

    out += CMD.ALIGN_LEFT
    out += `Tanggal : ${recap.dateStr}\n`
    out += `Waktu   : ${recap.printedAt}\n`
    out += `Kasir   : ${recap.cashierName}\n`
    out += divider + '\n'

    out += CMD.BOLD_ON
    out += 'RINGKASAN PENJUALAN\n'
    out += CMD.BOLD_OFF
    out += pad('Total Pesanan:', `${recap.orderCount} trx`) + '\n'
    out += pad('Total Cup:', `${recap.totalCups} cup`) + '\n'
    out += divider + '\n'

    out += pad('Omset Tunai:', `Rp ${recap.cashTotal.toLocaleString('id-ID')}`) + '\n'
    out += pad('Omset Non-Tunai:', `Rp ${(recap.qrisTotal + recap.transferTotal).toLocaleString('id-ID')}`) + '\n'
    out += CMD.BOLD_ON
    out += pad('TOTAL OMSET:', `Rp ${recap.omset.toLocaleString('id-ID')}`) + '\n'
    out += CMD.BOLD_OFF
    out += divider + '\n'

    const drawerFloat = recap.drawerFloat ?? 100_000
    const cashSetoran = recap.cashTotal - recap.cashExpenses
    out += CMD.BOLD_ON
    out += 'KAS LACI (CASH DRAWER)\n'
    out += CMD.BOLD_OFF
    out += pad('Modal Wajib Laci:', `Rp ${drawerFloat.toLocaleString('id-ID')}`) + '\n'
    out += pad('Kas Masuk (Tunai):', `Rp ${recap.cashTotal.toLocaleString('id-ID')}`) + '\n'
    out += pad('Pengeluaran Kas:', `-Rp ${recap.cashExpenses.toLocaleString('id-ID')}`) + '\n'
    out += CMD.BOLD_ON
    out += pad('TOTAL FISIK LACI:', `Rp ${recap.netCashInDrawer.toLocaleString('id-ID')}`) + '\n'
    out += CMD.BOLD_OFF
    out += pad('Setoran Cash:', `Rp ${cashSetoran.toLocaleString('id-ID')}`) + '\n'
    out += divider + '\n'

    if (recap.topItems && recap.topItems.length > 0) {
      out += CMD.BOLD_ON
      out += 'MENU TERJUAL (TOP)\n'
      out += CMD.BOLD_OFF
      for (const item of recap.topItems.slice(0, 10)) {
        out += `${item.name}\n`
        out += pad(`  ${item.qty} cup`, `Rp ${item.revenue.toLocaleString('id-ID')}`) + '\n'
      }
      out += divider + '\n'
    }

    if (recap.expenses && recap.expenses.length > 0) {
      out += CMD.BOLD_ON
      out += 'RINCIAN BELANJA KASIR\n'
      out += CMD.BOLD_OFF
      for (const exp of recap.expenses) {
        out += `${exp.keterangan}\n`
        out += pad(`  [${exp.metode_bayar}]`, `-Rp ${exp.jumlah.toLocaleString('id-ID')}`) + '\n'
      }
      out += divider + '\n'
    }

    out += CMD.ALIGN_CENTER
    out += '\n\nTtd Kasir           Ttd SPV/Owner\n\n\n'
    out += '(.............)     (.............)\n'
    out += CMD.FEED_4
    out += CMD.CUT_PAPER

    return out
  }

  /**
   * Print closing financial recap
   */
  public async printRecap(recap: CafeRecapPrintData): Promise<{ success: boolean; method: 'bluetooth' | 'browser' | 'none'; message: string }> {
    const canUseNative = this.state.isNativeSpp && Boolean(this.state.isConnected || this.state.deviceAddress)
    const canUseBle = !this.state.isNativeSpp && this.state.isConnected && Boolean(this.characteristic)

    if (canUseNative || canUseBle) {
      try {
        const text = sanitizeEscPosText(this.formatRecapText(recap))
        const encoder = new TextEncoder()
        const bytes = encoder.encode(text)
        await this.writeRawBytes(bytes)
        return {
          success: true,
          method: 'bluetooth',
          message: `Laporan closing berhasil dicetak ke Bluetooth (${this.state.deviceName || 'Iware MP-58SB'})!`,
        }
      } catch (err: any) {
        console.error('Bluetooth recap print failed:', err)
        this.state.error = err?.message || 'Gagal cetak laporan closing.'
        this.notify()
        if (this.state.isNativeSpp) {
          return {
            success: false,
            method: 'bluetooth',
            message: this.state.error || 'Gagal mencetak laporan closing ke printer Bluetooth.',
          }
        }
      }
    }

    if (this.state.isNativeSpp) {
      await this.connect()
      return {
        success: false,
        method: 'none',
        message: 'Pilih printer Bluetooth (Iware MP-58SB) terlebih dahulu.',
      }
    }

    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.print()
      }, 200)
      return {
        success: true,
        method: 'browser',
        message: 'Membuka dialog cetak laporan sistem...',
      }
    }

    return {
      success: false,
      method: 'none',
      message: 'Tidak ada printer yang tersedia.',
    }
  }
}

export const bluetoothPrinter = new BluetoothPrinterManager()
