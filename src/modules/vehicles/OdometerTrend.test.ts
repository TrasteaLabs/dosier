import { describe, expect, it } from 'vitest'
import { trendPoints } from './OdometerTrend'

describe('la línea de los kilómetros', () => {
  it('reparte por fecha y por kilómetros, de abajo arriba', () => {
    const p = trendPoints([
      { date: '2026-01-01', km: 10_000 },
      { date: '2026-01-11', km: 11_000 },
      { date: '2026-01-21', km: 14_000 },
    ])
    expect(p).toEqual([
      { x: 0, y: 28 },
      { x: 50, y: 21 },
      { x: 100, y: 0 },
    ])
  })

  it('el mismo día o los mismos kilómetros no rompen la línea', () => {
    expect(trendPoints([{ date: '2026-01-01', km: 5 }, { date: '2026-01-01', km: 5 }, { date: '2026-01-01', km: 5 }])).toEqual([
      { x: 0, y: 14 },
      { x: 50, y: 14 },
      { x: 100, y: 14 },
    ])
    expect(trendPoints([{ date: '2026-01-01', km: 5 }])).toEqual([])
  })
})
