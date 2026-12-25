import type { CapacitorConfig } from '@capacitor/cli'

const serverUrl = process.env.CAP_SERVER_URL || 'https://os.meraselfstudio.com'
const useBundled = process.env.CAP_BUNDLED === 'true'

const config: CapacitorConfig = {
  appId: 'com.meraselfstudio.pos',
  appName: 'Méra POS',
  webDir: 'dist',
  ...(useBundled
    ? {}
    : {
        server: {
          url: serverUrl,
          cleartext: serverUrl.startsWith('http://'),
          allowNavigation: [
            'os.meraselfstudio.com',
            '*.meraselfstudio.com',
            '*.supabase.co',
          ],
        },
      }),
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
}

export default config
