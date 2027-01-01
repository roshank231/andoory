import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.roshank231.doory',
  appName: 'Andoory',
  webDir: 'dist-android',
  android: {
    backgroundColor: '#251e2e',
    loggingBehavior: 'none',
  },
  plugins: {
    SystemBars: { insetsHandling: 'disable', style: 'LIGHT', hidden: true },
  },
}

export default config
