import { useRouteError } from 'react-router'
import { Button, EmptyState } from '../../core/ui/components'
import { Page } from '../../core/ui/TopAppBar'

/** Si una pantalla falla, se muestra esto en lugar de una página en blanco. Los datos no se tocan. */
export function ErrorScreen() {
  const error = useRouteError()
  console.error(error)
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
