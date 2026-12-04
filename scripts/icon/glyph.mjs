// El icono de Dosier (estilo/iconos.md de Becario): una carpeta con su pestaña y un papel que asoma, en crema, sobre un
// tile salvia profundo que brilla desde abajo. Las piezas no se tocan entre sí: los huecos dejan ver el fondo, y así el
// mismo dibujo sirve de capa monocroma. Lienzo de 108 × 108; el glifo mide 44 de ancho y cabe en el círculo de 66.

/** Las piezas del glifo (atrás izquierda con la pestaña, atrás derecha, papel con dos renglones, delante). */
export const PIECES = [
  // La pestaña y el lado izquierdo de la carpeta, detrás del papel.
  'M32,51 V41 Q32,37 36,37 H45 Q46.8,37 47.8,38.5 L49,40.2 H50 V51 Z',
  // El lado derecho de la carpeta, detrás del papel.
  'M72,40.2 H72.5 Q76,40.2 76,43.7 V51 H72 Z',
  // El papel que asoma, con dos renglones (agujeros: se pinta con evenOdd).
  'M54,31 H68 Q70.5,31 70.5,33.5 V51 H51.5 V33.5 Q51.5,31 54,31 Z M56.2,36.3 H63.8 Q65,36.3 65,37.5 Q65,38.7 63.8,38.7 H56.2 Q55,38.7 55,37.5 Q55,36.3 56.2,36.3 Z M56.2,41.6 H65.8 Q67,41.6 67,42.8 Q67,44 65.8,44 H56.2 Q55,44 55,42.8 Q55,41.6 56.2,41.6 Z',
  // La cara de delante de la carpeta.
  'M32,53.5 H76 V72.5 Q76,77 71.5,77 H36.5 Q32,77 32,72.5 Z',
]

/** El tile: salvia profundo a 165°, luz que sube desde abajo y velo de luz arriba. */
export const TILE = { from: '#6A8A7A', to: '#2C463B', light: [200, 230, 205], strength: 0.34 }
export const CREAM = { top: '#FFFCF5', bottom: '#EAE2D2' }
/** Tinta del monocromo y del favicon. */
export const INK = { light: '#2C463B', dark: '#DCE8E0' }
