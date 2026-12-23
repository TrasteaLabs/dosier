# 010 · El plano vivo

Aprobado: 2026-12-23 · Uso semanal al empezar: 55 %

## Qué se quiere y por qué
El 008 dejó el plano de la casa y el 009 su maqueta en 3D, los dos solo con paredes. Quien mantiene la app quiere que el plano esté vivo: ver en él los muebles, moverlos con el dedo, y marcar dónde está cada cosa que ya tiene guardada (la tele, el altavoz, el robot aspirador), de modo que desde la cosa se llegue a su sitio en el plano y desde el plano a la cosa.

Decidido con quien la mantiene el 23/12/2026:
- **Se coloca lo guardado y también muebles sueltos**, que no hace falta dar de alta como cosas (la cama, el armario).
- **Los muebles se dibujan según su tipo**, con su dibujo de plano y a su medida. Lo que no encaje, una caja con su nombre.
- **Se mueven arrastrando.**
- **No se pide el alto al colocar.** Se guarda el de costumbre de cada tipo, para el 3D.
- **Dos encargos seguidos.** Este es el plano. Los muebles en el 3D van en el 011, que arranca al entregar este.

Al terminar, en el plano se añade una cosa guardada o un mueble, se arrastra a su sitio, se gira y se le cambia la medida. La ficha de una cosa dice si está en el plano y lleva a ella.

## Qué no entra
- Los muebles en el 3D (encargo 011).
- Estado en vivo de los aparatos (encendido, dónde anda el robot). No hay nada conectado ni se usa internet.
- Medidas en la ficha de la cosa. La medida de un mueble vive en el plano.
- Colocar con la cámara o reconocer muebles en fotos dentro de la app.
- Arrastrar estancias. Siguen colocándose con toques.
- Los vehículos y los papeles en el plano.
- Qué cosas merecen estar en el plano. Lo decide quien lo usa, la app no propone criterios.

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026)
- El plano vive en `src/modules/home/plan/`. Tablas `home_floors`, `home_room_shapes` y `home_openings`, con una sola migración (la 1, ya publicada) y `HOME_BACKUP_VERSION = 1` (`schema.ts`). `homeBackupTables` lista lo que va a la copia.
- Las cosas son `inv_items` (`src/modules/inventory/schema.ts`), con `location_id` (la habitación), `category_id` (con icono) y `status` (`active`, `sold`, `gifted`, `discarded`). No tienen medidas.
- Casa ya usa el repositorio del inventario: importa `listLocations`, `listItems`, `countItemsBy`, `createLocation` y `deleteLocation`, y `home_room_shapes.location_id` apunta a `inv_locations`. Casa es quien configura el inventario de la casa (`registerInventoryModule`, `src/modules/inventory/config.ts`). El inventario no importa nada de Casa.
- La ficha de una cosa es `src/modules/inventory/ui/ItemDetailScreen.tsx` (`/cosa/:id`). No tiene ningún punto por el que otro módulo añada un bloque. `InventoryModuleConfig` solo trae `useLocations`, `parent`, `attachmentKinds` y `homePath`.
- `src/modules/home/PlaceScreen.tsx` (la habitación) lista sus cosas y tiene «Ver en el plano» (`/hogar/plano?estancia=<id>`).
- El dibujo es SVG en `PlanStage.tsx`. Un toque elige la estancia con `shapeAt` (`drawing.ts`). Un dedo solo desplaza la vista, y solo con zoom. No existe ningún arrastre de objetos. Los cambios pasan por `changePlan` y se deshacen con `undoChange` (`repo.ts`).
- Traer un fichero sustituye las plantas que trae (`importPlan`), y «Recuperar el plano anterior» las devuelve (`recoverPrevious`).
- El fichero `dosier-plan` es versión 1. Un campo que no conoce se dice y no se usa, sin fallar (`planFile.ts`).
- El rótulo de una estancia de varios tramos enseña las medidas del tramo mayor (`drawing.ts`, `PlanStage.tsx`, y en el 3D `model3d.ts` y `HouseScreen.tsx`), y la lista las suma todas en una línea larga. En una estancia de siete tramos se lee mal.

### Datos
Migración 2 de Casa, solo añadiendo, con una tabla nueva, `home_plan_things`, en milímetros enteros y con `id`, `created_at`, `updated_at` y `deleted_at`:
- `shape_id`, el tramo en el que está, o vacío si está «por colocar».
- `x_mm`, `y_mm`, el centro, contados desde la esquina de su tramo. Así una cosa se mueve con su estancia.
- `item_id`, la cosa del inventario a la que corresponde, o vacío si es un mueble suelto. Sigue el patrón de `location_id` en los tramos.
- `type`, el tipo del catálogo (o `other`), y `label`, el nombre de un mueble suelto.
- `width_mm`, `depth_mm`. Vacíos los dos significa una marca, un punto con su icono, para lo pequeño.
- `height_mm`, vacío salvo que alguien lo corrija. El de costumbre sale del catálogo.
- `rotation`, en pasos de 90 grados.
- `size_source` y `position_source`, con los mismos orígenes que el resto del plano.

`HOME_BACKUP_VERSION` pasa a 2 y la tabla entra en `homeBackupTables`. Una copia anterior deja el plano sin cosas. La 0023 registra la tabla, por qué `item_id` va en ella y no en los enlaces del núcleo, y lo que pasa con las copias.

### El catálogo
Un fichero `things.ts` con los tipos, cada uno con su nombre, su icono, su medida y su alto de costumbre, y su dibujo de plano. Los de una casa corriente: cama (de una y de dos), cuna, mesilla, armario, cómoda, estantería, escritorio, mesa, silla, sofá, sillón, mueble de tele, tele, nevera, lavadora, lavavajillas, horno o placa, fregadero, inodoro, lavabo, ducha, bañera y alfombra. Y «otro», una caja con su nombre. Sin plantas. Los dibujos son de línea, en los colores del plano (`--plan-*` de `tokens.css`, con los que falten añadidos en claro y oscuro y metidos en `tokens.contrast.test.ts`), y se leen a cualquier giro.

### En el plano
- **Añadir.** Con una estancia elegida, «Añadir aquí» ofrece «Algo que ya tienes» y «Un mueble». Lo primero lista las cosas de esa habitación que aún no están en el plano, con buscador para las demás. Lo segundo, el catálogo. Lo añadido cae en el centro libre de la estancia, ya elegido, listo para arrastrar.
- **Una cosa guardada** entra como marca con el icono de su categoría. «Darle tamaño» la convierte en mueble, con el tipo que se elija.
- **Elegir y mover.** Un toque elige la cosa y enseña su hoja pequeña (nombre, «Abrir», «Girar», «Medidas», «Quitar del plano»). Con una cosa elegida, arrastrarla la mueve. Sin ninguna elegida, el dedo hace lo de siempre. Dos dedos siempre acercan.
- **Imán.** Al arrastrar se pega a las paredes y a los lados de otros muebles cuando queda cerca, y no sale de su estancia salvo que se suelte dentro de otra. Entonces pasa a ella.
- **Sin arrastrar.** La hoja tiene «Mover» con flechas y pasos de 5 cm, para quien no pueda arrastrar y para afinar.
- **Deshacer**, como el resto del plano.
- **Capa.** Un control enseña u oculta las cosas, para ver el plano limpio. Los nombres de los muebles salen cuando caben.
- **Por colocar.** Lo que no tiene sitio (porque su estancia se quitó o vino en un fichero sin posición) espera en una lista, no se pierde.

### Con el inventario
- **La ficha de la cosa** gana un bloque «En el plano», con «Marcar dónde está» o «Ver en el plano». Lo pone Casa por un punto nuevo de `InventoryModuleConfig` (un bloque que el módulo dueño aporta), para que el inventario siga sin importar nada de Casa.
- **La habitación** (`PlaceScreen.tsx`) dice cuáles de sus cosas están en el plano y ofrece colocar las que no.
- **Una sola verdad sobre la habitación.** «Dónde está» sigue siendo de la cosa. Si se coloca o se arrastra una cosa a una estancia que es otra habitación, la app pregunta si cambia también su «Dónde está». Si la cosa cambia de habitación desde su ficha, su marca no se mueve sola: sale en «Por revisar» con las dos opciones.
- **Lo que ya no está** (vendido, regalado, tirado o borrado) deja de verse en el plano, sin borrar su fila.
- Una estancia «solo en el plano», sin habitación, admite muebles sueltos y cosas, y no toca el «Dónde está».

### El fichero y la receta
`dosier-plan` sigue en la versión 1 y gana un campo opcional, `things`, en cada tramo, con tipo, nombre, centro, medidas, giro y origen. Al guardar un plano la app escribe también el `itemId` de lo que es una cosa suya, como ya hace con `locationId`, y al traerlo solo lo usa si esa cosa existe. Una app anterior lo ignora con su aviso. `docs/plano/formato.md`, `ejemplo.json`, `instrucciones-ia.md` y `receta.md` se ponen al día, con la vía del vídeo diciendo que los muebles salen con medidas aproximadas.

Traer un fichero sustituye plantas. Las cosas guardadas que estaban en una planta sustituida se vuelven a poner en la estancia de su habitación si viene en el fichero, en el centro, y si no pasan a «Por colocar». «Recuperar el plano anterior» devuelve también las cosas.

### Estancias de varios tramos
El rótulo de una estancia con más de un tramo enseña su superficie, no las medidas de un tramo. La lista dice el ancho y el fondo de punta a punta y la superficie, y el detalle de los tramos queda en la hoja de la estancia. En el plano y en la pantalla del 3D.

## Bloques
Construcción: Opus, esfuerzo alto (migración, copia y un traer que sustituye datos). Una sesión. Está en el tope de tamaño.

1. **Datos y reglas** · normal · tabla, migración 2, copia, repositorio, catálogo sin dibujos, y la geometría de las cosas (dentro de su estancia, imán, giro, cambio de estancia, lo que pasa al corregir, quitar, traer y recuperar). Tests primero.
2. **Verlas** · normal · capa en el SVG, dibujos del catálogo, marcas, nombres, control de capa, estados y demo.
3. **Colocar y arrastrar** · normal · añadir, elegir, arrastrar con imán decidido en el emulador, hoja de la cosa, «Mover» con flechas, girar, medidas y deshacer.
4. **Con el inventario** · normal · bloque en la ficha por el punto nuevo, la habitación, la pregunta del «Dónde está», «Por revisar», «Por colocar» y lo que ya no está.
5. **El fichero y la receta** · normal · campo `things`, validador, guardar y traer, y los cuatro documentos. Tests primero.
6. **Rótulos y documentos** · rutinario · estancias de varios tramos; decisión 0023 con la [plantilla](../../decisiones/plantilla.md); `docs/VISION.md`; `DESIGN.md`; `PRIVACY.md`; `docs/novedades/0.12.0.md`; versión en `package.json`; iconos nuevos en `src/core/ui/symbols/names.ts` con `npm run build:fonts`.

Si se alarga, sale por este orden: el imán entre muebles (se queda el de las paredes), el buscador en «Algo que ya tienes» y los tipos de cocina y baño, que quedarían como «otro». Se dice en la entrega.

## Cómo se comprueba
- `npm run check` en verde, sin encadenarlo con nada detrás.
- Tests nuevos:
  - Migración 2 sobre una base de la 0.11.0 con plano, que queda igual. `upgrade` con `PUBLISHED_SCHEMA` de la 0.11. Copias de la 0.1 a la 0.11 que entran y dejan el plano sin cosas. Una copia con cosas, ida y vuelta. En `src/app/mudanza.test.ts`, la tabla nueva en `LATER_TABLES` y nada más.
  - Geometría: una cosa no sale de su estancia, tampoco girada ni en una estancia en L; imán a cada pared; pasar a otra estancia; corregir la estancia la arrastra, y si ya no cabe sale en «Por revisar». Con casos al azar y repetidos, como en el 008: mover, girar y corregir en cualquier orden no pierde ni duplica nada.
  - Inventario: colocar en otra habitación pregunta y, según la respuesta, cambia o no `location_id`; cambiar la habitación desde la ficha deja el aviso; una cosa vendida o borrada no se ve y su fila sigue.
  - Traer un fichero sobre una planta con cosas guardadas: ninguna se pierde. Recuperar el anterior las devuelve a su sitio exacto. Hacerlo dos veces seguidas.
  - Fichero: el ejemplo con `things` pasa; un fichero de antes pasa igual; cada regla nueva tiene su fichero malo; un `itemId` que no existe no rompe nada.
  - Frontera, leyendo el código: el inventario y el núcleo no importan de `modules/home`.
- En el emulador, con la casa inventada: añadir tres muebles y dos cosas guardadas, arrastrarlos con `adb shell input swipe` (un toque simulado en el navegador no es el de un dedo), pegarlos a pared, girar, cambiar medidas, pasar uno a otra estancia y contestar a la pregunta, mover con flechas, deshacer, ocultar la capa, abrir una cosa desde el plano y el plano desde la cosa, traer el ejemplo y recuperar el anterior, copia y traerla en limpio. Claro, oscuro y letra al 200 %.
- La 0.12.0 de pruebas encima de una 0.11.0 con plano: el plano queda igual y sin cosas, y el 3D sigue saliendo.

## Ayudas externas
Impeccable (audit) sobre el plano con cosas y sus hojas, al cerrar el bloque 4.

## Trampas
- **Arrastrar contra desplazar.** El dedo ya mueve la vista con zoom. La regla es la de arriba: solo se arrastra lo elegido. Se decide y se prueba en el emulador con dedo de verdad.
- **Traer un fichero puede llevarse cosas.** Es el punto en que este encargo puede perder datos. Tests primero, y nada de borrados físicos.
- **La migración 1 no se edita**, y la 2, una vez en `main`, tampoco. Cada cambio a `main` sale como beta.
- **Las copias.** El formato `personalos-backup` no cambia de nombre. Una copia con cosas entra en una app anterior sin ellas y sin avisar. Se escribe en la 0023, en las novedades y en `PRIVACY.md`.
- **El 3D no se rompe.** `model3d.ts` no cambia en este encargo, salvo el rótulo. La maqueta sale igual que antes.
- **El 011 viene detrás** y levanta estas cosas en 3D. El alto de costumbre de cada tipo tiene que estar en el catálogo desde ahora.
- **Datos reales.** `src/dev/inventario.seed.ts` y `entregas/*.zip` no se abren. La casa y las cosas de los tests, de la demo y del ejemplo son inventadas.
- **Lo de casa, fuera.** El repo es público y `src/casaFuera.test.ts` lo vigila.
- **Nada sale del móvil.** Sin permisos nuevos ni internet.
- **El emulador** se arranca con `-gpu host`. Puede tenerlo otra sesión, y un AVD propio creado y borrado en el momento funciona. Los ficheros de trabajo van a la carpeta temporal de la sesión, no a `/tmp`.
- **Etiqueta de vuelta atrás** `antes-010` antes de empezar.

## Del usuario
- Nada antes de empezar. La copia de seguridad, hecha antes de instalar.
- Después de la entrega, en su móvil: colocar los muebles de una habitación y marcar dos o tres cosas guardadas, y decir si arrastrar va bien con el dedo.
