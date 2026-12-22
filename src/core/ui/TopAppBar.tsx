import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { IconButton } from './components'

/** La primera pantalla, al abrir la app, no mueve el foco: no se viene de ningún sitio. */
let arrived = false

/**
 * Al cambiar de pantalla, el foco pasa a su título: el lector de pantalla la anuncia y el teclado sigue desde ahí. Lo
 * que se tocó ya no está (o es la pestaña de abajo); si algo de la pantalla nueva ya tiene el foco, se respeta.
 */
export function useTitleFocus() {
  useEffect(() => {
    const first = !arrived
    arrived = true
    const at = document.activeElement
    if (first || (at && at !== document.body && !at.closest('.nav-bar'))) return
    const title = document.querySelector<HTMLElement>('.screen h1:not([aria-hidden])')
    if (!title) return
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }, [])
}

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
  /** El título grande ya ha subido bajo la barra: ahí sale el pequeño. */
  const [largeGone, setLargeGone] = useState(false)
  const largeTitle = useRef<HTMLDivElement>(null)
  useTitleFocus()

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8)
      setLargeGone(window.scrollY > (largeTitle.current?.offsetHeight ?? 0) * 0.75)
    }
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

  // El título grande va fuera de la barra y sube con la página: así el alto no cambia al desplazar, y al volver a una
  // lista queda donde estaba.
  return (
    <>
      <header className={`top-bar${scrolled ? ' top-bar--scrolled glass--bar' : ''}`}>
        <div className="top-bar__row">
          {back && <IconButton icon="arrow_back" label="Volver" onClick={goBack} />}
          <h1 className="top-bar__title" aria-hidden={large || titleOnScroll ? true : undefined}>
            {(large ? largeGone : scrolled || !titleOnScroll) && title}
          </h1>
          {actions && <div className="top-bar__actions">{actions}</div>}
        </div>
      </header>
      {large && (
        <div ref={largeTitle} className="top-bar__large">
          <h1 className="top-bar__large-title">{title}</h1>
          {subtitle && <p className="top-bar__subtitle">{subtitle}</p>}
        </div>
      )}
    </>
  )
}

export function Page({ children, withFab, withNav }: { children: ReactNode; withFab?: boolean; withNav?: boolean }) {
  return <main className={`page${withFab ? ' page--fab' : ''}${withNav ? ' page--nav' : ''}`}>{children}</main>
}
