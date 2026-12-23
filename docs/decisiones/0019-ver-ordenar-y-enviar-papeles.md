# 0019 · Los papeles se ven, se ordenan y se envían

- **Estado:** Aceptada
- **Fecha:** 2026-12-23

## Contexto

En las listas, todos los papeles eran el mismo icono: había que abrirlos para saber cuál era cuál. Las páginas de un documento salían en el orden en que entraron, sin poder cambiarlo. Y para mandar un papel a alguien había que abrirlo con otra app y compartirlo desde ella.

## Decisión

**La primera página, en pequeño.** De una foto, la miniatura que ya se hacía. De un PDF, su primera página, pintada con `PdfRenderer`, el lector que trae Android, en un plugin propio y pequeño (`PdfThumbPlugin.java`). De una en una y solo cuando la fila se ve en pantalla. Se guarda en la caché, no en los datos. Si el PDF tiene contraseña o está roto, se queda su icono.

**El orden, en los datos.** `core_attachments.position` (migración 5 del núcleo). Con todos a 0, el orden es el de llegada, así que lo que ya había y las copias antiguas quedan como estaban. Solo se numeran las páginas de una ficha cuando se mueve una.

**Enviar, con el menú de compartir de Android** (`@capacitor/share`, que ya estaba). Se manda una copia hecha en la caché, con un nombre que se entiende (el del documento) en vez del interno. Los originales no salen de su sitio, y esas copias se borran al arrancar cuando tienen más de un día. No hace falta internet ni permiso nuevo: el archivo se le da a la app que se elija.

## Alternativas valoradas

- **`pdf.js` para las miniaturas**: serviría también en el navegador, pero pesa más de un mega y tarda más que el lector de Android.
- **Juntar las páginas en un solo PDF al enviar**: quien lo recibe lo tendría en un archivo, pero cambia lo guardado y hay que elegir calidad. Se mandan los archivos tal cual.
- **Ordenar arrastrando**: en una lista que se desplaza, se activa sin querer, y con lector de pantalla no se puede usar. Se hace desde las opciones de cada página.

## Consecuencias

- En el navegador, los PDF siguen con su icono y «Enviar» descarga el archivo.
- Una copia hecha con esta versión lleva la columna nueva y sube la versión del núcleo a 3: para importarla hace falta esta versión o una posterior.
