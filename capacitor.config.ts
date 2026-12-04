import type { CapacitorConfig } from '@capacitor/cli'

// En desarrollo, CAP_DEV_SERVER=1 hace que la app cargue desde el servidor de Vite (recarga en vivo,
// vía `adb reverse tcp:5173 tcp:5173`). Nunca se usa en la APK que se entrega.
const devServer = process.env.CAP_DEV_SERVER === '1'
// CAP_INSPECT=1 deja inspeccionar el WebView desde el PC (solo por adb, con el móvil emparejado),
// para probar en el móvil con datos reales. No da acceso a internet.
const inspect = process.env.CAP_INSPECT === '1'

const config: CapacitorConfig = {
  appId: 'com.trastealabs.dosier',
  appName: 'Dosier',
  webDir: 'dist',
  ...(devServer ? { server: { url: 'http://localhost:5173', cleartext: true } } : {}),
  android: {
    backgroundColor: '#eef1ec',
    ...(inspect ? { webContentsDebuggingEnabled: true } : {}),
  },
  plugins: {
    // Avisos de vencimientos (encargo 003): el icono de la barra de estado es el glifo de la app (scripts/icon).
    LocalNotifications: {
      smallIcon: 'ic_stat_dosier',
      iconColor: '#3b6a51',
    },
    SystemBars: {
      // Pantalla de borde a borde; Capacitor expone las zonas seguras como --safe-area-inset-*.
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DEFAULT',
    },
  },
}

export default config
