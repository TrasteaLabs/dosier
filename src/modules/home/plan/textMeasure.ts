import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'

/** Lo que ocupan los textos, medidos en la propia pantalla: el lienzo no da el mismo ancho con esta letra. En los tests, a ojo. */
export function useTextMeasure(stage: RefObject<HTMLDivElement | null>, ready: boolean) {
  const [at, setAt] = useState<{ el: HTMLElement | null; line: { name: number; dims: number } }>({ el: null, line: { name: 16, dims: 16 } })
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const read = () => {
      const probe = document.createElement('span')
      el.appendChild(probe)
      const lineOf = (className: string) => {
        probe.className = className
        return parseFloat(getComputedStyle(probe).lineHeight) || 16
      }
      const line = { name: lineOf('plan-label__name'), dims: lineOf('plan-label__dims') }
      probe.remove()
      setAt({ el, line })
    }
    read()
    // La letra de la app puede llegar después del primer dibujo.
    void document.fonts?.ready.then(read)
  }, [stage, ready])
  return useMemo(() => {
    const known = new Map<string, number>()
    const width = (text: string, className: string) => {
      const key = `${className} ${text}`
      const before = known.get(key)
      if (before !== undefined) return before
      let px = 0
      if (at.el) {
        const probe = document.createElement('span')
        probe.className = className
        probe.textContent = text
        Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'nowrap' })
        at.el.appendChild(probe)
        px = probe.offsetWidth && probe.offsetWidth + 1
        probe.remove()
      }
      known.set(key, px || text.length * 8)
      return known.get(key)!
    }
    return { name: (t: string) => width(t, 'plan-label__name'), dims: (t: string) => width(t, 'plan-label__dims'), line: at.line }
  }, [at])
}
