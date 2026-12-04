# 0003 · Datos en SQLite dentro del móvil, preparados para sincronizar

- **Estado:** Aceptada
- **Fecha:** 2026-10-04

## Contexto

Los datos viven en el móvil ([0001](0001-app-android-local-sin-servidor.md)). Deben ser fiables y consultables (por ejemplo, para "¿qué sigue en garantía?"), deben sobrevivir años y no deben impedir sincronizarlos más adelante con otros dispositivos.

## Decisión

- Los **datos estructurados** se guardan en una base de datos **SQLite** dentro de la app.
- Los **adjuntos** (fotos y PDFs) se guardan como **archivos** en el almacenamiento privado de la app, y la base de datos guarda su ruta y sus datos.
- Desde el primer día, todas las tablas se preparan para sincronizar:
  - identificadores **UUID**, no números autoincrementales;
  - campos `created_at` y `updated_at` en cada registro;
  - **borrado lógico** (`deleted_at`) en vez de borrar filas;
  - cambios de estructura mediante **migraciones** numeradas.
- Los campos extra se guardan como **JSON** en la propia ficha (pares nombre/valor libres).
  - *Aclaración (2026-10-04)*: al implementarlo se descartó definirlos en la categoría. Son libres por ficha y la app sugiere los nombres usados en otras cosas de la misma categoría: más flexible y sin configuración.

## Alternativas valoradas

- **IndexedDB / almacenamiento del navegador**: menos fiable en Android y peor para consultas.
- **Archivos Markdown/JSON como fuente principal**: legibles y duraderos, pero malos para consultas por fecha y relaciones. Esa legibilidad se consigue con la exportación ([0004](0004-copia-de-seguridad-desde-la-v1.md)).
- **Una tabla distinta para cada tipo de cosa**: rígido. Cada categoría nueva obligaría a programar.

## Consecuencias

- SQLite es un formato estable y abierto que durará décadas.
- Sincronizar en el futuro se podrá añadir sin rehacer los datos.
- Los campos JSON no tienen validación de la base de datos: la app es responsable de validarlos.
