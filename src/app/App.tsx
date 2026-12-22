import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { ServicesProvider, type Services } from '../core/services'
import { ConfirmProvider } from '../core/ui/Dialog'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { Button, EmptyState, Skeleton } from '../core/ui/components'
import { cleanUp } from '../core/cleanup'
import { bootstrap } from './bootstrap'
import { queryClient } from './queryClient'
import { buildRoutes } from './routes'

/** La limpieza de temporales espera a que la app ya esté en marcha. */
const CLEAN_UP_MS = 10_000

export default function App() {
  const [services, setServices] = useState<Services | null>(null)
  const [error, setError] = useState<string | null>(null)

  const open = useCallback(() => {
    setError(null)
    bootstrap()
      .then((s) => {
        // Solo en desarrollo: las pruebas sin ventana (o por CDP en la APK de pruebas) cargan datos inventados con esto.
        if (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') (window as unknown as { __dosier: Services }).__dosier = s
        setServices(s)
        setTimeout(() => void cleanUp(s.db, s.files).catch((e: unknown) => console.warn('No se pudo limpiar', e)), CLEAN_UP_MS)
      })
      .catch((e: unknown) => {
        console.error(e)
        setError(e instanceof Error ? e.message : String(e))
      })
  }, [])
  useEffect(open, [open])

  const router = useMemo(() => (services ? createBrowserRouter(buildRoutes(services.modules)) : null), [services])

  if (error) {
    return (
      <main className="page">
        <EmptyState
          icon="warning"
          title="No se pudo abrir Dosier"
          action={
            <Button variant="tonal" onClick={open}>
              Volver a intentarlo
            </Button>
          }
        >
          Tus datos no se han tocado. Detalle técnico: {error}
        </EmptyState>
      </main>
    )
  }
  if (!services || !router) return <Skeleton label="Abriendo Dosier" />

  return (
    <ServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </SnackbarProvider>
      </QueryClientProvider>
    </ServicesProvider>
  )
}
