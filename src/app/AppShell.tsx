import { useEffect, useRef, type MouseEvent } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, useNavigationType } from 'react-router'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Haptics } from '@capacitor/haptics'
import { useServices } from '../core/services'
import { handleBack, somethingOpen } from '../core/ui/back'
import { listenForShares } from '../core/share'
import { AddProvider } from '../core/ui/AddSheet'
import { recoverOffered } from '../core/ui/recover'
import { RemindersSync } from '../core/ui/RemindersSync'
import { Scene } from '../core/ui/scene'
import { useSnackbar } from '../core/ui/Snackbar'
import { Icon } from '../core/ui/symbols/Icon'
import { screenMotion } from './screenMotion'

/** Cada cuánto se mira si ya se puede enseñar lo recibido de otra app. */
const WAIT_MS = 400

/** Rutas de primer nivel: en ellas se ve la barra de navegación inferior. */
function useTopLevelPaths() {
  const { modules } = useServices()
  return ['/', '/ajustes', ...modules.flatMap((m) => (m.nav ? [m.nav.path] : []))]
}

export function AppShell() {
  const { modules } = useServices()
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const topLevel = useTopLevelPaths()
  const showNav = topLevel.includes(location.pathname)

  // Cómo entra la pantalla nueva (cristal.md §3): entre pestañas, fade through; hacia dentro, el eje X; atrás, al revés.
  const previous = useRef<string | null>(null)
  const motion = screenMotion(previous.current, location.pathname, navigationType, topLevel)
  useEffect(() => {
    previous.current = location.pathname
  }, [location.pathname])

  useEffect(() => {
    document.body.classList.toggle('has-nav', showNav)
  }, [showNav])

  // Botón «atrás» de Android: primero cierra hojas y diálogos; luego navega; en el inicio, minimiza (cerrarla del todo
  // cortaría lo que quede a medias, como reprogramar los avisos tras un cambio).
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapApp.addListener('backButton', () => {
      if (handleBack()) return
      if (window.location.pathname === '/') void CapApp.minimizeApp()
      else if (window.history.state?.idx > 0) navigate(-1)
      else navigate('/', { replace: true })
    })
    return () => {
      void sub.then((s) => s.remove())
    }
  }, [navigate])

  // Archivos compartidos desde otras apps: se abre la pantalla para elegir dónde guardarlos. Con algo a medias (una
  // hoja abierta, una importación, un «Recuperar» a la vista) se espera: cambiar de pantalla se lo llevaría.
  useEffect(() => {
    let waiting: ReturnType<typeof setInterval> | undefined
    const busy = () => somethingOpen() || recoverOffered()
    // Si ya se está viendo otro, ocupa su sitio: «atrás» no debe volver a él.
    const show = () => navigate('/compartido', { replace: window.location.pathname === '/compartido' })
    const stop = listenForShares(
      () => {
        clearInterval(waiting)
        if (!busy()) return void show()
        if (somethingOpen()) snackbar('Ha llegado algo de otra app. Sale al cerrar esto.')
        waiting = setInterval(() => {
          if (busy()) return
          clearInterval(waiting)
          void show()
        }, WAIT_MS)
      },
      () => {
        if (!busy()) snackbar('Recibiendo lo compartido…')
      },
    )
    return () => {
      clearInterval(waiting)
      stop()
    }
  }, [navigate, snackbar])

  const navItems = [
    { path: '/', label: 'Inicio', icon: 'home' as const, order: 0 },
    ...modules.flatMap((m) => (m.nav ? [m.nav] : [])),
    { path: '/ajustes', label: 'Ajustes', icon: 'settings' as const, order: 1000 },
  ].sort((a, b) => a.order - b.order)

  // Al cambiar de pestaña, un toque corto (SegmentTick), solo en el móvil. La que ya se ve sube al principio.
  const tap = (e: MouseEvent, path: string) => {
    if (path !== location.pathname) {
      if (Capacitor.isNativePlatform()) void Haptics.selectionChanged().catch(() => {})
      return
    }
    e.preventDefault()
    window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return (
    <AddProvider>
      <Scene />
      <div className="screen" key={location.pathname} data-motion={motion ?? undefined}>
        <Outlet />
      </div>
      {/* Cada pestaña recuerda su sitio; las demás pantallas, el suyo al volver a ellas. */}
      <ScrollRestoration getKey={(l) => (topLevel.includes(l.pathname) ? l.pathname : l.key)} />
      <RemindersSync />
      {showNav && (
        <nav className="nav-bar glass--bar" aria-label="Navegación principal">
          {navItems.map((n) => (
            <NavLink key={n.path} to={n.path} end={n.path === '/'} className="nav-bar__item" replace data-light="off" onClick={(e) => tap(e, n.path)}>
              {({ isActive }) => (
                <>
                  <span className="nav-bar__pill">
                    <Icon name={n.icon} size="l" filled={isActive} />
                  </span>
                  <span className="nav-bar__label">{n.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      )}
    </AddProvider>
  )
}
