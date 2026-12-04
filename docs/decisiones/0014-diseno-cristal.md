# 0014 · Diseño en Cristal, el lenguaje de la casa, con tokens estáticos

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Sustituye a:** [0008](0008-diseno-material-3.md)

## Contexto

La app era la única de la casa sin **Cristal**, el lenguaje de diseño común de las apps de su autor (escena de luz detrás de todo, cristal solo en las barras fijas, Google Sans Flex, Material Symbols, la cifra que viaja). Llevaba un Material 3 propio (0008): paleta generada al arrancar con Material Color Utilities, Roboto Flex e iconos Lucide.

Además, la app cambia de nombre (de PersonalOS a **Dosier**) y se va a publicar (encargo 002), así que lo primero que se vea fuera tiene que ser ya la versión definitiva.

## Decisión

- **Cristal 1.6**, aplicado a esta app en [DESIGN.md](../../DESIGN.md), que manda sobre el manual cuando la app necesita algo propio.
- **Tokens estáticos** en `src/core/ui/tokens.css`, con los nombres y valores de la casa, en claro, oscuro, «trabajo» y opaco. Se retira el generador de paleta (`palette.ts`) y la dependencia de Material Color Utilities. Los colores de etiqueta de personas y carpetas siguen existiendo con los mismos nombres que se guardan en los datos (`blue`, `green`…), ahora como `--tag-*` fijos.
- **Letra e iconos dentro de la app**: Google Sans Flex y un subconjunto de Material Symbols Rounded (solo los iconos que se usan, `npm run build:fonts`). Fuera Roboto y Lucide.
- **Los iconos que eligió el usuario no se migran**: la base de datos guarda nombres de Lucide (habitaciones, categorías, carpetas, tipos) y se traducen al dibujar (`src/core/ui/storedIcons.ts`). Un test recorre todos los nombres que la app ha ofrecido alguna vez; uno desconocido cae en un icono por defecto.
- **Hojas** propias de la web (como en Cuaderno) para añadir y elegir; diálogos nativos solo para confirmar.
- **Vigilado en el `check`**: contraste de cada nivel de texto sobre la escena, ningún valor suelto fuera de `tokens.css` en ninguna hoja, toda variable usada definida, desenfoque solo en las barras, preferencias del sistema atendidas y la voz de una app pública (sin «PersonalOS», sin el sello de casa, sin nombres de casa).

## Alternativas valoradas

- **Seguir con el Material 3 propio**: la app quedaba sola, distinta del resto de la casa, y con una paleta generada en tiempo de ejecución difícil de vigilar con tests.
- **Mantener el generador de paleta y vestirlo de Cristal**: Cristal fija sus valores (y su contraste) a mano; generar colores al arrancar no aporta nada y complica comprobarlos.
- **Migrar los nombres de icono guardados**: habría sido una migración de datos para un cambio solo visual; traducir al dibujar no toca los datos y las copias antiguas siguen funcionando.

## Consecuencias

- La app se ve como las demás de la casa y cambiar un color o una medida es cambiar un token.
- Un icono nuevo exige añadirlo a `src/core/ui/symbols/names.ts` y regenerar la fuente; un icono guardado nuevo, añadirlo a la tabla de traducción.
- Las copias de seguridad, la base de datos y el paquete no cambian: el formato sigue llamándose `personalos-backup` y las copias antiguas se importan igual.
