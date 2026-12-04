import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Botón «atrás» de Android. Los diálogos y menús abiertos se registran aquí y se cierran
 * antes de navegar hacia atrás. El último en abrirse es el primero en cerrarse.
 */
const handlers: (() => void)[] = []

/** Intenta cerrar lo último abierto. Devuelve true si había algo que cerrar. */
export function handleBack(): boolean {
  const last = handlers.pop()
  if (!last) return false
  last()
  return true
}

export function useBackHandler(active: boolean, onBack: () => void) {
  const ref = useRef(onBack)
  useLayoutEffect(() => {
    ref.current = onBack
  })
  useEffect(() => {
    if (!active) return
    const fn = () => ref.current()
    handlers.push(fn)
    return () => {
      const i = handlers.lastIndexOf(fn)
      if (i >= 0) handlers.splice(i, 1)
    }
  }, [active])
}
