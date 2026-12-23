# Estado del proyecto

Actualizado: 2026-12-23

## Encargo en curso
010-el-plano-vivo · fase: entregado

## Hecho
- **010 · El plano vivo** (0.12.0, en beta): muebles y cosas guardadas en el plano, que se arrastran a su sitio, se giran y se miden; de la ficha de una cosa al plano y al revés; van en la copia y en el fichero del plano. Decisión [0023](docs/decisiones/0023-muebles-y-cosas-en-el-plano.md). [Entrega](docs/encargos/010-el-plano-vivo/entrega.md). Vuelta atrás: etiqueta `antes-010`.
- **009 · La casa en 3D** (0.11.0, en beta): «Ver en 3D» en el plano levanta una maqueta sin techo, por plantas o entera, que se gira con el dedo; al tocar una estancia salen sus medidas. No guarda nada nuevo. Arregla que tocar una estancia en el dibujo del plano no abriera su hoja. Decisión [0022](docs/decisiones/0022-la-casa-en-3d.md). [Entrega](docs/encargos/009-la-casa-en-3d/entrega.md). Vuelta atrás: etiqueta `antes-009`.
- **008 · El plano de la casa** (0.10.0, en beta): plano por plantas en Casa, midiendo y juntando con toques o trayendo un fichero; de dónde sale cada medida y «Por comprobar»; receta para hacerlo en el ordenador en `docs/plano/`. Decisión [0021](docs/decisiones/0021-el-plano-de-la-casa.md). [Entrega](docs/encargos/008-el-plano/entrega.md). Vuelta atrás: etiqueta `antes-008`.
- **007 · El seguro** (0.9.0, en beta): bloque «Seguro» año a año en cada vehículo, con «Renovar», su papel y los años anteriores; el próximo aviso y uno de prueba en Ajustes › Avisos; de avería a reparación; iconos y textos enteros con la letra grande. El gasto de cada año del historial cuenta el seguro (arreglo 1; vuelta atrás: `antes-007-arreglo-1`). Decisión [0020](docs/decisiones/0020-el-seguro-ano-a-ano.md). [Entrega](docs/encargos/007-el-seguro/entrega.md). Vuelta atrás: etiqueta `antes-007`.
- **006 · A mano** (0.8.0): Inicio nombra lo primero que vence, «Lo siguiente» en el vehículo, papeles con su primera página que se ordenan y se envían, varias fotos de golpe, buscador que mira en todo y dice dónde, habitaciones y categorías que se abren y «Ya no están». Decisión [0019](docs/decisiones/0019-ver-ordenar-y-enviar-papeles.md). [Entrega](docs/encargos/006-a-mano/entrega.md). Vuelta atrás: etiqueta `antes-006`.
- **005 · Nada se pierde** (0.7.0): copia de seguridad por trozos (hasta 4 GB), con «Guardar como» y recordatorio al mes; «Recuperar» al cerrar una hoja sin guardar; próxima ITV y kilómetros al año bien al corregir o borrar; «Ya no hace falta» en lo que vence; varios archivos compartidos a la vez; los errores se dicen. Decisión [0018](docs/decisiones/0018-la-copia-por-trozos.md). [Entrega](docs/encargos/005-nada-se-pierde/entrega.md). Vuelta atrás: etiqueta `antes-005`.
- **004 · Preparar la publicación, parte 1** (0.6.0): identificador `com.trastealabs.dosier`, actualizador desde GitHub (Ajustes › Actualizaciones), «Traer una copia» en Inicio para la mudanza, lo de casa fuera (`CLAUDE.local.md` y el cazador `src/casaFuera.test.ts`), licencia GPL-3.0 con permiso adicional, documentos públicos y Acerca de, flujos de GitHub y las guías del día de abrir. Decisión [0017](docs/decisiones/0017-publicar-en-trastea-labs.md). Vuelta atrás: etiqueta `antes-004` (del historial de antes del corte; no está en este repo).
- **Parte 2** (04/12/2026): repositorio público `TrasteaLabs/dosier` con el historial cortado, clave de firma nueva con su huella en `firma.sha256`, flujos activos, beta `v0.6.0-beta.2` y estable `v0.6.0` publicadas, ajustes de seguridad y reglas del repo puestos. Los datos de quien mantiene la app ya están en la app nueva y la de antes está desinstalada. El paquete está dado de alta en Play Console con la huella de `firma.sha256`, en revisión por Google desde el 04/12/2026.
- **003 · Vehículos a fondo y avisos** (0.5.0): historial de cada vehículo con «Apuntar», kilómetros en el tiempo, «lo siguiente» en lo que vence y avisos del móvil (apagados de serie, Ajustes › Avisos). Decisión [0016](docs/decisiones/0016-historial-y-avisos-locales.md).
- **002 · Guardar fácil** (0.4.0): alta en un toque, «Por completar», ficha por bloques, Documentos por tipo sin carpetas y personas en todo. Decisión [0015](docs/decisiones/0015-guardar-facil.md).
- **001 · Dosier en Cristal** (0.3.0).
- 0.2: módulo Documentos, escáner (ML Kit), «Compartir», buscador y copia con todo. 0.1: Hogar, Vehículos, adjuntos, buscador y copia `.zip`.

## Del usuario
- [sofá] ¿Has hecho ya la primera copia, en Ajustes › Copia de seguridad › «Crear copia y guardarla»? · Hecha / Algo falla · recomiendo hacerla antes de actualizar · 005 · 2026-12-22
- [sofá] ¿Va bien el seguro en el móvil? Da de alta el de un vehículo, renuévalo con su papel y envía el aviso de prueba en Ajustes › Avisos · Sí / Algo falla · 007 · 2026-12-23
- [sofá] ¿Funcionan en el móvil el escáner, una foto HEIC de la galería, los avisos de cada día y enviar un papel por mensajería? El emulador no los puede probar del todo · Sí / Algo falla · 006 · 2026-12-23
- [sofá] ¿Publicamos la 0.12.0 como versión estable? Lleva también lo de la 0.7.0 a la 0.11.0 · Sí, tras la copia y unos días de uso / Esperar · recomiendo Sí, tras la copia y unos días de uso · 010 · 2026-12-23
- [sofá] ¿Rehacemos las capturas de Dosier en la web de Trastea Labs? Las de ahora son de antes de la 0.8.0 · Sí, al publicar la estable / Dejarlas · recomiendo Sí, al publicar la estable · 006 · 2026-12-23
- [sofá] ¿Te basta con colocar las estancias a toques? Mide y coloca dos o tres en Casa › Plano de la casa · Me basta / Prefiero arrastrarlas / Algo falla · recomiendo probarlo con tres antes de decidir · 008 · 2026-12-23
- [pc] ¿Hacemos el plano de tu casa en el ordenador con la receta, a partir de tus medidas? · Sí, dicto las medidas / Lo hago en el móvil / No · recomiendo Sí, dicto las medidas · 008 · 2026-12-23
- [sofá] ¿Se mueve con soltura y se entiende la casa en 3D? Con alguna estancia colocada, Casa › Plano de la casa › Ver en 3D, y gírala con el dedo · Sí / Va a tirones / No se entiende · 009 · 2026-12-23
- [sofá] ¿Va bien arrastrar con el dedo en el plano? Coloca los muebles de una habitación y marca dos o tres cosas, en Casa › Plano de la casa › una estancia › «Añadir aquí» · Sí / Se resiste / Algo falla · recomiendo probarlo con una habitación · 010 · 2026-12-23

## Siguiente
- El 011, los muebles en el 3D, ya aprobado ([plan](docs/encargos/011-los-muebles-en-3d/plan.md)).
- Después: Drive (0010) e IA (0011), ya con internet.
- Retoques menores de las entregas 001 y 002 sin hacer: Deshacer desde la persona y dos Esc con hojas apiladas.
- Lo menor que dejaron la 005, la 006, la 007, la 008, la 009 y la 010 está en el «Para más adelante» de sus entregas.
- Idea de la revisión del 22/12/2026, sin aprobar: nombres legibles dentro del `.zip` de la copia.

## Decisiones y por qué
- Los papeles del coche y de la casa están en Documentos, enlazados a su ficha: un solo sitio donde buscar. Los manuales y facturas de las cosas se quedan como adjuntos de la cosa.
- Copia de seguridad: una copia que no trae un módulo (es anterior a él) se trata como su versión 0 y se le aplica su conversión. Los módulos pueden tener `afterRestore(tx, fromVersion)`, que debe poder repetirse sin efecto.
- La mudanza a `com.trastealabs.dosier` va por la copia, sin cambiar su formato (0017).

## Cuidado con
- El plano se corrige solo con `resizeShape` (`geometry.ts`) y sus paredes salen solo de `walls.ts`. Al tocar el empuje, probar a corregir varias estancias seguidas y en distinto orden.
- La casa en 3D sale de `model3d.ts`, sin three, y solo `home/plan/three/` lo importa. Al tocar las paredes, pasar sus casas al azar.
- Lo que se abre al tocar un dibujo va con `click`, no al levantar el dedo: en Android el clic llega después y cierra la hoja recién abierta.
- Las migraciones 1 y 2 de Casa ya están publicadas en beta: no se editan. Lo que falte va en la 3, con su versión de copia.
- Una cosa guardada puede tener varias filas en `home_plan_things`, una por cada plano en que estuvo. Se ve la última tocada (`loadThings`). Al tocar traer, quitar o recuperar plantas, pasar los tests de `repo.test.ts` y probar secuencias al azar.
- El orden de los papeles es `core_attachments.position` (migración 5 del núcleo). A 0, el de llegada. Al montar bases antiguas en tests, `addOldAttachment`.
- Cada versión necesita su `docs/novedades/X.Y.Z.md`: el `check` lo exige y las notas de GitHub salen de ahí.
- Los `.zip` a medias de la copia van a la carpeta `a-medias` de la app, no a la caché, que Android vacía si falta sitio.
- La próxima ITV sigue a los apuntes con `itv_set` e `itv_before` (migración 4 de Vehículos). Lo puesto a mano no se toca.
- `insurance_until` sigue al periodo de seguro vigente (`veh_insurance_terms`, migración 5 de Vehículos, versión 4 de su copia). Solo se escribe desde `insurance.ts`.
- Lo gastado cada año se suma solo en `yearCosts.ts` (Vehículos): el resumen y la lista del historial leen de ahí.
- La copia (`personalos-backup`) no cambia de nombre ni de versión por publicar: `src/app/mudanza.test.ts` trae entera una copia de la 0.5.0.
- **Escáner y privacidad**: ML Kit trae el envío de estadísticas de Google (datatransport). La APK de entrega le quita su destino y el estado de la red en `android/app/src/release/AndroidManifest.xml`; comprobar el manifiesto final al cambiar dependencias.
- El escáner lo descarga Play Services la primera vez: en el emulador no llega; se prueba en el móvil.
- Los tipos de serie de Documentos entran en la migración que dice su `since`. Los publicados no se editan; uno nuevo va en otra migración, y `upgradeDocumentsBackup` debe añadirlo.
- Las migraciones de adjuntos no pueden perder nada, y las copias 0.1 deben seguir importándose.
- Lo de casa, nunca en el repo: va en `CLAUDE.local.md`. El cazador (`src/casaFuera.test.ts`) está en el `check`.
