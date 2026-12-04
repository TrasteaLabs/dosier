# 0008 · Diseño visual basado en Material 3, con tokens propios

- **Estado:** Sustituida por [0014](0014-diseno-cristal.md)
- **Fecha:** 2026-10-04

## Contexto

La app debe tener modo claro y modo oscuro, ser minimalista y agradable, sentirse actual y no quedar anticuada en unos años. Se probaron tres direcciones en el emulador, con capturas en [docs/diseno/](../diseno/):

- **A · Calma**: listas agrupadas y neutras, de estilo iOS.
- **B · Material**: Material 3, el lenguaje de diseño actual de Google.
- **C · Bento**: cuadrícula de bloques, números grandes y alto contraste.

## Decisión

Se elige la **B · Material 3**, por seguir las líneas de diseño actuales de Google y por ser práctica en Android.

Para que cambiar la estética en el futuro (una V2) sea barato:

- **Tokens de diseño centralizados**: colores por función (`primary`, `surface`, `on-surface`…), formas, tipografía y espaciados, definidos en un único sitio como variables CSS. Ningún componente usa colores ni medidas sueltas.
- **La paleta se genera a partir de un color semilla** con la librería oficial de Google (`@material/material-color-utilities`), que funciona sin conexión. Cambiar el color de la app es cambiar la semilla. También deja abierta la puerta a usar el color del fondo de pantalla del móvil, como hace Android.
- **Componentes propios y ligeros** (botones, tarjetas, listas, barra de navegación, buscador…) que siguen las pautas de Material 3, en vez de depender de una librería de componentes.
- **Paleta japandi**: colores naturales, neutros y pastel, inspirados en la naturaleza. No se usa el esquema por defecto de Material 3, que satura demasiado. Las paletas tonales se construyen a mano con poca saturación:
  - **primario**: verde salvia;
  - **secundario**: arena o lino;
  - **terciario**: arcilla suave;
  - **neutros**: cálidos, tirando a papel y piedra en lugar de grises fríos.
  - Los tonos de las maquetas gustaron y son el punto de partida.
- **Tipografía**: Roboto Flex, incluida dentro de la app. Iconos: Lucide.
- **Modo claro y oscuro** siguiendo el ajuste del sistema.

## Alternativas valoradas

- **A · Calma**: la más atemporal, pero con poca personalidad y con un aire de iOS que queda ajeno en Android.
- **C · Bento**: la de más carácter, pero más ligada a una tendencia del momento y más difícil de escalar a muchos módulos.
- **Librerías de componentes Material** (MUI, Material Web, Ionic): MUI implementa sobre todo Material 2 y pesa mucho; Material Web está en modo mantenimiento; Ionic no sigue Material 3. Cualquiera ataría la estética a los plazos de un tercero.

## Consecuencias

- Si Google cambia sus pautas, la V2 estética consiste sobre todo en ajustar los tokens y unos pocos componentes, sin tocar pantallas ni lógica.
- Hay que construir y mantener los componentes base: algo más de trabajo al principio, pero son pocos y sencillos.
- En ColorOS la app no coincidirá exactamente con el aspecto del sistema, pero se verá coherente con las apps de Google.
