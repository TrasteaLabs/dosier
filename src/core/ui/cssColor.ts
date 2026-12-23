/** Un color de tokens.css (`--algo`) en rojo, verde y azul de 0 a 1, para lo que no pinta el CSS. Hermano de motion.ts. */
export function tokenColor(name: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = `var(${name})`
  document.body.appendChild(probe)
  const text = getComputedStyle(probe).color
  probe.remove()
  return parseCssColor(text)
}

/** Lo que devuelve el navegador al calcular un color: «rgb(1, 2, 3)» o «color(srgb 0.1 0.2 0.3)». */
export function parseCssColor(text: string): [number, number, number] {
  const n = (text.replace(/^color\(srgb/, '').match(/[\d.]+/g) ?? []).map(Number)
  if (n.length < 3) return [0, 0, 0]
  const max = text.startsWith('color(') ? 1 : 255
  return [n[0] / max, n[1] / max, n[2] / max]
}

/** Avisa cuando el sistema pasa de claro a oscuro, o al revés. */
export function watchTheme(onChange: () => void): () => void {
  const query = window.matchMedia?.('(prefers-color-scheme: dark)')
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}
