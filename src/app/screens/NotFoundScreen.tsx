import { useNavigate } from 'react-router'
import { Button, EmptyState } from '../../core/ui/components'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'

export function NotFoundScreen() {
  const navigate = useNavigate()
  return (
    <>
      <TopAppBar title="No encontrado" back="/" />
      <Page>
        <EmptyState
          icon="location_off"
          title="Esto ya no existe"
          action={
            <Button variant="tonal" icon="home" onClick={() => navigate('/', { replace: true })}>
              Ir al inicio
            </Button>
          }
        >
          Puede que lo hayas quitado o que el enlace sea antiguo.
        </EmptyState>
      </Page>
    </>
  )
}
