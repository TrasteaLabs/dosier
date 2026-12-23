import { describe, expect, it } from 'vitest'
import { SAMPLE, shape } from './samples'
import { roomDims, roomLine, roomSpoken } from './view'

const comedor = SAMPLE.shapes.filter((s) => s.groupId === 'Comedor')
const measured = { widthSource: 'measured', depthSource: 'measured', positionSource: 'measured' } as const

describe('Una estancia de un tramo', () => {
  it('se cuenta con sus medidas', () => {
    const one = [shape('A', 'f', [0, 0, 3000, 2000])]
    expect(roomDims(one)).toBe('≈ 3,00 × ≈ 2,00')
    expect(roomLine(one)).toBe('≈ 3,00 × ≈ 2,00 m · 6,0 m²')
  })
})

describe('Una estancia de varios tramos', () => {
  it('en el rótulo lleva su superficie', () => {
    expect(roomDims(comedor)).toBe('16,3 m²')
  })

  it('en la lista, lo que mide de punta a punta, con la peor marca de cada lado', () => {
    expect(roomLine(comedor)).toBe('≈ 4,20 × ¿4,60? m de punta a punta · 16,3 m²')
    expect(roomSpoken(comedor)).toBe('De punta a punta, ancho 4,20 metros, estimado; fondo 4,60 metros, supuesto. 16,3 metros cuadrados')
  })

  it('lo que sale de sumar tramos no es con metro, y un tramo que llega de lado a lado sí', () => {
    const l = [shape('A', 'f', [0, 0, 3000, 2000], measured), shape('B', 'f', [0, 2000, 1000, 1000], measured)]
    expect(roomLine(l)).toBe('3,00 × ≈ 3,00 m de punta a punta · 7,0 m²')
  })

  it('con un tramo por colocar no hay punta a punta', () => {
    const loose = [shape('A', 'f', [0, 0, 3000, 2000]), shape('B', 'f', [null, null, 1000, 1000])]
    expect(roomLine(loose)).toBe('2 tramos · 7,0 m²')
    expect(roomSpoken(loose)).toBe('2 tramos. 7,0 metros cuadrados')
    // En el rótulo, con uno solo colocado, siguen sus medidas.
    expect(roomDims(loose)).toBe('≈ 3,00 × ≈ 2,00')
  })
})
