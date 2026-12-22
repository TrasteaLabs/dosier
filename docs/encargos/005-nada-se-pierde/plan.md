# 005 · Nada se pierde (0.7.0)

Aprobado: 2026-12-22 · Uso semanal al empezar: 21 %

## Qué se quiere y por qué
Se ha revisado la app entera, código y pantallas, para mejorarla. La base es buena, pero han salido fallos que pueden perder datos o enseñarlos mal. Este encargo los arregla. El siguiente, [006](../006-a-mano/plan.md), mejora el diseño y añade funciones sobre esta base.

Al terminar, quien usa la app puede fiarse de ella. La copia de seguridad funciona con cientos de megas, se guarda donde se elija y la app avisa si hace un mes de la última. Cerrar una hoja sin querer no tira lo escrito ni lo escaneado. Las fechas y los kilómetros del vehículo salen bien. Lo ya renovado deja de reclamar atención. Y cuando algo falla, la app lo dice.

## Qué no entra
- El diseño de las pantallas y las funciones nuevas del 006 (enviar un papel, miniaturas de PDF, «Ya no están», «Lo siguiente» en la ficha, buscador ampliado).
- Una pantalla de «Borrado hace poco»: se ofreció y quien mantiene la app no la quiso. Solo se amplían los «Deshacer» que faltan.
- Drive, IA y módulos nuevos.
- Cambiar el nombre, el formato o la versión de `personalos-backup`.

## Cómo se hace
Las rutas cuelgan de `src/`. Lo marcado «(sospecha)» se comprueba antes de tocarlo; lo demás está leído en el código y, donde se dice «probado», reproducido.

### 1. Los errores se ven
Hoy no hay ningún `isError` ni `onError` en `src/`. Si falla una lectura, la ficha dice «ya no existe» (`modules/inventory/ui/ItemDetailScreen.tsx:134`, `modules/vehicles/VehicleDetailScreen.tsx:151`, `modules/documents/ui/DocumentDetailScreen.tsx:93`), Buscar dice «Sin resultados» y Casa se queda en blanco. Muchos guardados fallan en silencio (`core/ui/editSheets.tsx:94` y `187`, `modules/inventory/ui/blocks.tsx:174`, `app/screens/PeopleSettingsScreen.tsx:100`).
- Lecturas: `throwOnError` en el `QueryClient` (`app/App.tsx`), que ya acaba en `ErrorScreen` dentro de la app. «Ya no existe» queda solo para lo que de verdad no está.
- Escrituras: aviso común desde `useDbMutation` (`core/services.tsx`) o el `MutationCache`, sin repetirlo donde la pantalla ya dice el suyo.
- Si la base no abre (`app/App.tsx:34`), un botón «Volver a intentarlo».
- Los avisos de abajo quedan inertes con una hoja abierta, y un lector de pantalla no los lee. `core/ui/layers.ts:8` promete `data-layer-keep`, pero nadie lo usa: se arregla aquí.

### 2. La copia de seguridad
Hoy `createBackup` junta todos los adjuntos y luego el zip en memoria, y la importación suma la copia elegida y la de antes de importar (`core/backup.ts:63-94` y `127-132`, `app/screens/useBackupImport.tsx:43-50`). Con muchos archivos, el WebView puede morir.
- **Por trozos**, archivo a archivo. Enfoque recomendado: el zip y unzip por trozos de `fflate` (`Zip`, `ZipPassThrough`, `Unzip`) sobre `core/files/nativeIo.ts`, porque deja un solo camino que se prueba en Vitest. Si medido en el emulador no basta, un plugin propio con `java.util.zip`. Los archivos que se importan van a disco según salen, no a memoria. Mientras se lee la copia elegida, la pantalla lo dice.
- **Sin pisar lo que hay**: `restoreBackup` reescribe encima los archivos existentes antes de la transacción (`core/backup.ts:165`). Los que ya están con el mismo tamaño se saltan; el resto se escribe con un nombre temporal y se renombra al acabar. Si algo falla, lo de antes queda intacto y se limpia lo temporal.
- **«Guardar como» de Android** (`ACTION_CREATE_DOCUMENT`) en vez del menú Compartir. Hoy se da por hecha con abrir otra app, aunque allí se cancele. La fecha de la última copia se apunta solo cuando el archivo está escrito entero. Drive y Archivos salen en ese selector.
- La fecha de la última copia, en hora local (`BackupScreen.tsx:59`, `SettingsScreen.tsx:68`, `useBackupImport.tsx:83` usan `slice(0, 10)` de una marca UTC). Tras importar, la última copia pasa a ser la importada.
- **Recordatorio en Inicio**: una línea neutra, sin punto cálido, que abre Ajustes › Copia de seguridad. Sale si hace 30 días o más de la última copia (o de lo primero guardado, si nunca se hizo) y además hay algo creado o cambiado desde entonces. Es lo que eligió quien mantiene la app.
- **Espacio**: las copias internas de antes de importar enseñan su tamaño y se pueden borrar. Al arrancar, en segundo plano, se limpian los temporales de más de un día (`exports/`, `shared/`, escaneos) y los archivos que ya no referencia ninguna fila, tampoco las borradas. Nunca durante un alta o una importación.
- Decisión nueva `0018` con lo elegido.

### 3. Cerrar no es perder
- `core/ui/Sheet.tsx` se cierra al tocar el velo, con atrás o bajándola, y lo escrito o escaneado se pierde (`core/ui/AddSheet.tsx:87-104`, `core/ui/editSheets.tsx:56`, `modules/vehicles/EventSheet.tsx:86`). Si había algo sin guardar, sale un aviso abajo con «Recuperar», que reabre la hoja tal como estaba. Sin diálogos de confirmación (DESIGN.md).
- «Deshacer» donde falta: quitar una página o un papel (`modules/documents/ui/PagesSection.tsx:76`, `core/ui/AttachmentsSection.tsx:149`), y borrar una habitación, una categoría o un tipo propio. Hoy borrar una categoría o habitación deja sin ella a sus cosas (`modules/inventory/repo.ts:229` y `294`) y no se puede reconstruir: la cosa conserva la referencia y la pantalla trata lo borrado como «Sin categoría». `modules/inventory/repo.test.ts:66` fija lo de ahora. El texto de `TypesSettingsScreen.tsx:63` promete algo que no pasa: se corrige.
- Un dato propio con valor y sin nombre desaparece al guardar (probado; `modules/inventory/repo.ts:147`, `blocks.tsx:174`): la hoja marca lo que falta y no se cierra.

### 4. Vehículos con las cuentas bien
Todo en `modules/vehicles/`; los tres primeros, probados.
- **ITV**: apuntar una pasada antigua cambia la próxima, y borrar el apunte no la devuelve (`events.ts:222`, `EventSheet.tsx:97`). La próxima solo se propone si la ITV apuntada es la más reciente. Al borrar ese apunte vuelve la que había, y al deshacer el borrado, la otra. Una fecha cambiada a mano después no se toca.
- **Kilómetros del año**: `yearSummary` (`events.ts:315`) resta la última lectura anterior aunque sea de hace tres años. Si no hay una lectura cercana al 1 de enero (30 días), se cuenta desde la primera del año y el texto dice desde cuándo. Nunca negativo.
- **Vehículo sin nombre**: sale en blanco en «Lo que vence» y en los avisos (`module.tsx:192` y `200`, `events.ts:292`). Se usa `displayName` o marca y modelo.
- **Coche o moto** al añadir: hoy todo nace como coche (`module.tsx:153`) y las motos tienen otra regla de ITV. Un toque en la hoja «Añadir», con el coche ya elegido.
- Si algo toca por fecha y por kilómetros, manda lo más urgente (`events.ts:296`). Cambiar la matriculación actualiza el año si coincidía con el anterior. «Queda 1 día», «vence hoy» y no «quedan 1 día» o «quedan 0 días» (`ItemDetailScreen.tsx:63`).

### 5. Lo que vence y los avisos
- **«Ya está renovado»**: un documento, una ITV o un seguro vencidos se quedan para siempre en la lista (`modules/documents/repo.ts:574`). En cada vencido, una hoja con «Poner la fecha nueva» (abre su ficha con la hoja de la fecha) y «Ya no hace falta». Lo segundo se guarda en `core_settings` por clave y fecha, así que entra en la copia, no exige migración y una fecha nueva vuelve a avisar. El filtro va en `collectUpcoming` (`core/reminders.ts`), y `useUpcoming` de `HomeScreen.tsx` pasa a usarlo para que Inicio, la lista y los avisos digan lo mismo.
- **Hoy es hoy**: un `useToday()` que cambia al volver a la app y a medianoche. Hoy Inicio se queda en ayer (`HomeScreen.tsx:35`).
- **Atrás en Inicio** minimiza (`minimizeApp`) en vez de cerrar (`app/AppShell.tsx:45`): si se cierra antes de 1,5 s, el aviso no se reprograma.
- **Aviso con el móvil apagado a las 10** (sospecha: el plugin lo da por salido al arrancar): si se confirma, sale ese mismo día.
- Al encender los avisos, si algo ya vence en menos días que la antelación elegida, un primer aviso lo cuenta.

### 6. Lo que entra en la app
- `ShareTargetPlugin.java` copia en el hilo principal y calla los fallos: pasa a segundo plano, y la app dice cuántos no llegaron. Reintentar no duplica (`app/screens/ShareScreen.tsx:48`, en transacción).
- Fotos HEIC (sospecha: el WebView no las pinta): se convierten a JPEG al recibirlas.
- Si el escáner aún no está listo, un mensaje propio («Google está preparando el escáner. Prueba en un minuto o haz una foto.») y no «No se pudo abrir el archivo» (`AddSheet.tsx:120`).
- El título de lo capturado se pierde en `fromPicked` (`AddSheet.tsx:59`), así que las páginas se llaman «Escaneo 1733…»: se pasa `defaultTitle`. Lo compartido sin escribir nombre toma el del archivo, sin la extensión.
- Un envío repetido tras matar Android la app (sospecha): no se guarda dos veces.

## Bloques
Construcción: Opus, esfuerzo alto. Una sesión.

1. **Los errores se ven** · normal · apartado 1
2. **La copia de seguridad** · normal · apartado 2
3. **Cerrar no es perder** · normal · apartado 3
4. **Vehículos con las cuentas bien** · normal · apartado 4
5. **Lo que vence y los avisos** · normal · apartado 5
6. **Lo que entra en la app** · normal · apartado 6
7. **Dependencias, versión y documentos** · rutinario · `npm audit fix` sin saltos de versión mayor (GitHub avisa de 42 fallos; `npm audit` da 17, y en la app solo `react-router`, por funciones de servidor que Dosier no usa; el resto son herramientas), el manifiesto final sin permisos nuevos, `package.json` a 0.7.0, `VISION.md` (fila de la hoja de ruta), `DESIGN.md` (recordatorio, «Recuperar», «Ya está renovado») y el índice de decisiones

## Cómo se comprueba
- `check` en verde. Tests primero en los bloques 2 y 4.
- Tests nuevos: ida y vuelta de la copia por trozos con archivos vacíos, pequeños y mayores que un trozo; una importación que falla a mitad y deja todo como estaba; `src/app/mudanza.test.ts` y las copias 0.1 a 0.5 siguen pasando; la regla del recordatorio (nunca, 29 y 30 días, sin cambios); ITV antigua, borrar y deshacer; kilómetros del año con lecturas lejanas, una sola y decrecientes; «Ya no hace falta» y fecha nueva después; vencido, hoy, mañana y bisiesto.
- En el emulador, encima de la 0.6.0 instalada con datos inventados: no se pierde nada al actualizar. Copia e importación con unos 300 MB de adjuntos inventados, mirando la memoria; cancelar el «Guardar como» no cuenta como copia; importar sin espacio deja los datos como estaban. Compartir diez archivos a la vez. Cerrar «Añadir» con dos fotos y recuperarlas.
- En el navegador: un fallo forzado de lectura y otro de escritura se ven y se leen con la hoja abierta.

## Ayudas externas
Ninguna.

## Trampas
- **Los datos son sagrados.** Las migraciones solo se añaden; en principio este encargo no necesita ninguna. Si el bloque 4 necesita recordar la ITV anterior y no se puede deducir del historial, una columna nueva con su migración y su versión de copia.
- Datos de prueba: `SEED=1 SEED_OUT=<carpeta temporal>/inventados.zip npx vitest run src/dev/datos-inventados.seed.ts`. En desarrollo, `window.__dosier` da `db` y `files`. No se lee ningún otro `*.seed.ts` ni la carpeta `entregas/`.
- Dentro de `db.transaction` del navegador, una lectura por fuera puede bloquearse: usar siempre `tx`.
- Leer un archivo por trozos con `fetch(convertFileSrc())` puede traerlo entero igualmente (sospecha): se mide antes de elegir.
- El repo es público y cada cambio de la app en `main` publica una beta: un solo merge, al final. El cazador `src/casaFuera.test.ts` también lee este plan y la entrega.
- El panel del navegador, oculto, no anima las hojas: usar `mirar.mjs` de Becario.
- El emulador no trae el escáner de Google: su mensaje se prueba ahí, y el escaneo en sí, en el móvil.

## Del usuario
- Nada para construir. Después de la entrega, decidir si la 0.7.0 pasa a estable y hacer la primera copia con «Guardar como» en su móvil.
