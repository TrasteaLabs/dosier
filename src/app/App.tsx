import { useEffect, useMemo, useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ServicesProvider, type Services } from '../core/services'
import { ConfirmProvider } from '../core/ui/Dialog'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { EmptyState, Skeleton } from '../core/ui/components'
import { bootstrap } from './bootstrap'
import { buildRoutes } from './routes'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false } },
})

export default function App() {
  const [services, setServices] = useState<Services | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    bootstrap()
      .then((s) => {
        // Solo en desarrollo: las pruebas sin ventana (o por CDP en la APK de pruebas) cargan datos inventados con esto.
        if (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') (window as unknown as { __dosier: Services }).__dosier = s
        setServices(s)
      })
      .catch((e: unknown) => {
        console.error(e)
        setError(e instanceof Error ? e.message : String(e))
      })
  }, [])

  const router = useMemo(() => (services ? createBrowserRouter(buildRoutes(services.modules)) : null), [services])

  if (error) {
    return (
      <main className="page">
        <EmptyState icon="warning" title="No se pudo abrir Dosier">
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
