import type { Camera } from './camera3d'
import type { HouseModel } from './model3d'

/** Lo que la pantalla le pide a la maqueta pintada, sin saber con qué se pinta: quien lo hace está en `three/`. */

/** Un color por clase de superficie, de 0 a 1. */
export type Palette = Record<'room' | 'stairs' | 'outdoor' | 'picked' | 'wall' | 'cut' | 'base' | 'glass', [number, number, number]>

export const PALETTE_TOKENS: Record<keyof Palette, string> = {
  room: '--plan-room',
  stairs: '--plan-stairs',
  outdoor: '--plan-outdoor',
  picked: '--plan-picked',
  wall: '--plan3d-wall',
  cut: '--plan3d-cut',
  base: '--plan3d-base',
  glass: '--plan3d-glass',
}

export interface HouseView {
  setModel(model: HouseModel): void
  setColors(palette: Palette): void
  setPicked(shapeIds: string[]): void
  setCamera(camera: Camera): void
  /** Desde qué lados se mira: bajan las paredes que tapan algo desde ahí, en `ms`. */
  setSides(sides: number, ms: number): void
  dispose(): void
}

export interface HouseViewOptions {
  /** El sistema se ha llevado el dibujo (o lo ha devuelto). */
  onContext: (lost: boolean) => void
}

export type CreateHouseView = (host: HTMLElement, options: HouseViewOptions) => HouseView
