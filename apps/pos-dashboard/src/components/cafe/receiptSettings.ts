export type ReceiptPaperWidth = '58mm' | '80mm'
export type ReceiptFontSize = 'sm' | 'md' | 'lg'
export type ReceiptDividerStyle = 'dashed' | 'double' | 'dotted'
export type ReceiptFontFamily = 'modern' | 'editorial' | 'classic'
export type ReceiptThermalMode = 'graphic' | 'text'

export interface HauseReceiptSettings {
  paperWidth: ReceiptPaperWidth
  fontSize: ReceiptFontSize
  fontFamily: ReceiptFontFamily
  thermalMode: ReceiptThermalMode
  dividerStyle: ReceiptDividerStyle
  showLogo: boolean
  outletName: string
  tagline: string
  address: string
  addressLine2: string
  instagram: string
  showCashier: boolean
  showCustomer: boolean
  showItemNotes: boolean
  showWifi: boolean
  wifiName: string
  wifiPassword: string
  footer: string
  footerLine2: string
  autoPrint: boolean
}

export const RECEIPT_SETTINGS_KEY = 'mera_hause_receipt_settings_v2'

export const DEFAULT_RECEIPT_SETTINGS: HauseReceiptSettings = {
  paperWidth: '58mm',
  fontSize: 'md',
  fontFamily: 'modern',
  thermalMode: 'graphic',
  dividerStyle: 'dashed',
  showLogo: true,
  outletName: 'MÉRA HAUSE',
  tagline: 'COFFEE & REFRESHMENT',
  address: 'Mojokerto, Jawa Timur',
  addressLine2: '',
  instagram: '@mera.hause',
  showCashier: true,
  showCustomer: true,
  showItemNotes: true,
  showWifi: false,
  wifiName: 'MeraHause_WiFi',
  wifiPassword: '',
  footer: 'Terima kasih sudah mampir di Méra Hause!',
  footerLine2: 'Follow IG @mera.hause untuk info & promo',
  autoPrint: true,
}

export function loadReceiptSettings(): HauseReceiptSettings {
  try {
    const raw =
      localStorage.getItem(RECEIPT_SETTINGS_KEY) ||
      localStorage.getItem('mera_hause_receipt_settings_v1')
    if (raw) {
      return { ...DEFAULT_RECEIPT_SETTINGS, ...JSON.parse(raw) }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_RECEIPT_SETTINGS }
}

export function saveReceiptSettingsToStorage(settings: HauseReceiptSettings): void {
  try {
    localStorage.setItem(RECEIPT_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // ignore
  }
}
