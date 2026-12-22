# Estado del proyecto

Actualizado: 2026-12-22

## Encargo en curso
005-nada-se-pierde · fase: entregado

- Lo siguiente, **006 · A mano** (0.8.0): diseño y funciones, ya aprobado y sin empezar. Plan en [docs/encargos/006-a-mano/plan.md](docs/encargos/006-a-mano/plan.md).

## Hecho
- **005 · Nada se pierde** (0.7.0, en beta): copia de seguridad por trozos (hasta 4 GB), con «Guardar como» y recordatorio al mes; «Recuperar» al cerrar una hoja sin guardar; próxima ITV y kilómetros al año bien al corregir o borrar; «Ya no hace falta» en lo que vence; varios archivos compartidos a la vez; los errores se dicen. Decisión [0018](docs/decisiones/0018-la-copia-por-trozos.md). [Entrega](docs/encargos/005-nada-se-pierde/entrega.md). Vuelta atrás: etiqueta `antes-005`.
- **004 · Preparar la publicación, parte 1** (0.6.0): identificador `com.trastealabs.dosier`, actualizador desde GitHub (Ajustes › Actualizaciones), «Traer una copia» en Inicio para la mudanza, lo de casa fuera (`CLAUDE.local.md` y el cazador `src/casaFuera.test.ts`), licencia GPL-3.0 con permiso adicional, documentos públicos y Acerca de, flujos de GitHub y las guías del día de abrir. Decisión [0017](docs/decisiones/0017-publicar-en-trastea-labs.md). Vuelta atrás: etiqueta `antes-004` (del historial de antes del corte; no está en este repo).
- **Parte 2** (04/12/2026): repositorio público `TrasteaLabs/dosier` con el historial cortado, clave de firma nueva con su huella en `firma.sha256`, flujos activos, beta `v0.6.0-beta.2` y estable `v0.6.0` publicadas, ajustes de seguridad y reglas del repo puestos. Los datos de quien mantiene la app ya están en la app nueva y la de antes está desinstalada. El paquete está dado de alta en Play Console con la huella de `firma.sha256`, en revisión por Google desde el 04/12/2026.
- **003 · Vehículos a fondo y avisos** (0.5.0): historial de cada vehículo con «Apuntar», kilómetros en el tiempo, «lo siguiente» en lo que vence y avisos del móvil (apagados de serie, Ajustes › Avisos). Decisión [0016](docs/decisiones/0016-historial-y-avisos-locales.md).
- **002 · Guardar fácil** (0.4.0): alta en un toque, «Por completar», ficha por bloques, Documentos por tipo sin carpetas y personas en todo. Decisión [0015](docs/decisiones/0015-guardar-facil.md).
- **001 · Dosier en Cristal** (0.3.0).
- 0.2: módulo Documentos, escáner (ML Kit), «Compartir», buscador y copia con todo. 0.1: Hogar, Vehículos, adjuntos, buscador y copia `.zip`.

## Del usuario
- [sofá] Con la 0.7.0 en el móvil, haz la primera copia con Ajustes › Copia de seguridad › «Crear copia y guardarla» · 005 · 2026-12-22
- [sofá] ¿Funcionan en el móvil el escáner, una foto HEIC de la galería y los avisos? El emulador no los puede probar del todo · Sí / Algo falla · 005 · 2026-12-22
- [sofá] ¿Publicamos la 0.7.0 como versión estable? · Sí, tras la copia / Esperar a la 0.8.0 · recomiendo Sí, tras la copia · 005 · 2026-12-22

## Siguiente
- Después: Drive (0010) e IA (0011), ya con internet.
- Retoques menores de las entregas 001 y 002 que no entran en la 006: Deshacer desde la persona y dos Esc con hojas apiladas.
- Lo menor que dejó la 005 está en el «Para más adelante» de su entrega.
- Ideas de la revisión del 22/12/2026, sin aprobar: el próximo aviso y uno de prueba en Ajustes › Avisos, pasar de una avería resuelta a apuntar su reparación, y nombres legibles dentro del `.zip` de la copia.

## Decisiones y por qué
- Los papeles del coche y de la casa están en Documentos, enlazados a su ficha: un solo sitio donde buscar. Los manuales y facturas de las cosas se quedan como adjuntos de la cosa.
- Copia de seguridad: una copia que no trae un módulo (es anterior a él) se trata como su versión 0 y se le aplica su conversión. Los módulos pueden tener `afterRestore(tx, fromVersion)`, que debe poder repetirse sin efecto.
- La mudanza a `com.trastealabs.dosier` va por la copia, sin cambiar su formato (0017).

## Cuidado con
- Los `.zip` a medias de la copia van a la carpeta `a-medias` de la app, no a la caché, que Android vacía si falta sitio.
- La próxima ITV sigue a los apuntes con `itv_set` e `itv_before` (migración 4 de Vehículos). Lo puesto a mano no se toca.
- La copia (`personalos-backup`) no cambia de nombre ni de versión por publicar: `src/app/mudanza.test.ts` trae entera una copia de la 0.5.0.
- **Escáner y privacidad**: ML Kit trae el envío de estadísticas de Google (datatransport). La APK de entrega le quita su destino y el estado de la red en `android/app/src/release/AndroidManifest.xml`; comprobar el manifiesto final al cambiar dependencias.
- El escáner lo descarga Play Services la primera vez: en el emulador no llega; se prueba en el móvil.
- Los tipos de serie de Documentos entran en la migración que dice su `since`. Los publicados no se editan; uno nuevo va en otra migración, y `upgradeDocumentsBackup` debe añadirlo.
- Las migraciones de adjuntos no pueden perder nada, y las copias 0.1 deben seguir importándose.
- Lo de casa, nunca en el repo: va en `CLAUDE.local.md`. El cazador (`src/casaFuera.test.ts`) está en el `check`.
