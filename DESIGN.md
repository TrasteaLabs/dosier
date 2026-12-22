# Diseño de Dosier

Cristal 1.6 aplicado a esta app: la base, del encargo 001 (decisión [0014](docs/decisiones/0014-diseno-cristal.md)); naturaleza, protagonista y componentes, reescritos en el encargo 002 (decisión [0015](docs/decisiones/0015-guardar-facil.md)). El manual completo es `estilo/cristal.md` del plugin Becario, y su guía visual, `estilo/guia/guia.html` (sus valores, en `estilo/guia/valores.json`); aquí va solo lo que decide cómo se ve y se mueve **Dosier**. Lo leen la construcción y, si se usa, Impeccable (este fichero manda sobre su gusto).

## Naturaleza
- **Qué es y dónde se usa**: un archivador digital de todo lo que te rodea y tiene algún papel o dato que guardar: la casa y sus cosas, los vehículos, los papeles de cada persona. Una persona, en el móvil (Android con la APK; el navegador solo para desarrollo). Se abre para dos cosas: guardar algo en un toque y encontrarlo en cinco segundos. Orden y calma de despacho bien llevado; no es un panel de control.
- **Carácter: el objeto y su placa de datos.** La app es un inventario de objetos: lo que se ve es la foto de la cosa y, debajo, sus datos como en la placa de características de un aparato. Sale de esta app, no de las otras de la casa: de ellas solo se toman piezas técnicas (la hoja, el paso entre pantallas), no pantallas.
- **App pública** (cristal.md §13): voz neutra, sin guiños de casa ni sello; las personas, habitaciones y nombres son los que ponga cada usuario. En su lugar, Ajustes › Acerca de lleva el código abierto, la licencia y los créditos, como filas que abren GitHub en el navegador (con `open_in_new` al final, no el chevron).
- **Escena** (luz y color, nunca un dibujo): una sola, quieta, detrás de todo. Dos manchas de luz suaves, salvia arriba y arcilla abajo, sobre papel claro (en oscuro, sobre tinta verdosa). Cambia con el dato: en un documento de una persona con color, o en Documentos filtrado por una persona, la mancha de arriba toma ese color (los `--tag-*`), con un fundido; en la ficha de una cosa o un vehículo con foto, el color medio de su foto, medido una vez sobre una miniatura y guardado en el dispositivo (`src/core/ui/photoTint.ts`), sin tocar la base de datos. En ajustes y texto largo, «trabajo»: casi lisa. No se mueve al abrir.
- **Color de la app**: salvia (lo principal) y arcilla (el punto cálido). La interfaz es neutra: tinta sobre claro, blanco sobre oscuro. Los colores de etiqueta de personas y categorías se conservan, en puntos, pastillas e iconos, nunca en bloques grandes.
- **Protagonista**: **las cosas**, con su foto. Inicio es «tus cosas»: el buscador, «Añadir», «Por completar» (solo si hay algo) y lo último añadido o abierto, con foto. Lo que vence es una línea discreta («2 cosas vencen antes del 31 dic») que abre la lista; sin cifra grande, sin protagonista de vencimientos. En la ficha, el protagonista es la foto con su placa de datos; en la de un vehículo, la matrícula.
- **El punto cálido** (arcilla): un solo significado, «pide tu atención»: lo que vence en 30 días o menos y el aviso «Por completar» de una ficha. No respira.
- **Línea de datos** bajo el título de las fichas que la llevan (la de un documento, por ejemplo): qué es · de quién · cuándo vence.

## Letra, material y forma
- **Letra**: Google Sans Flex en toda la interfaz, servida desde la app (sin internet); redondez 0. Escala por rol de Material 3 en px (display-l 57 · display-m 45 · display-s 36 · headline-l 32 · headline-m 28 · headline-s 24 · title-l 22 · title-m 16 · title-s 14 · body-l 16 · body-m 14 · body-s 12 · label-l 14 · label-m 12 · label-s 11). Títulos en 700, secciones en 600. Cifras tabulares donde cambian o van en columna (matrículas, números de serie, fechas en lista); formato es-ES. Sin segunda letra y sin cifra fuera de escala. Campos, nunca por debajo de 16.
- **Iconos**: Material Symbols Rounded (contorno en reposo, relleno al elegir), con el diccionario de cristal.md §7. Los iconos que el usuario elige para habitaciones, categorías y tipos (y los de las carpetas, que ya no se ven) se guardan en la base de datos con su nombre antiguo (de Lucide): el nombre guardado no cambia, se traduce al dibujar.
- **Cristal** con desenfoque (22 px) solo en las dos barras fijas: la superior y la de navegación. Tarjetas, listas y chips, translúcidos sin desenfoque, separados por tono y no por sombra. Hojas, diálogos, menús y avisos, opacos.
- **Reducir transparencia** y **más contraste** del sistema: todo opaco y, con más contraste, el borde marcado.
- **Forma y espacio**: radios marca 6 · pequeño 12 · medio 18 · grande 22 · tarjeta 28 · hoja 32 · píldora, concéntricos; espaciado de 4 en 4; margen lateral 16; toques de 48.
- **Acción principal**: píldora tinta sobre claro y blanca sobre oscuro. Una por pantalla.
- **Dónde están los valores**: `src/core/ui/tokens.css` (claro, oscuro, trabajo y opaco). Los componentes y las pantallas no usan otros: lo vigila `design.rules.test.ts` en todas las hojas, y también que toda variable usada exista.
- **Dónde está cada estilo**: la escena y el cristal en `src/core/ui/cristal.css`; las piezas en `src/core/ui/components.css`; lo compartido por las pantallas (fichas, línea de datos, fechas clave, adjuntos, personas) en `src/app/screens.css`; y cada módulo, su hoja junto a sus pantallas (`documents.css`, `home.css`, `inventory.css`, `vehicles.css`). La hoja «Añadir», la cuadrícula de cosas y el aviso «Por completar» están en `components.css`; la placa de datos y los bloques, en `inventory.css`; la matrícula, en `vehicles.css`.
- **Icono de la app** (estilo/iconos.md): una carpeta con su pestaña y un papel que asoma, en crema, sobre un tile salvia profundo (`#6A8A7A` → `#2C463B`) con la luz que sube desde abajo. Las piezas no se tocan, así que el mismo dibujo es la capa monocroma y el favicon. Se genera con `npm run build:icon` desde `scripts/icon/glyph.mjs`.

## Movimiento
- **El de la plataforma** (Android manda: Material 3): pestañas con *fade through*, pantallas con el eje X (30 px y fundido), volver recorre el camino al revés. En el WebView, atrás llega hecho: la animación se lanza al llegar. Código de partida: en Cuaderno, `src/ui/screenMotion.ts` y `surfaceOf`.
- **Hoja** («Añadir», editar un bloque de una ficha, elegir persona, tipo o enlace, opciones de una fila): la de la web de la casa (Cuaderno, `src/ui/Sheet.tsx`): sube en 500 ms y se cierra en 350 con `--ease-hoja`, se baja con el dedo, opaca.
- **Al pulsar**: capa de estado de M3 y hundido a 0,97 en 160 ms, en CSS. Sin luz que siga al dedo.
- **Con movimiento reducido**: fundidos de 150 ms, nada se hunde ni viaja.
- **Háptica**: al guardar desde «Añadir» (éxito) y al cambiar de pestaña (selección). Nada más.

## Componentes y estados
- **Cada pantalla, sus cinco estados**: normal, esperando (esqueletos del tamaño de lo que viene), vacío (una frase y el siguiente paso), error (la causa y una salida) y el caso extremo (título de tres líneas, sin foto, cien filas, letra al 200 %). Todo es local: «sin conexión» no existe hasta que haya Drive.
- **Tarjeta de cosa** (`.thing-grid`, `.thing-card`): la foto cuadrada con esquinas redondeadas, su título (hasta tres líneas) y una línea pequeña debajo. Sin foto, un fondo con el icono de su categoría. Es la cuadrícula de Casa y «Lo último» de Inicio; las listas de Casa y de «Por completar» usan la misma miniatura (384 px, de la caché del navegador, nunca la foto entera) en filas. Una cosa guardada sin nombre se ve como «Sin nombre · añadida el 3 dic».
- **Placa de datos** (`.data-plate`): marco fino con las etiquetas pequeñas a la izquierda y los valores a la derecha, en cifras tabulares los códigos (marca, modelo, número de serie). Tocar un valor abre su hoja para editarlo; mantenerlo pulsado lo copia. Con letra al 200 %, etiqueta y valor pasan a una columna.
- **Bloques de la ficha**: solo existen si tienen algo (compra, garantía, dónde está, de quién es, papeles, enlaces, datos propios, notas). Cada uno es una sección con sus filas y se edita en su sitio, en una hoja pequeña. **«Añadir dato»**, abajo y centrado, abre una hoja con los bloques que faltan. No hay formularios largos.
- **Hoja «Añadir»** (`.add-sheet`): primero **qué es** (Cosa de casa, Vehículo, Documento), ya elegido según desde dónde se abre; después **cómo** (cámara, galería, archivo, escanear en el móvil, o escribir el nombre). Abajo, «Completar luego» (contorno) y «Guardar» (la acción principal). «Accesorio» solo sale desde la ficha de su vehículo. «Compartir» desde otra app abre la misma hoja, con lo compartido ya puesto.
- **Aviso «Por completar»** (`.pending-banner`): arriba de la ficha de algo pendiente, con fondo del punto cálido suave, «Desde el 3 dic. Añade lo que quieras y pulsa «Listo».» y el botón «Listo», bien visible. Sin contador en la barra ni avisos fuera de la app.
- **Ficha del vehículo**: abre con la matrícula (`.plate--hero`, grande, en cifras tabulares, tocar para cambiarla) y el distintivo ambiental delante, y sus bloques propios (ITV, seguro, kilómetros, bastidor, historial). Los accesorios cuelgan de su vehículo. **«Apuntar»** es su acción principal, el botón flotante: abre una hoja con el tipo primero (revisión, aceite, avería, lectura…) y luego solo los campos de ese tipo; «Más datos» ofrece el resto. Todo opcional menos el tipo y la fecha, que viene puesta a hoy.
- **Bloque «Historial»**: bajo la placa de datos. Arriba, las averías abiertas con el punto cálido; debajo, lo último hecho en filas (fecha, qué, kilómetros, coste), sin repostajes ni lecturas, que se ven en los kilómetros. «Ver todo» abre el historial completo. Sin apuntes, una frase y «Apuntar».
- **Tarjeta de kilómetros**: la cifra con su fecha («84.500 km · el 3 nov») en cifras tabulares y, con tres lecturas o más, una línea sencilla de su evolución, sin ejes ni cifras sueltas. Una lectura con menos kilómetros que una anterior se acepta, pero se avisa al guardar.
- **Página del apunte** (`/vehiculos/:id/apunte/:eventId`): la placa de datos del apunte (fecha, kilómetros, coste, taller, lo siguiente, notas), «Resuelta» si es una avería y su bloque de papeles, con la factura.
- **Historial completo** (`/vehiculos/:id/historial`): por años, con un resumen arriba (kilómetros y gasto del año, y el gasto del anterior como referencia) y filtro por tipo en chips. Sin gráficas de gasto.
- **Interruptor de Ajustes › Avisos**: el de Material 3 (pista y pulgar, el pulgar crece al pulsar; no el de iPhone), apagado por defecto. Debajo, la antelación (30, 7 y 0 días), la explicación si Android negó el permiso y la nota de qué mirar si no llegan. En el navegador, una frase que dice que no hay avisos.
- **Aviso en la barra de estado**: con el glifo de la app (`ic_stat_dosier`, monocromo), a las 10:00, con la voz de la casa («La ITV del coche vence el 18 dic · en 7 días»). Un solo aviso por día que cuenta varias cosas. Tocarlo abre la ficha, o «Lo que vence» si son varias.
- **Recordatorio de copia en Inicio**: una fila discreta como la de lo que vence, sin punto cálido. Sale a los 30 días de la última copia (o de lo primero guardado, si no hay ninguna) y solo si desde entonces se ha creado o cambiado algo. Tocarla abre Ajustes › Copia de seguridad.
- **«Recuperar»**: al cerrar una hoja con algo sin guardar, sale abajo «Se ha cerrado sin guardar» con «Recuperar», durante 12 s. La hoja vuelve como estaba. No hay diálogo de confirmación. Sin cambios, no sale nada. Los avisos de abajo se ven y se tocan también con una hoja o un diálogo abiertos.
- **Lo vencido en «Lo que vence»**: tocar algo vencido abre una hoja con «Poner la fecha nueva» o «Apuntar lo hecho», «Ya no hace falta» (con «Deshacer») y «Abrir su ficha». Lo que aún no ha vencido abre su ficha.
- **Coche o moto en «Añadir»**: un botón segmentado bajo «qué es», con el coche ya puesto.
- **Papeles**: un solo bloque con los adjuntos de la ficha y los documentos vinculados, con «Añadir papel» y «Vincular un documento»; el documento enseña «Vinculado a». Los dos lados ven lo mismo.
- **Fila de documento**: tipo (icono), título, línea de datos, y a la derecha la fecha de caducidad si la tiene. Documentos va por tipo, con un filtro de personas en chips.
- **Chips de persona**: la inicial de la persona sobre su color (`.person-avatar`, `--tag-*`), en puntos pequeños; el color nunca llena un bloque grande.
- **Elegir** (persona, tipo, enlace, origen del documento): siempre en una hoja con la lista y la elegida marcada; `SelectField` ya lo hace.
- **Distintivos ambientales de la DGT** (`--eco-*`): son colores oficiales, no de la app; se quedan como están.
- **Teclado y lector de pantalla**: foco visible (aro de 2 px), hojas con el foco dentro y Esc; todo botón de solo icono, con su nombre.
- **Tests de diseño** en el `check` (cristal.md §14 y §10): voz (`src/core/ui/voice.test.ts`, también sin «PersonalOS» ni el sello; lo de casa lo caza `src/casaFuera.test.ts` en todo el repo), contraste de cada nivel de texto a 4,5:1 sobre el punto más claro de la escena, lo prohibido (desenfoque fuera de las barras, luz de contacto), que existan `prefers-reduced-motion` y `prefers-reduced-transparency`, y campos a 16 o más.

## Lo que no hacemos
- Cristal sobre cristal; desenfoque en tarjetas, hojas, chips o lo que se mueve; texto largo sobre cristal.
- Una escena que se mueve o que dibuja; fotos de papeles como fondo.
- Cosas de iOS en Android (interruptor de iPhone, «‹ Atrás», «Cancelar» abajo, ruedas de fecha).
- Mayúsculas con espaciado, emojis, sombras grandes, rebotes.
- Valores escritos a mano fuera de `tokens.css`.
- «¿Estás seguro?», «Cargando…», «¡Ups!», «pronto». Fechas siempre exactas.
- Nombres de personas, sitios o cosas reales en el código, los tests o los textos de ejemplo.

## Excepciones aceptadas
- **«El dinero» del manual no aplica**: Dosier no suma importes.
- **El texto de los controles desactivados** queda fuera del contraste (WCAG lo exime).
