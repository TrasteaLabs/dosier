import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { IconButton } from './components'

/**
 * Barra superior de M3 en cristal (la única pieza con desenfoque junto a la de navegación). En reposo deja ver la
 * escena; al desplazar, se viste de cristal. En las pantallas principales lleva el título en grande debajo y el
 * pequeño no sale hasta que el grande se ha ido; en las de detalle, «Volver».
 */
export function TopAppBar({
  title,
  back,
  actions,
  large,
  subtitle,
  titleOnScroll,
}: {
  title: string
  /** true = volver atrás en el historial; string = ir a esa ruta. */
  back?: boolean | string
  actions?: ReactNode
  large?: boolean
  subtitle?: string
  /** El título solo aparece al hacer scroll (cuando la pantalla ya lo muestra en grande). */
  titleOnScroll?: boolean
}) {
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.title = `${title} · Dosier`
  }, [title])

  const goBack = () => {
    if (typeof back === 'string') navigate(back, { replace: true })
    else if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }

  return (
    <header className={`top-bar${scrolled ? ' top-bar--scrolled glass--bar' : ''}${large ? ' top-bar--large' : ''}`}>
      <div className="top-bar__row">
        {back && <IconButton icon="arrow_back" label="Volver" onClick={goBack} />}
        <h1 className="top-bar__title" aria-hidden={large || titleOnScroll ? true : undefined}>
          {(scrolled || (!large && !titleOnScroll)) && title}
        </h1>
        {actions && <div className="top-bar__actions">{actions}</div>}
      </div>
      {large && (
        <div className="top-bar__large">
          <h1 className="top-bar__large-title">{title}</h1>
          {subtitle && <p className="top-bar__subtitle">{subtitle}</p>}
        </div>
      )}
    </header>
  )
}

export function Page({ children, withFab, withNav }: { children: ReactNode; withFab?: boolean; withNav?: boolean }) {
  return <main className={`page${withFab ? ' page--fab' : ''}${withNav ? ' page--nav' : ''}`}>{children}</main>
}
