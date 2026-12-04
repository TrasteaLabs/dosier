import { formatDate, formatInt } from '../../core/format'
import type { OdometerReading } from './events'

const W = 100
const H = 28
const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000

/** Puntos de la línea (en un lienzo de 100 × 28), con el tiempo en horizontal y los kilómetros en vertical. */
export function trendPoints(readings: OdometerReading[]): { x: number; y: number }[] {
  if (readings.length < 2) return []
  const t0 = toDay(readings[0].date)
  const t1 = toDay(readings[readings.length - 1].date)
  const kms = readings.map((r) => r.km)
  const min = Math.min(...kms)
  const max = Math.max(...kms)
  const round = (n: number) => Math.round(n * 10) / 10
  return readings.map((r, i) => ({
    // Todas el mismo día: repartidas a lo ancho para que se vean.
    x: round(t1 > t0 ? ((toDay(r.date) - t0) / (t1 - t0)) * W : (i / (readings.length - 1)) * W),
    y: round(max > min ? H - ((r.km - min) / (max - min)) * H : H / 2),
  }))
}

/**
 * La evolución de los kilómetros: una línea sencilla, sin ejes ni cifras sueltas, con lo hecho
 * desde la primera lectura debajo. Solo con tres lecturas o más (con dos no cuenta nada).
 */
export function OdometerTrend({ readings }: { readings: OdometerReading[] }) {
  if (readings.length < 3) return null
  const first = readings[0]
  const last = readings[readings.length - 1]
  const points = trendPoints(readings)
  const diff = last.km - first.km
  const caption = `${diff >= 0 ? '+' : '−'}${formatInt(Math.abs(diff))} km desde el ${formatDate(first.date)}`
  return (
    <figure className="odometer-trend">
      <svg
        className="odometer-trend__chart"
        viewBox={`0 -2 ${W} ${H + 4}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Evolución de los kilómetros: ${readings.length} lecturas, de ${formatInt(first.km)} el ${formatDate(first.date)} a ${formatInt(last.km)} el ${formatDate(last.date)}`}
      >
        <polyline className="odometer-trend__line" points={points.map((p) => `${p.x},${p.y}`).join(' ')} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="odometer-trend__caption tnum">{caption}</figcaption>
    </figure>
  )
}
