import type { RouteObject } from 'react-router'
import type { AppModule } from '../core/modules/types'
import { AppShell } from './AppShell'
import { DueScreen, HomeScreen } from './screens/HomeScreen'
import { SearchScreen } from './screens/SearchScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { BackupScreen } from './screens/BackupScreen'
import { UpdatesScreen } from './screens/UpdatesScreen'
import { NotFoundScreen } from './screens/NotFoundScreen'
import { ErrorScreen } from './screens/ErrorScreen'
import { ShareScreen } from './screens/ShareScreen'
import { PeopleSettingsScreen } from './screens/PeopleSettingsScreen'
import { RemindersSettingsScreen } from './screens/RemindersSettingsScreen'
import { DemoScreen } from './demo/DemoScreen'
import { HouseDemo } from './demo/HouseDemo'
import { PlanDemo } from './demo/PlanDemo'
import { PendingScreen } from '../core/ui/entries'

/** La demo de diseño: en desarrollo y en la APK de pruebas compilada con VITE_DEMO=1; nunca en la de entrega. */
const WITH_DEMO = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1'

export function buildRoutes(modules: AppModule[]): RouteObject[] {
  return [
    {
      element: <AppShell />,
      errorElement: <ErrorScreen />,
      children: [
        {
          // Un fallo en una pantalla se muestra dentro de la app (con la navegación disponible).
          errorElement: <ErrorScreen />,
          children: [
            { path: '/', element: <HomeScreen /> },
            { path: '/buscar', element: <SearchScreen /> },
            { path: '/ajustes', element: <SettingsScreen /> },
            { path: '/ajustes/copia', element: <BackupScreen /> },
            { path: '/ajustes/actualizaciones', element: <UpdatesScreen /> },
            { path: '/ajustes/personas', element: <PeopleSettingsScreen /> },
            { path: '/ajustes/avisos', element: <RemindersSettingsScreen /> },
            { path: '/compartido', element: <ShareScreen /> },
            { path: '/por-completar', element: <PendingScreen /> },
            { path: '/vencimientos', element: <DueScreen /> },
            ...(WITH_DEMO ? [{ path: '/demo', element: <DemoScreen /> }, { path: '/demo/plano', element: <PlanDemo /> }, { path: '/demo/plano3d', element: <HouseDemo /> }] : []),
            ...modules.flatMap((m) => m.routes ?? []),
            { path: '*', element: <NotFoundScreen /> },
          ],
        },
      ],
    },
  ]
}
