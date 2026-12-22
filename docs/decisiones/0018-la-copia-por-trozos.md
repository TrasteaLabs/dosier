# 0018 · La copia de seguridad, por trozos y donde se elija

- **Estado:** Aceptada
- **Fecha:** 2026-12-22

## Contexto

La copia juntaba en memoria todos los adjuntos y después el `.zip` entero; al importar, además, la copia elegida y la de antes de importar. Con cientos de megas, Android puede cerrar la app a la mitad. Al importar se escribía encima de los archivos que ya estaban antes de saber si los datos entraban bien. Y la copia se entregaba con «Compartir», que da por hecho el trabajo en cuanto se abre otra app, aunque allí se cancele: la fecha de la última copia podía ser de una copia que no existe.

## Decisión

**El formato no cambia.** Sigue siendo `personalos-backup`, versión 1: las copias de antes se importan igual, y las nuevas las lee también la 0.6.0.

**Por trozos de 3 MB, archivo a archivo** (`src/core/zip.ts`, `src/core/files/bytes.ts`).
- Escribir: `Zip` de `fflate`, que va soltando el `.zip` según se le dan los archivos.
- Leer: por el índice que todo `.zip` lleva al final, que dice dónde está cada archivo. No se usa el `Unzip` por trozos de `fflate` porque recorre el archivo de principio a fin y, en lo guardado sin comprimir, busca unas marcas que también pueden salir dentro de una foto. De cada archivo se comprueban el tamaño y la suma de control.
- En el móvil, cada trozo se pide al plugin de archivos por posición. El servidor del WebView no sirve para esto, porque con `Range` entrega el archivo desde el principio.

**Importar no pisa nada.**
- Lo que ya está con el mismo tamaño se queda. Lo demás se escribe con un nombre temporal y se renombra ya entero. Si un archivo de aquí no cuadra con el de la copia, el de la copia entra con otro nombre.
- Los datos van después, en una sola transacción. Si algo falla, se borra lo que se había traído y todo queda como estaba. Lo que sobra se borra solo al final.

**«Guardar como» de Android** (`ACTION_CREATE_DOCUMENT`) en vez de «Compartir», con un plugin propio y pequeño (`BackupFilePlugin.java`). La fecha de la última copia se apunta solo cuando el archivo está escrito entero en su sitio; si se cancela o falla, no cuenta. Drive y Archivos salen en ese selector. Al importar una copia de fuera, la última copia pasa a ser esa.

**Recordatorio en Inicio.** Una línea neutra, sin punto cálido, si hace 30 días o más de la última copia (o de lo primero que se guardó, si no hay ninguna) y desde entonces se ha creado o cambiado algo.

**Espacio.** Las copias internas de antes de importar enseñan su tamaño y se pueden borrar. Al arrancar se quitan los temporales de más de un día y los adjuntos que ya no nombra ninguna fila, tampoco las borradas.

## Alternativas valoradas

- **Un plugin propio con `java.util.zip`**: más rápido, pero deja dos caminos (móvil y navegador) y el del móvil no se prueba en Vitest.
- **Escribir directamente en el sitio elegido, sin temporal**: ahorra espacio mientras se hace, pero obliga a elegir antes de saber si la copia sale bien.
- **Avisar de la copia con una notificación**: más insistente de lo que pidió quien mantiene la app.

## Consecuencias

- La memoria que gasta la copia ya no depende de cuántos papeles haya. El límite pasa a ser el espacio libre: mientras se hace o se importa hace falta sitio para un `.zip` temporal, y al importar, también para la copia de lo que había.
- Una copia de más de 4 GB no cabe en este tipo de `.zip`: la app lo dice y no deja un archivo a medias.
- Compartir el `.zip` por mensajería ya no se hace desde la app, sino desde Archivos, una vez guardado.
