/** Lee un tiempo de tokens.css (`--dur-*`) en ms: desde JS ningún tiempo se escribe a mano. */
export function tokenMs(name: string): number {
  if (typeof document === 'undefined') return 0
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const n = parseFloat(v)
  if (!Number.isFinite(n)) return 0
  return v.endsWith('ms') ? n : v.endsWith('s') ? n * 1000 : n
}

/** Lee una curva de tokens.css (`--ease-*`) tal cual, para la Web Animations API. */
export function tokenEase(name: string): string {
  if (typeof document === 'undefined') return 'linear'
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'linear'
}

/** Si el sistema pide menos animaciones. */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
