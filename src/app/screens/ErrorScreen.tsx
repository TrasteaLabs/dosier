import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button, EmptyState } from '../../core/ui/components'
import { Page } from '../../core/ui/TopAppBar'

/** Si una pantalla falla, se muestra esto en lugar de una página en blanco. Los datos no se tocan. */
export function ErrorScreen() {
  const error = useRouteError()
  const client = useQueryClient()
  // Las lecturas que fallaron se olvidan: al volver a entrar en la pantalla se intentan otra vez.
  useEffect(() => {
    console.error(error)
    client.removeQueries({ predicate: (q) => q.state.status === 'error' })
  }, [error, client])
  const detail = error instanceof Error ? error.message : String(error)
  return (
    <Page>
      <EmptyState
        icon="warning"
        title="Esta pantalla no ha podido abrirse"
        action={
          <Button variant="tonal" icon="home" onClick={() => window.location.assign('/')}>
            Volver al inicio
          </Button>
        }
      >
        Tus datos están a salvo. Detalle técnico: {detail}
      </EmptyState>
    </Page>
  )
}
