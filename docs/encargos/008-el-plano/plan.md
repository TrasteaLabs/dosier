# 008 · El plano de tu casa

Aprobado: 2026-12-23 · Uso semanal al empezar: 47 %

## Qué se quiere y por qué
Quien usa la app quiere tener en Dosier el plano de su casa: un plano con medidas y, a partir de él, una vista en 3D. La idea le viene de ver a gente que graba su casa con el móvil y le pide a una inteligencia artificial que la reconstruya.

Se investigó a fondo el 23/12/2026 antes de decidir. La conclusión es que un vídeo solo no da medidas de fiar (el mejor estudio encontrado da cerca de un 5 % de error de escala, unos 18 cm en una pared de 4 m) y que en Android sin LiDAR sacar las paredes solas con la cámara sigue sin resolverse. Lo que sí funciona es que el plano viva en la app como datos propios, con cada medida marcada como tomada con metro, estimada o supuesta, y que la inteligencia artificial sea una forma más de rellenarlo desde fuera de la app.

Al terminar este encargo, en Casa hay un «Plano de la casa» por plantas. Se rellena de dos formas: tecleando las medidas de cada estancia y juntándolas con toques, o importando un fichero de plano hecho fuera. El repositorio trae la receta pública para que una inteligencia artificial escriba ese fichero en el PC a partir de unas medidas dictadas, de un plano que ya exista o de un vídeo. Cada medida se corrige después con el metro, y la app dice cuáles faltan por comprobar.

El 3D se levanta de estos mismos datos en el encargo siguiente, el 009, que no guarda nada nuevo.

Versión: 0.10.0.

## Qué no entra
- La vista 3D (encargo 009) y el 3D realista como fichero adjunto.
- Medir con la cámara (ARCore) y calcar un plano de fondo.
- Inteligencia artificial o internet dentro de la app. El paso por la inteligencia artificial se hace en el PC, fuera.
- Estancias que no sean rectángulos rectos: paredes en diagonal, techos inclinados, medias plantas. Se aproximan con rectángulos y se marcan como estimadas.
- Arrastrar estancias con el dedo, el sentido de apertura de las puertas y el punto exacto de cada cosa dentro de su estancia.
- Mezclar un fichero con el plano estancia a estancia. Importar sustituye plantas enteras.
- Recibir el fichero por «Compartir».

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026)
- Las estancias son `inv_locations` (`src/modules/inventory/schema.ts:19-29`), sin medidas, plantas ni coordenadas. Cada cosa sabe su estancia por `inv_items.location_id`. Nada impide dos estancias con el mismo nombre (`src/modules/inventory/repo.ts:188-203`).
- Casa (`src/modules/home/`) no tiene tablas. Ya usa lo que expone el inventario (`listLocations`, `createLocation`), que es lo que permite la decisión [0007](../../decisiones/0007-app-contenedor-de-modulos.md).
- No hay ninguna biblioteca de dibujo ni 3D. Hay un SVG propio de ejemplo en `src/modules/vehicles/OdometerTrend.tsx:37-45`.
- La copia trata como versión 0 un módulo que no trae (`src/core/backup.ts:276-277`). `src/app/mudanza.test.ts:20-23` exige que cada tabla nueva esté en `LATER_TABLES`.
- `pickFiles` filtra por tipo y trae por defecto PDF e imágenes (`src/core/ui/pickers.ts:79-98`). «Guardar como» fija el tipo zip (`BackupFilePlugin.java:47-50`).
- No hay ningún `Suspense` ni `lazy(` en `src`.

### Dónde vive
Dentro de Casa, en `src/modules/home/plan/`, con su hoja `plan.css`. Casa estrena datos propios: su `ModuleData` (`id: 'home'`) en `src/app/modules.ts`, detrás de `inventory`, con migración 1 y versión 1 de su copia. Ninguna consulta del plano nombra `inv_*`: nombres y cosas se piden a las funciones del inventario. Rutas `/hogar/plano` y `/hogar/plano/importar`, sin entrada nueva en la barra de abajo. Se entra por una fila «Plano de la casa» en «La vivienda», que se ve aunque Casa esté vacía. Decisión nueva 0021.

### Datos
Todo en milímetros enteros, con UUID, las tres fechas y borrado lógico. La migración 1 queda publicada al fusionar y ya no se edita, así que nace con todo esto:

- `home_floors`: `name`, `level` (0 baja, 1 primera, -1 sótano; uno solo vivo por nivel), `height_mm` (2500 de serie), `height_source`.
- `home_room_shapes`, un rectángulo interior de una estancia en una planta: `floor_id`, `location_id` (opcional, referencia a `inv_locations`), `label` (opcional, para lo que solo existe en el plano, como un pasillo), `kind` (`room`, `stairs`, `outdoor`), `x_mm` e `y_mm` (opcionales: vacío es «sin colocar»), `position_source`, `width_mm`, `depth_mm`, `height_mm` (opcional, si no el de su planta), `width_source`, `depth_source`, `height_source`, `over_shape_id` (opcional: el tramo de la planta de abajo sobre el que va, pensado para la escalera).
- `home_openings`: `shape_id`, `side` (`top`, `right`, `bottom`, `left`), `kind` (`door`, `window`, `gap`), `offset_mm`, `width_mm`, `height_mm`, `sill_mm`, y una sola marca `source` por hueco.
- Las marcas valen `measured` (tomada con metro por la persona), `estimated` (sacada de un vídeo, fotos o un plano sin comprobar) o `assumed` (valor de costumbre que nadie ha visto).

### Geometría
- Rectángulos rectos. Una estancia en L son dos tramos de la misma estancia, que se dibujan sin pared entre ellos y suman superficie.
- Posiciones absolutas guardadas. Los muros no se guardan: son el hueco entre tramos (100 de serie al juntar, 300 por fuera, solo dibujado).
- Una sola función pura de paredes (`walls.ts`) parte cada lado en tramos, compartido con la vecina o exterior. La usan el 2D, los avisos y, en el 009, el 3D, para que no puedan contradecirse.
- Entre plantas no se confía en un origen común. La relación «este tramo va encima de aquel» (`over_shape_id`) da el desfase de la planta al dibujar. Sin relación, desfase cero.
- Superficie interior, sin escalera ni exterior. En pantalla se llama «Superficie interior» y se explica que no coincide con la de la escritura.
- Corregir una medida pregunta hacia dónde crece, con el nombre de lo que hay a cada lado, y empuja lo que queda más allá. Con «Deshacer».
- Solapes, huecos que ya no caben y puertas dobles son avisos con nombre y centímetros («Baño y Pasillo se pisan 12 cm»). Nunca cambian datos ni impiden guardar.
- «Voltear el plano» y «Girar el plano» como función pura sobre todas las plantas.
- «Ajustar la escala» (decir cuánto mide de verdad una pared y que todo se reajuste) solo se ofrece mientras no haya otros anchos o fondos tomados con metro. Solo toca lo estimado y las posiciones, nunca lo supuesto ni las alturas.

### En el móvil
Medir y colocar son dos momentos distintos, porque uno se hace de pie con el metro y el otro sentado mirando el dibujo.

1. **Medir.** «Añadir estancia», se elige cuál (una de tus habitaciones, «Nueva…» o «Solo en el plano») y se teclean dos números. El campo entiende coma o punto, y si se escribe «342» ofrece «¿3,42 m?». «Guardar y otra». La estancia queda en «Por colocar» y ya da su superficie.
2. **Colocar, sin teclado.** Se toca una de «Por colocar», se toca la vecina, se elige el lado en un esquema de cuatro botones que dice cuál tiene ya vecina, y la alineación en tres. Un dibujo grande enseña cómo queda antes de guardar. Muro y desplazamiento, en «Más». La primera va sola al origen. «Mover» con flechas de 1 y 10 cm.
3. **Huecos.** Puertas, ventanas y pasos. La distancia se pide «desde la esquina izquierda, mirando la pared desde dentro» y se convierte al guardar.
4. **Plantas.** Chips de planta. La escalera de arriba se pone «encima de» la de abajo.
5. **De fiar.** Las cotas se distinguen sin depender del color: «3,42» tomada con metro, «≈ 3,40» estimada, «¿2,50?» supuesta. «Por comprobar» lista lo que falta, contando dos por tramo, una por hueco y la altura una vez por planta. Al corregir, «Coincide con el metro» la marca como tomada.
6. **Menú del plano:** importar, exportar, voltear, girar y recuperar el plano anterior.

El dibujo es SVG propio con clases y variables `--plan-*` nuevas en `tokens.css`, con etiquetas en HTML para que sigan la letra del sistema. Debajo va siempre la lista de estancias con sus medidas, que tiene que valer sola con TalkBack. Un nombre que no cabe en su estancia pasa a ser un número con su leyenda en la lista. Los gestos del plano (pellizco y desplazamiento) se deciden con una prueba en el emulador antes de montar lo demás: `zoomAt` (`src/core/ui/zoom.ts`) está hecho para una foto centrada. Las preferencias de vista van en `localStorage`, como ya hace Casa. Estados nuevos, a la demo de `/demo`. Cristal, claro y oscuro.

Si una habitación se quita en Ajustes, su estancia sigue dibujada como «Sin habitación» y sale en «Por revisar».

### El fichero
`dosier-plan`, versión 1: JSON en milímetros con coordenadas absolutas y una sola forma de colocar. Cada medida va como `{ mm, source }`. Cada estancia lleva una `key` propia: los tramos y la escalera de dos plantas se agrupan por `key`, no por nombre. Lleva `"shape": "rect"` para dejar sitio a polígonos más adelante.

- **Validador único y puro**, sin dependencias, que usan la app, los tests y una orden para el PC. Los errores dicen dónde están.
- **Seguridad.** Tope de 1 MB y de número de piezas antes de leer. Las filas se montan campo a campo desde lo validado, con identificadores propios. Tests con `__proto__` y `constructor`.
- **Elegir el fichero** con una función nueva del núcleo que admita JSON, texto y tipo desconocido, límite 1, y mire el tamaño. «Pegar el texto» como salida. Sin comprobar qué tipo le pone Android a un `.json` según venga de Descargas, de Drive o de mensajería: se mira en el emulador.
- **Vista previa obligatoria** antes de aceptar: el dibujo, cuántas medidas hay de cada clase, los avisos, y con qué habitación casa cada estancia. Lo que no casa entra de serie como «Solo en el plano», no como habitación nueva. Si un nombre tiene más de una candidata, no se casa solo y se pregunta. Si el fichero trae medidas como tomadas con metro, pregunta «¿Las tomaste tú con el metro?» y deja bajarlas todas a estimadas. Si no trae ninguna, ofrece ajustar la escala ahí mismo. También «Voltear» y «Girar».
- **Importar sustituye planta a planta**, en una transacción. La planta anterior queda con `deleted_at` y «Recuperar el plano anterior», en el menú, la devuelve a cualquier hora hasta la siguiente importación. El aviso con «Deshacer» es solo el atajo.
- **Exportar** el plano al mismo formato, con el id de cada habitación para que al volver a importar case sin dudas. «Guardar como» necesita admitir otro tipo que zip (cambio nativo pequeño) o se usa «Compartir». Quien construye elige y lo prueba en el emulador.

### La receta
En `docs/plano/`, pública: `formato.md`, `ejemplo.json` (una casa inventada de dos plantas), `instrucciones-ia.md` (lo que se le da a la inteligencia artificial) y `receta.md` (los pasos para una persona). Tres vías, por orden de fiabilidad y dicho así:

1. **Solo tus medidas.** Se dictan el largo y el ancho de cada estancia y qué da a qué. No sale ninguna imagen de casa.
2. **Un plano que ya exista** (escritura, reforma, catastro).
3. **Un vídeo**, que sirve para la distribución y da medidas solo aproximadas.

Para el vídeo la receta fija el método: algo de tamaño conocido a la vista, un cartel con el nombre al entrar en cada estancia (los fotogramas no llevan sonido), fotogramas reducidos, una carpeta por planta, trabajar estancia a estancia apuntando en un fichero de notas y montar el plano al final. La escala se cruza con varias referencias. Una medida de metro nunca cede: primero cede el grosor del muro y después las estimadas. Los solapes son aviso, no meta. El fichero solo lleva el plano, sin describir personas ni objetos. Antes de pasarlo al móvil se comprueba con el validador y se ve dibujado en el PC con `npm run dev`. Y dice sin adornos lo que cabe esperar, con las cifras de la investigación y de la prueba del 23/12/2026 con una habitación real.

Lo que dio esa prueba (un vídeo de 40 segundos de un dormitorio, sin metro, en un PC):

- **Lo que funcionó.** 80 fotogramas reducidos (2 por segundo). Tres lectores independientes y un cuarto que resuelve las discrepancias volviendo a los fotogramas (discreparon en 14 puntos). La escala salió de la altura de la hoja de una puerta y se cruzó con las baldosas y con dos muebles de medida conocida, y las referencias coincidieron al 1 o 2 %. El margen declarado fue de unos 6 cm en el lado corto y de 8 a 10 en el largo, sobre unos 3 por 5 metros. Nadie lo ha contrastado aún con un metro, así que la receta lo da como estimación, no como hecho.
- **Lo que el vídeo no da.** Lo que queda tapado, que fueron el fondo de un armario empotrado y la altura de un alféizar tras una cortina, y las medidas de muebles que dependen de un modelo comercial. Esas van como `assumed` y la receta dice que se miden.
- **Lo que hay que vigilar.** Que el plano no salga en espejo (se comprueba pared a pared contra un fotograma) y que los resaltes pequeños de las paredes existen y se ven, aunque en esta primera versión se aproximen con rectángulos.
- **Lo que cuesta.** La lectura y la ficha, cuatro agentes y poco tiempo. Lo caro fue la maqueta en 3D con muebles y texturas (unas dos horas y media y más de un millón de tokens), que no entra en este encargo ni en la receta: el fichero solo lleva paredes, huecos y medidas.

La receta se prueba de punta a punta dentro del encargo: un agente que solo tenga la receta y un plano inventado tiene que producir un fichero que el validador acepte.

## Bloques
Construcción: Opus, esfuerzo alto (módulo con datos nuevos, copia de seguridad y mucha geometría con casos límite). Una sesión. Está en el tope de tamaño.

1. **Datos y cuentas** · normal · tablas, migración, copia, repositorio, `geometry.ts` (juntar, empujar, voltear, girar, vecinos, solapes, alineación entre plantas), `walls.ts` y unidades. Tests primero.
2. **Ver el plano** · normal · pantalla, SVG, plantas, gestos decididos en el emulador, lista de estancias, estados vacíos y demo, y la entrada desde «La vivienda».
3. **Medir y colocar** · normal · las dos hojas, «Por colocar», tramos, «Solo en el plano», plantas y escalera, mover y quitar.
4. **Huecos y corregir** · normal · puertas y ventanas, corregir con empuje, marcas, «Por comprobar», avisos y «Sin habitación».
5. **El fichero** · normal · formato, validador y su orden para el PC, elegir o pegar, vista previa con casado, importar, «Recuperar el plano anterior» y exportar. Tests primero.
6. **La receta** · normal · los cuatro documentos y la prueba de punta a punta.
7. **El plano en el resto** · rutinario · buscador, la línea de medidas en la pantalla de la habitación con «Ver en el plano», cuántas cosas hay en cada estancia, iconos nuevos en `src/core/ui/symbols/names.ts` con `npm run build:fonts`.
8. **Documentos** · rutinario · decisión 0021 con la [plantilla](../../decisiones/plantilla.md), fila nueva en `docs/VISION.md` renumerando las pendientes, `DESIGN.md`, `PRIVACY.md`, `docs/novedades/0.10.0.md`, versión en `package.json`, y `CLAUDE.md` (faltan los plugins `PdfThumb` y `BackupFile` en su lista).

Si se alarga, sale por este orden: «Girar el plano» (voltear se queda), «Pegar el texto» y el ajuste de escala en la vista previa. Se dice en la entrega.

## Cómo se comprueba
- `npm run check` en verde, sin encadenarlo con nada detrás.
- Tests nuevos:
  - Migración 1 de `home` sobre una base de la 0.9.0, y `upgrade10.test.ts` con `PUBLISHED_SCHEMA['0.9']` (`core: 5, inventory: 2, vehicles: 5, documents: 4`, sin `home`).
  - Copias de la 0.1 a la 0.9 que entran y dejan el plano vacío. Una copia con plano, ida y vuelta. En `src/app/mudanza.test.ts` se añaden las tres tablas a `LATER_TABLES` y nada más.
  - Geometría: juntar por los cuatro lados y las tres alineaciones, empujar hacia cada lado, estancia en L, solape y hueco con tolerancia, voltear y girar dos veces vuelve al original, escalera que alinea dos plantas, corregir abajo no descoloca arriba.
  - `walls.ts`: lado compartido entero, en parte y exterior; puertas descentradas en los cuatro lados, para cazar el plano en espejo.
  - Escala: no se ofrece con medidas de metro; no toca lo supuesto.
  - Validador: el ejemplo pasa; cada regla tiene su fichero malo; ficheros enormes, anidados y con `__proto__`.
  - Importar: dos habitaciones con el mismo nombre, sustituir una planta y recuperarla tras cerrar, y lo que no casa no crea habitaciones.
  - Frontera, leyendo el código: ningún fichero de `home/plan/` nombra `inv_` salvo la referencia del esquema, y ni el núcleo ni el inventario importan de `modules/home`.
- En el emulador, con una casa inventada de dos plantas: medir cuatro estancias, colocarlas, poner puertas y una ventana, una estancia en L, escalera en las dos plantas, corregir una medida, importar el ejemplo desde un fichero bajado y desde texto pegado, recuperar el plano anterior, exportar y volver a importar, copia y traerla en limpio. Claro, oscuro y letra al 200 %. TalkBack sobre la lista de estancias.
- La 0.10.0 de pruebas instalada encima de una 0.9.0 con estancias: Casa sigue igual y el plano sale vacío.

## Ayudas externas
Impeccable (audit) sobre la pantalla del plano y las dos hojas, al cerrar el bloque 4.

## Trampas
- **El punto difícil es colocar.** Si juntar estancias con toques resulta pesado en una casa real, el fichero es la otra vía y arrastrar con imán se valora en el 009. No se arregla añadiendo opciones a la hoja: DESIGN.md pide que no haya formularios largos.
- **La migración publicada no se edita.** Cada cambio que llega a `main` sale como beta. Si falta una columna, va en una migración 2.
- **Las copias.** El formato `personalos-backup` no cambia de nombre. Una copia con plano entra en una app anterior sin el plano y sin avisar, y traer una copia antigua deja el plano vacío. No tiene arreglo hacia atrás: se escribe en la 0021, en las novedades y en `PRIVACY.md`, junto con que el plano dice dónde está cada cosa y viaja en la copia sin cifrar.
- **Datos reales.** Los ficheros con datos de casa (`src/dev/inventario.seed.ts`, `entregas/*.zip`) no se abren. La casa de los tests, de la demo y del ejemplo es inventada, y no se parece a la de quien mantiene la app. Al revisor se le pasan ya excluidos.
- **Lo de casa, fuera.** El repo es público. `src/casaFuera.test.ts` lo vigila.
- **Nada sale del móvil.** Este encargo no añade permisos ni llamadas a internet. La receta ocurre fuera de la app y lo dice.
- **El emulador** puede tenerlo otra sesión. Un AVD propio, creado y borrado en el momento, funciona. Con el PC sin memoria el `check` da rojos falsos: se mira la memoria libre y el `check` de GitHub.
- **Etiqueta de vuelta atrás** `antes-008` antes de empezar.

## Del usuario
- Nada antes de empezar. Conviene que la copia de seguridad esté hecha antes de instalar una versión con módulo nuevo.
- Después de la entrega, en su móvil: medir y colocar dos o tres estancias, y decir si colocar con toques le basta.
- Después de la entrega, en su PC: pasar la receta con su casa. No se le promete escala real.
