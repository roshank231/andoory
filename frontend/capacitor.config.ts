import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.roshank231.doory',
  appName: 'Doory Android',
  webDir: 'dist-android',
  android: {
    backgroundColor: '#fffaf3',
  },
  plugins: {
    SystemBars: { insetsHandling: 'native', style: 'LIGHT' },
  },
}

export default config
