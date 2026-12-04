# 0012 · Secciones enlazadas entre módulos

- **Estado:** Aceptada
- **Fecha:** 2026-10-30
- **Modificada por:** [0015](0015-guardar-facil.md). `LinkedSection` y `<LinkedSections>` los sustituye el bloque «Papeles», con el gancho `papers` de `AppModule`, que junta adjuntos y documentos vinculados y se ve igual desde los dos lados. `describe`, `linkTargets`, `useRefCards` y `<LinkPicker>` siguen.

## Contexto

Las fichas de Vehículos y Mi casa deben mostrar los documentos enlazados a ellas, y un documento debe mostrar las fichas a las que está enlazado. Según [0007](0007-app-contenedor-de-modulos.md), un módulo no lee las tablas de otro.

## Decisión

La interfaz de módulo (`AppModule`) gana tres piezas opcionales:

- `describe(db, ref)`: cómo se ve una ficha propia a la que apunta un enlace (título, icono, ruta).
- `linkTargets(db)`: fichas principales que se proponen al enlazar (los vehículos, Mi casa). El resto se busca con `search`.
- `LinkedSection`: sección que el módulo añade a las fichas de otros con lo suyo enlazado a ellas.

El núcleo ofrece `<LinkedSections target>` (la ficha la coloca donde quiera), `useRefCards` y `<LinkPicker>`. Vehículos y Mi casa ya no tienen sección de adjuntos propia: muestran `<LinkedSections>`, y Documentos pone ahí sus documentos.

## Alternativas valoradas

- **Que Vehículos importe la sección de Documentos**: más directo, pero ata un módulo a otro y rompe 0007.
- **Una tabla de «tarjetas» en el núcleo**: duplicaría datos que ya tiene cada módulo.

## Consecuencias

- Ninguna ficha conoce Documentos; si mañana hay otro módulo con cosas enlazables, aparece solo.
- Las cosas del inventario se pueden elegir como destino de un enlace, pero su ficha aún no muestra `<LinkedSections>` (sus papeles siguen siendo adjuntos, según la 0.2).
