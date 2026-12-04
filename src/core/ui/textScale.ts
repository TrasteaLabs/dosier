/**
 * La letra del sistema, para el CSS. En Android, la letra grande del sistema llega al WebView como zoom de texto
 * lineal: la letra de <html> pasa de 16 px a 32 al 200 %. Aquí se apunta ese zoom en `--text-zoom` (tokens.css lo usa
 * en `--big-k` para que lo grande crezca menos que el cuerpo, como la curva de Android 14) y su tramo en `data-text`.
 * Al cambiar la letra del sistema, Android vuelve a crear la actividad; en el navegador, un testigo de 1 rem avisa.
 */
export type TextStep = 'm' | 'l' | 'xl'

/** El tramo de un tamaño de letra de <html>: normal hasta el 110 %, grande hasta el 160 %, muy grande desde ahí. */
export function textStep(rootPx: number): TextStep {
  const scale = rootPx / 16
  return scale >= 1.6 ? 'xl' : scale >= 1.1 ? 'l' : 'm'
}

function rootFontPx(doc: Document): number {
  const v = getComputedStyle(doc.documentElement).fontSize
  return v.endsWith('%') ? (16 * parseFloat(v)) / 100 : parseFloat(v) || 16
}

export function watchTextScale(doc: Document = document): () => void {
  const update = () => {
    const px = rootFontPx(doc)
    const step = textStep(px)
    if (doc.documentElement.dataset.text !== step) doc.documentElement.dataset.text = step
    const zoom = String(Math.round((px / 16) * 100) / 100)
    if (doc.documentElement.style.getPropertyValue('--text-zoom') !== zoom) doc.documentElement.style.setProperty('--text-zoom', zoom)
  }
  update()
  if (typeof ResizeObserver === 'undefined') return () => undefined
  const probe = doc.createElement('span')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:absolute;top:0;left:0;width:1rem;height:0;visibility:hidden;pointer-events:none'
  doc.body.appendChild(probe)
  const ro = new ResizeObserver(update)
  ro.observe(probe)
  return () => {
    ro.disconnect()
    probe.remove()
  }
}
