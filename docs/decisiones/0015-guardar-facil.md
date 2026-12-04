# 0015 · Guardar fácil: alta en un toque, «Por completar», papeles sin carpetas y la ficha por bloques

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Sustituye a:** [0013](0013-carpetas-por-persona-y-de-la-casa.md)
- **Corrige a:** [0009](0009-modulo-documentos.md) y [0012](0012-secciones-enlazadas-entre-modulos.md)

## Contexto

Tras el encargo 001 (Dosier en Cristal), el usuario hizo una entrevista sobre la app antes de publicarla. Lo que más le pesa es **guardar**: los formularios largos, con muchos campos, abruman al abrirlos. Los papeles con escáner y carpetas fueron un desvío («desorden en la aplicación en general»), y la base de la app, lo que de verdad le sirve, es el inventario de sus cosas, aunque no haya un papel detrás.

Querido: que guardar cueste un toque y una foto o un nombre, y que sirva igual con poca información que con mucha; que cada apartado (casa, vehículos, documentos) tenga su formato; que haya personas en toda la app; y que Inicio abra en sus cosas, no en lo que vence. Plan completo: encargo 002 (guardar fácil).

## Decisión

**Alta en un toque.**
- Una hoja «Añadir» en el núcleo (`src/core/ui/AddSheet.tsx`). Cada módulo aporta sus `addKinds` en su `AppModule`, con un `quickSave` que guarda lo mínimo (foto, archivo o solo el nombre).
- Tipos: Cosa de casa, Vehículo y Documento. «Accesorio» solo se ofrece desde la ficha de su vehículo (`onlyWhenAsked`).
- `preset` lleva lo que la pantalla ya sabe (la habitación, la categoría, el vehículo del accesorio).
- Dos botones: «Guardar» y «Completar luego».
- «Compartir» desde otra app abre la misma hoja, y ahora acepta también texto y enlaces.

**«Por completar».**
- Columna `pending_since` en `inv_items` y en `doc_documents`. La pone solo el alta rápida sin nombre o con «Completar luego»; la quita solo «Listo»; editar la ficha no la toca. Nunca se calcula por los campos vacíos.
- Ganchos `pending` y `recent` de `AppModule`, que sustituyen a la bandeja de entrada y a los ganchos `inbox` y `shareDestinations`.

**Documentos sin carpetas.**
- La tabla `doc_folders` y la columna `folder_id` se conservan (nada se borra), pero ya no se enseñan. Desaparecen las pantallas de carpeta y «Carpetas de documentos» de Ajustes.
- La migración 4 de Documentos da a cada documento sin persona la de su carpeta (si la carpeta no está archivada ni borrada) y marca «por completar» los que estaban en la bandeja (`pending_since = created_at`). Las copias antiguas (0.1, 0.2 y 0.3) se convierten igual al importarlas (versión 3 de la copia de Documentos).
- Caso dudoso, dejado como está: los documentos de carpetas archivadas no heredan su persona.
- Documentos se ordena por tipo, con filtro por persona.

**Persona en las cosas.** `inv_items.person_id` (migración 2 de inventario), opcional; vale también para vehículos. Personas es del núcleo y se gestiona desde Ajustes para toda la app.

**Enlaces web.** Tabla del núcleo `core_web_links` (migración 4 del núcleo): varios por ficha, con título, y dueño `módulo:tipo:id`. Se incluye en la copia. Se abren con el navegador del móvil; la app no usa internet.

**La ficha por bloques.**
- Arriba, la foto y el nombre; debajo, la placa de datos (marca, modelo, número de serie). Lo demás son bloques que solo existen si tienen algo, y «Añadir dato» ofrece los que faltan.
- Cada bloque se edita en una hoja pequeña (`src/core/ui/editSheets.tsx`, `src/modules/inventory/ui/blocks.tsx`).
- Desaparecen los formularios largos (de cosa, vehículo y documento).

**«Papeles».** Un solo bloque que junta los adjuntos de la ficha y los documentos vinculados, mediante el gancho nuevo `papers` de `AppModule` (`PapersProvider`). Sustituye a `LinkedSection` y `LinkedSections` de la 0012. Se ve lo mismo desde los dos lados: en el documento aparece «Vinculado a».

**Lo guardado fuera de la base**, solo en el móvil y fuera de la copia:
- en `localStorage`: «lo último abierto» de Inicio, la vista elegida en Casa (habitación, categoría o A–Z; cuadrícula o lista; persona) y la persona elegida en Documentos;
- en la caché del navegador: las miniaturas de 384 px.

**Nombres.** «Hogar» pasa a «Casa» y «Estancias» a «Habitaciones» en pantalla; el identificador `home` y las rutas `/hogar` no cambian.

## Alternativas valoradas

- **Decidir «por completar» por campos vacíos**: el usuario lo rechazó; alguien puede guardar algo con poca información y darlo por bueno.
- **Una captura sin clasificar que se convierte después en cosa o documento**: obliga a mover archivos entre módulos, y elegir qué es cuesta un toque.
- **Fundir adjuntos y documentos en una sola cosa**: demasiada migración para lo que aporta ahora.

## Consecuencias

- Guardar algo cuesta un toque y una foto o un nombre. Los datos llegan después, cuando el usuario quiera, y solo se ven los que hay.
- Las carpetas dejan de verse, pero su tabla y sus filas siguen en la base y en la copia. Si algún día se quiere recuperarlas, no se ha perdido nada.
- Las copias de seguridad suben de versión en el núcleo, el inventario y Documentos; las copias 0.1, 0.2 y 0.3 se siguen importando y acaban en el orden nuevo. Restaurar dos veces da lo mismo.
- El núcleo sigue sin depender de los módulos: «Añadir», «Por completar» y «Papeles» pasan por los ganchos de `AppModule` (`addKinds`, `pending`, `recent`, `papers`).
- Un enlace compartido se guarda como enlace web de una ficha, no como documento.
- Queda fuera, para después: el historial del vehículo y los avisos del móvil (encargo 003), publicar (encargo 004), la IA que rellena sola y Drive, y convertir adjuntos en documentos o al revés.
