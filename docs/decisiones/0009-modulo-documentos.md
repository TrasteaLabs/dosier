# 0009 · Módulo Documentos: el espejo de las carpetas de casa

- **Estado:** Aceptada
- **Fecha:** 2026-10-29
- **Corregida por:** [0015](0015-guardar-facil.md). Los documentos ya no van en carpetas ni hay bandeja de entrada: se ordenan por tipo, con filtro por persona, y lo pendiente se marca «por completar». Siguen en pie el módulo, las páginas como adjuntos, el escáner, los enlaces y las personas en el núcleo.

## Contexto

En casa hay muchos papeles y se van a ordenar en carpetas físicas: Sanidad · Leo, Sanidad · Íñigo, Sanidad · Nora, Casa, Coches, Importantes… Hoy los papeles de la app están repartidos: los del coche son adjuntos de cada vehículo, y los de la vivienda, adjuntos de Mi casa. No hay sitio para los médicos ni para los documentos personales, y para encontrar un papel hay que saber de qué ficha cuelga.

## Decisión

Se crea un módulo **Documentos** (`src/modules/documents/`) que es el lugar único de los papeles:

- **Carpetas** definidas por el usuario, que se corresponden con las carpetas físicas. Cada carpeta puede ir asociada a una persona de casa. Al archivar un documento, la app dice en qué carpeta física guardarlo.
- **Documento**: título, carpeta, tipo, persona, fecha del documento, fecha de caducidad (opcional, alimenta Próximamente), emisor, notas, datos clave libres (nº de póliza, médico, importe…) y sus páginas, que son adjuntos del núcleo (PDF o fotos).
- **Bandeja de entrada**: lo escaneado o compartido desde otra app que todavía no se ha archivado. Meter un papel no obliga a clasificarlo en el momento.
- **Escaneo** con el escáner de documentos de Google (ML Kit), que recorta, endereza y junta varias páginas en un PDF sin conexión.
- **Enlaces**: un documento se enlaza a lo que corresponda (el seguro al coche, las escrituras a Mi casa) con los enlaces del núcleo. Las fichas de Vehículos y de Mi casa muestran sus documentos enlazados y permiten crear uno nuevo desde ahí.
- **Personas de casa** pasa a ser un servicio del **núcleo** (nombre y color), porque lo usarán Documentos y módulos futuros. El núcleo sigue sin depender de ningún módulo.

Qué se queda fuera de Documentos: los **manuales, facturas y garantías de las cosas** siguen siendo adjuntos de cada cosa del inventario.

**Migración**: los documentos que ya hay en Vehículos y en Mi casa pasan a Documentos. Como los adjuntos son del núcleo (`core_attachments`), la migración no lee tablas de otros módulos: crea el documento, le reasigna el adjunto y crea el enlace a la ficha de origen. No se borra nada, y las copias antiguas se siguen pudiendo importar: al importarlas se aplica la misma conversión.

## Alternativas valoradas

- **Cada papel en su ficha y Documentos solo para lo demás**: menos cambios, pero los papeles se buscan en dos sitios y la app deja de ser el espejo de las carpetas.
- **También las facturas de las cosas en Documentos**: más uniforme, pero el manual o la factura del horno se buscan desde el horno, no desde una carpeta.
- **Ampliar el módulo de inventario**: un documento no es una cosa que tengo. Forzarlo en la ficha base de [0006](0006-ficha-base-comun-y-modulos.md) mezclaría conceptos.

## Consecuencias

- Hay un único sitio para responder «¿dónde está tal papel?», en la app y en la estantería.
- Vehículos y Mi casa pierden su lista propia de documentos, que pasa a ser la lista de documentos enlazados. Hay que cuidar que en la ficha se siga viendo igual de rápido.
- El formato de la copia de seguridad añade el módulo `documents` y la conversión de las copias antiguas.
- La IA ([0011](0011-ia-con-gemini.md)) tendrá un destino claro: proponer la carpeta, el tipo y los datos de cada documento.
