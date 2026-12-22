# 006 · A mano (0.8.0)

Aprobado: 2026-12-22 · Uso semanal al empezar: 28 %

Va después del [005](../005-nada-se-pierde/plan.md) y sobre su `main`: usa sus piezas (errores comunes, «Recuperar», `useToday`, `collectUpcoming` con lo descartado, la copia por trozos). Los números de línea son de antes del 005.

## Qué se quiere y por qué
La app guarda bien, pero cuesta sacarle lo que sabe. Al revisarla con una casa inventada, Inicio decía «7 cosas vencen hasta el 15 mar» cuando un documento caducaba al día siguiente. La ficha del coche no contaba el cambio de aceite que tocaba en 600 km. Un papel escaneado era un icono, y no había forma de mandárselo a nadie.

Al terminar, lo que importa se ve sin buscarlo y lo guardado se usa: Inicio nombra lo primero que vence, el coche dice qué le toca, los papeles se reconocen por su primera página y se envían con su nombre, el buscador encuentra todo lo que promete y las pantallas se parecen entre sí.

## Qué no entra
- Una pantalla de «Borrado hace poco»: no la quiso quien mantiene la app.
- Lo que vence como protagonista de Inicio: sigue siendo una línea discreta.
- Una sección de garantías, casa por plantas, gráficas de gasto, carpetas de documentos.
- Drive, IA, módulos nuevos e ilustraciones de vehículos.
- Cambiar los tokens, la escena o la letra: el lenguaje es Cristal y se queda.

## Cómo se hace
Las rutas cuelgan de `src/`.

### 1. Inicio y «Lo que vence»
- La línea nombra lo más próximo: «Documento de identidad, vence mañana», y debajo «y 6 más». Con uno solo, sin segunda línea; si hay vencidos, van primero («venció el 3 dic»). Lo que toca por kilómetros entra si ya toca. Texto y casos en `app/home/hero.ts` (`dueLine`) con sus tests.
- «Lo que vence»: cada fila dice primero qué vence y después de qué es («Cambio de aceite» · «Coche · faltan 600 km»), porque hoy hay tres filas tituladas «Coche». En grupos con título, y solo los que tengan algo: Vencido, Este mes, Más adelante. Lo que toca por kilómetros no va por delante de lo que vence antes, salvo que ya haya tocado. El año, si no es el actual.
- Si los avisos del móvil están apagados, al final de esa lista, una línea «Avisos apagados · Encender».
- «Lo último»: los papeles y lo que no tiene foto no ocupan un cuadrado vacío de media pantalla. Con foto, la tarjeta de siempre; sin ella, una fila compacta. Usa el icono de la categoría (hoy una cosa abierta sale con una caja genérica). Se refresca al volver de una ficha (`core/ui/entries.tsx:84` no invalida `['recent']`).
- La primera pantalla habla de «una versión anterior», que a alguien nuevo no le dice nada: pasa a «¿Tienes una copia de Dosier?».

### 2. La ficha del vehículo y la de la cosa
- **«Lo siguiente»** en el vehículo, junto a ITV y seguro: lo que toca según su historial (`nextDate`, `nextKm`), lo más urgente primero, con su enlace al apunte. Hoy solo está dentro de cada apunte. Tocar un aviso o una fila de «Lo que vence» lleva a una ficha que lo enseña.
- La cifra de kilómetros se toca para corregir la última lectura.
- El botón flotante no tapa el coste de las filas ni el último bloque.
- Garantía: atajos «2 años» y «3 años» desde la fecha de compra, como prometía `docs/MVP.md:50`. Seguro: «Un año más».
- Mantener pulsado un dato propio lo copia, como en la placa.
- «Mi casa» (`modules/home/DwellingScreen.tsx`) usa las mismas piezas que las demás fichas: placa, edición en hoja y un solo «Añadir papel» (hoy sale dos veces).

### 3. Los papeles se ven
- **Miniatura de la primera página** del PDF en la lista de Documentos, en la ficha y en «Papeles». Plugin propio y pequeño con `PdfRenderer`, a 384 px y con la misma caché que las fotos (`core/ui/thumbnails.ts`); si no se puede (PDF con contraseña o roto), el icono de hoy. En el navegador, el icono. Se generan de una en una y solo lo que se ve. Decisión `0019`.
- Tocar una página la abre: el PDF, con el visor del móvil; la foto, dentro de la app y con zoom. Hoy sale un diálogo que solo dice el tamaño (`modules/documents/ui/PagesSection.tsx:107`). Quitar, renombrar y ordenar pasan a las opciones de la fila.
- Documentos sigue por tipo y con filtro de personas, pero más compacto: la fila no repite el tipo que ya dice el título de su sección.

### 4. Enviar y añadir varios
- **«Enviar»** en el documento y en cada papel de cualquier ficha: abre Compartir de Android con una copia temporal de nombre legible («Seguro del hogar.pdf», sin caracteres que rompan). Con varias páginas, se envían todas o la elegida.
- Elegir varias fotos o archivos de una vez al añadir y en «Papeles» (`core/ui/pickers.ts:35` y `53`).
- Al llegar algo por «Compartir», «Añadirlo a algo que ya tienes» está dentro de la hoja y no tapado por ella (`app/screens/ShareScreen.tsx:106`).

### 5. El buscador cumple
- Busca también en los datos propios y el historial de los vehículos, el vendedor, la persona de cada cosa y el nombre de los papeles (`modules/vehicles/module.tsx:96`, `core/ui/entries.tsx`, `core_attachments`). Matrícula, número de serie y póliza se encuentran con o sin espacios y guiones.
- Cuando lo encontrado no está en el título, la fila dice dónde («Nº de póliza: …»).
- Al volver de una ficha, los resultados siguen en su sitio: hoy la pantalla reemplaza su propia dirección al montarse (`app/screens/SearchScreen.tsx:26`). Las pestañas también recuerdan su posición.
- Mientras se escribe se mantienen los resultados anteriores. Si hay más de 50, se dice.

### 6. Casa y «Ya no están»
- El título de una habitación o categoría abre su pantalla completa (`PlaceScreen` existe, con su `locationPath`, y ninguna pantalla enlaza a ella).
- «Nueva habitación», «Nueva categoría» y «Nueva persona» al final de sus hojas de elegir, sin pasar por Ajustes.
- **«Ya no están»**, al final de Casa y de Vehículos: una fila con el número que abre la lista de lo vendido, regalado o desechado. No sale si no hay nada.

### 7. Pulido
- «Documentos» cabe entero en la barra a 360 px (hoy necesita 77 px y tiene 72) sin bajar de los tamaños de la escala.
- Todas las pantallas de Ajustes, con la misma barra de título (hoy Avisos lleva la grande y Personas y Copia la pequeña).
- Esqueletos en Inicio, «Lo que vence», «Por completar», Casa, Vehículos, Documentos y Personas; vacíos con su siguiente paso.
- Al cambiar de pantalla, el foco va al título. Los controles por pestañas de Casa, a 48 px de toque.
- Fuera el CSS y los ganchos que nadie usa: `.form-row`, `.more-hint`, `.item-thumb`, `.item-chips`, `.item-hero__model`, `.chip--static`, `.inline-icon`, `.form-submit`, `.text-error`, `.eco-chip`, `.plate--large`, `summary` y `Background` de `core/modules/types.ts`, y la segunda `ATTENTION_DAYS` (`modules/documents/ui/common.tsx:16`). Cada uno se comprueba antes con una búsqueda.
- Las «Novedades» del actualizador son hoy mensajes de commit: pasan a salir de `docs/novedades/X.Y.Z.md`, escritas para quien usa la app, en los flujos `beta` y `estable`.

## Bloques
Construcción: Opus, esfuerzo medio. Una sesión.

Al revisor y a cualquier ayudante se les dicen de entrada los ficheros con datos reales que no se abren ni se buscan por dentro (`src/dev/inventario.seed.ts` y los `.zip` de `entregas/`): en el 005 una búsqueda abrió uno por error.

1. **Inicio y «Lo que vence»** · normal · apartado 1
2. **Las fichas** · normal · apartado 2
3. **Los papeles se ven** · normal · apartado 3
4. **Enviar y añadir varios** · normal · apartado 4
5. **El buscador cumple** · normal · apartado 5
6. **Casa y «Ya no están»** · normal · apartado 6
7. **Pulido** · rutinario · apartado 7, salvo el foco y los flujos de GitHub, que los hace la construcción. Patrón de esqueleto: el de `SearchScreen.tsx`
8. **Versión y documentos** · rutinario · `package.json` a 0.8.0, `DESIGN.md`, `VISION.md`, novedades de la 0.7.0 y la 0.8.0

## Cómo se comprueba
- `check` en verde.
- Tests nuevos: `dueLine` (uno, dos, empate, vencido, por kilómetros, nada); grupos de «Lo que vence»; búsqueda con tildes, matrícula con y sin espacios, datos propios, historial, adjuntos y persona; nombre del archivo que se envía; «Ya no están» con cero y con varios.
- En el navegador, con la casa inventada y con la app vacía, a 360 y 412 px, en claro y oscuro y con la letra al 200 %: todas las pantallas tocadas. Volver desde una ficha a Buscar, Casa y Documentos deja la lista donde estaba.
- En el emulador: miniaturas de un PDF normal, uno de 50 páginas, uno con contraseña y uno roto; enviar un documento de dos páginas a otra app y ver su nombre; elegir cinco fotos de golpe; compartir hacia Dosier y añadirlo a una cosa que ya existe.

## Ayudas externas
Modern Web Guidance (foco, scroll y listas largas) e Impeccable (`audit` de las pantallas tocadas, antes de la revisión).

## Trampas
- Los módulos no leen tablas de otros: buscar en adjuntos y personas va por el núcleo o por los ganchos de `AppModule`.
- `src/core/ui/voice.test.ts`, `design.rules.test.ts` y `tokens.contrast.test.ts` vigilan textos y valores. Un icono nuevo se añade en `core/ui/symbols/names.ts` y se regenera con `npm run build:fonts`.
- El envío usa un temporal: lo limpia el barrido del 005, no se borra nada más enviar porque la otra app puede estar leyéndolo.
- Datos de prueba, repo público, `mirar.mjs` y un solo merge: igual que en las trampas del 005.
- La web de Trastea Labs enseña capturas de Dosier: si Inicio, Casa, Documentos o las fichas cambian a la vista, se apunta en la entrega para rehacerlas allí. No es de este encargo.

## Del usuario
- Nada para construir. Después de la entrega, una pasada corta en su móvil (enviar un papel de verdad y ver las miniaturas de los suyos) y decidir si la 0.8.0 pasa a estable.
