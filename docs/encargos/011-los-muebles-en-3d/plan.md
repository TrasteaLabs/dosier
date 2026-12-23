# 011 · Los muebles en 3D

Aprobado: 2026-12-23 · Uso semanal al empezar: se anota al lanzarlo

Este encargo empieza cuando el 010 (El plano vivo) está entregado en `main`. Antes de construir se lee su [entrega](../010-el-plano-vivo/entrega.md) y su decisión 0023: si el 010 cambió algo de lo que aquí se da por hecho (nombres de tabla, de columnas o del catálogo), manda lo que hay en el código.

## Qué se quiere y por qué
El 010 pone en el plano los muebles y las cosas guardadas. Quien mantiene la app quiere verlos también en la maqueta en 3D del 009, para que la casa se reconozca. Sin guardar nada nuevo: la maqueta sigue saliendo del plano.

Decidido con quien la mantiene el 23/12/2026:
- Los muebles se levantan con el alto de costumbre de su tipo, que se puede corregir.
- Son formas sencillas, no modelos realistas.

Al terminar, la maqueta enseña cada mueble en su sitio y con su giro, las cosas marcadas como un punto con su icono, y al tocar uno sale qué es y se va a su ficha o al plano.

## Qué no entra
- Modelos realistas, texturas, telas o colores de cada mueble.
- Mover muebles desde el 3D. Se mueven en el plano.
- Pasear por dentro, techos y sombras.
- Tablas o columnas nuevas, y cambios en la copia.

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026, antes del 010)
- `src/modules/home/plan/model3d.ts` convierte el plano en piezas (`PieceKind`: `floor`, `base`, `wall`, `glass`, `step`), sin importar three. `modelOf` las genera y cada estancia tiene su `spot` para el rótulo.
- `src/modules/home/plan/three/` es la única carpeta que importa three: `scene.ts` monta las mallas, `geometry.ts` las cajas (`boxesGeometry`), y la paleta de materiales está en `stage3d.ts`. `camera3d.ts` decide qué se toca (`shapeUnder`) y qué paredes bajan.
- `HouseScreen.tsx` es la pantalla, con los rótulos en HTML y la hoja de la estancia.
- El 010 deja `home_plan_things` (posición del centro desde la esquina de su tramo, medidas, giro, tipo, `height_mm` opcional, `item_id` opcional) y un catálogo `things.ts` con el alto de costumbre de cada tipo.

### El modelo
- Un tipo de pieza nuevo para las cosas. Cada mueble es una o unas pocas cajas según su tipo, que salen de una tabla junto al catálogo: una cama es base, colchón y cabecero; una mesa, tablero y patas; un armario, una caja alta; un sofá, asiento, respaldo y brazos. «Otro» es una caja. Así se reconoce sin modelar.
- El alto es `height_mm` si está y, si no, el de costumbre. Una tele o lo que se cuelga no se pide a qué altura va: se apoya en el suelo o, si hay un mueble debajo, encima de él.
- Una marca (cosa sin medidas) es un punto bajo con su icono en un rótulo.
- El giro y la posición son los del plano, con la misma regla de ejes que el 009, para que nada salga en espejo.
- Lo que está «por colocar» o ya no está (vendido, borrado) no se dibuja.

### La maqueta y la pantalla
- Los colores, de `tokens.css` como en el 009, con los tonos nuevos que hagan falta en claro y oscuro. Los muebles se distinguen de las paredes y del suelo en los dos temas.
- Las paredes siguen bajando cuando tapan. Los muebles altos no tapan lo que hay detrás hasta impedir tocarlo: si estorban, se aclaran como las paredes.
- Tocar un mueble abre su hoja, con su nombre, sus medidas y su alto (que aquí se puede corregir), «Abrir» si es una cosa guardada y «Ver en el plano». Tocar el suelo sigue abriendo la de la estancia.
- El mismo control de capa del plano enseña u oculta las cosas.
- La lista de debajo y el resumen para lectores de pantalla nombran también lo que hay en cada estancia.
- Rendimiento: las cajas de todos los muebles van fundidas por material. Con 200 muebles la maqueta se mueve en el emulador como sin ellos.

### Demo
La demo del 3D gana un estado con la casa inventada amueblada.

## Bloques
Construcción: Opus, esfuerzo alto (geometría sobre código recién entregado dos veces). Una sesión.

1. **El modelo** · normal · pieza nueva, formas por tipo, altos, apoyos y giros. Tests primero.
2. **La maqueta** · normal · mallas, materiales, lo que tapa y lo que se toca.
3. **La pantalla** · normal · hoja del mueble con el alto, capa, lista y resumen.
4. **Demo y documentos** · rutinario · estado nuevo de la demo; decisión 0024 con la [plantilla](../../decisiones/plantilla.md); `docs/VISION.md`; `DESIGN.md`; `docs/novedades/0.13.0.md`; versión en `package.json`.

Si se alarga, sale por este orden: apoyar unas cosas sobre otras (todo iría al suelo) y las formas de cocina y baño, que quedarían como cajas. Se dice en la entrega.

## Cómo se comprueba
- `npm run check` en verde, sin encadenarlo con nada detrás.
- Tests nuevos del modelo: cada tipo da sus cajas dentro de su huella y de su alto; un mueble girado a cada uno de los cuatro lados cae donde el plano dice (para cazar el espejo); el alto corregido manda sobre el de costumbre; una cosa sobre un mueble queda encima; lo no colocado y lo vendido no salen; con casos al azar, ninguna caja se sale de su estancia ni se repite. Los tests que miran la escena esperan a que esté montada.
- Frontera: solo `home/plan/three/` importa three, y este encargo no toca `schema.ts` ni la copia.
- `npx vite build`: el trozo de entrada no crece más que el código propio nuevo. Cifras en la entrega.
- En el emulador, con `-gpu host` y la casa inventada amueblada: comparar desde arriba con el plano (mismos sitios y giros), tocar muebles y marcas con `adb shell input tap`, corregir un alto, mover un mueble en el plano y verlo cambiar, ocultar la capa, toda la casa, claro, oscuro y letra al 200 %. Veinte entradas y salidas sin que crezca la memoria.

## Ayudas externas
Impeccable (audit) sobre la pantalla del 3D con muebles, al cerrar el bloque 3.

## Trampas
- **Depende del 010.** Si su entrega dice que algo quedó fuera (tipos, imán, marcas), este plan se ajusta a lo que haya y se cuenta en la entrega.
- **El espejo y los giros.** Un giro de 90 grados en el plano con la `y` hacia abajo no es el mismo signo en three.
- **Tocar.** Con muebles encima, el toque puede caer en el mueble, en el suelo o en una pared baja. Se prueba con dedo de verdad.
- **Lo que ya funciona no se reescribe.** Paredes, cámara y gestos del 009 se usan como están.
- **Datos reales.** `src/dev/inventario.seed.ts` y `entregas/*.zip` no se abren. Todo lo de las pruebas es inventado.
- **Lo de casa, fuera.** El repo es público.
- **Nada sale del móvil.** Sin permisos nuevos ni internet.
- Los ficheros de trabajo van a la carpeta temporal de la sesión, no a `/tmp`.
- **Etiqueta de vuelta atrás** `antes-011` antes de empezar.

## Del usuario
- Nada antes de empezar.
- Después de la entrega, en su móvil: abrir la maqueta de una habitación amueblada y decir si se reconoce y se mueve con soltura.
