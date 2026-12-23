# 009 · La casa en 3D

Aprobado: 2026-12-23 · Uso semanal al empezar: 49 %

## Qué se quiere y por qué
Quien mantiene la app pidió poder ver su casa en 3D además de tener el plano con medidas. El 008 dejó el plano por plantas en Casa. Este encargo levanta de ese plano una maqueta en 3D que se gira con los dedos, sin guardar nada nuevo: lo que se ve sale siempre de las mismas tablas, así que corregir una medida en el plano cambia la maqueta.

Decidido con quien la mantiene el 23/12/2026:
- **Solo la casa.** Suelos, paredes, puertas, ventanas, pasos y escaleras. Sin muebles.
- **Una maqueta que giras.** Vista desde fuera y desde arriba, sin techo. No se pasea por dentro.

Al terminar, desde el plano se entra en «Ver en 3D», se ve la planta elegida o toda la casa apilada, se gira, se acerca y se toca una estancia para ver su nombre y sus medidas.

## Qué no entra
- Muebles, texturas realistas, techos y tejado, luz del sol por horas.
- Pasear por dentro a la altura de los ojos.
- Guardar el 3D en un fichero o sacar una imagen de él.
- Editar desde el 3D. Se corrige en el plano.
- Arrastrar estancias con imán en el plano, que el 008 dejó por valorar. Espera a que quien la mantiene diga si colocar con toques le basta (está en `ESTADO.md`).
- Tablas, columnas o cambios en la copia de seguridad.
- Las 3 dependencias con aviso de GitHub.

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026)
- El plano vive en `src/modules/home/plan/`. Medidas en milímetros enteros, `x` crece a la derecha e `y` hacia abajo (`types.ts`).
- `usePlan()` da `plan`, `locations` y `nameOf`. `placedOn(plan.shapes, floorId)` da los tramos colocados de una planta y `wallsOf(...)` (`walls.ts`) sus muros como `WallSegment` (`shapeId`, `side`, `from`, `to`, `neighborId`, `thickness`, `open`). Los muros no se guardan y no tienen altura propia.
- Altura: `Shape.height`, y si está vacía la de su planta, `Floor.height` (2500 de costumbre). `Floor.level` ordena las plantas. Cada medida lleva su origen (`measured`, `estimated`, `assumed`).
- Huecos (`Opening`): `door`, `window` y `gap`, con `side`, `offset` desde la esquina de menor coordenada, `width`, `height` y `sill`.
- Tramos: `kind` `room`, `stairs` u `outdoor`. Los de una estancia en L comparten `groupId` y el muro entre ellos viene con `open`. La escalera une plantas con `overShapeId`, `overX` y `overY`, y `floorOffsets` (`geometry.ts`) da lo que se aparta una planta de otra.
- La pantalla es `PlanScreen.tsx` (`PlanBody`), con el dibujo en SVG en `PlanStage.tsx`, la planta elegida en las preferencias (`view.ts`, clave `dosier.plano`) y un menú «El plano». Rutas en `src/modules/home/module.tsx`.
- No hay ninguna biblioteca 3D instalada. Solo existe un `import()` dinámico en toda la app (`src/core/db/capacitorDriver.ts`) y no hay `React.lazy` ni `manualChunks`. El tema sigue al sistema y ningún helper lee colores de `tokens.css` desde el código, solo tiempos (`src/core/ui/motion.ts`).
- `design.rules.test.ts` vigila las hojas `.css`, no los colores escritos en TypeScript. `tokens.contrast.test.ts` cubre los `--plan-*`.
- `TERCEROS.md` es una tabla a mano y los textos de licencia van en `licencias/`.

### La biblioteca
three.js, con licencia MIT, compatible con la GPL-3.0 del proyecto. Va empaquetada en la app, sin nada traído de internet (ni la biblioteca, ni fuentes, ni texturas). Se carga con `import()` dentro de un efecto, solo al abrir la pantalla del 3D, para que el arranque de la app no cargue con ella. La 0022 lo deja escrito, con lo que pesa el trozo nuevo y lo que pesaba y pesa el de entrada, medido con `npx vite build` antes y después.

### El modelo, aparte del dibujo
Un fichero sin three, `src/modules/home/plan/model3d.ts`, convierte el plano en una lista de piezas sencillas (suelos, trozos de pared, hojas de ventana, peldaños) en milímetros. Se prueba en Node como el resto de la geometría. Otra carpeta, `src/modules/home/plan/three/`, es la única que importa `three` y solo pinta esas piezas.

Reglas del modelo:
- **Ejes.** `x` del plano es `x`, la `y` del plano es `z` y la altura es `y`. Así la maqueta vista desde arriba coincide con el plano y no sale en espejo.
- **Paredes.** Salen de `wallsOf`, la única que deriva muros. Una pared compartida se levanta una vez, no una por cada estancia. Las exteriores crecen hacia fuera. Las esquinas quedan cerradas, sin muescas. Los tramos `open` no levantan pared.
- **Altura.** La del tramo o la de su planta. Si dos estancias vecinas tienen alturas distintas, la pared compartida toma la mayor.
- **Huecos.** La pared se parte alrededor del hueco: antepecho bajo el alféizar, dintel encima y los lados. La ventana lleva un cristal translúcido. La puerta y el paso quedan abiertos, sin hoja.
- **Exterior** (`outdoor`): suelo sin paredes.
- **Escalera** (`stairs`): peldaños que suben la altura de la planta a lo largo del lado largo del tramo. El plano no guarda hacia dónde sube, así que el sentido es de costumbre y la 0022 lo dice. No se añade ningún dato para esto.
- **Toda la casa.** Las plantas se apilan por `level`, cada una a la altura que suman las de abajo más un forjado de costumbre, y desplazadas con `floorOffsets`. El forjado es una constante nueva en `USUAL`.
- **Lo no colocado** no se dibuja. La pantalla dice cuántas estancias faltan por colocar y lleva al plano.

### La pantalla
Ruta `/hogar/plano/3d`. Se entra con «Ver en 3D», a la vista en la pantalla del plano (no escondido en el menú) y solo si hay algo colocado. Lleva:
- Los mismos chips de planta que el plano, con la misma preferencia, y uno más, «Toda la casa».
- La maqueta. Un dedo gira, dos acercan y desplazan, y un botón «Centrar» vuelve a la vista de inicio. La cámara no baja del suelo ni se aleja hasta perder la casa.
- **El interior siempre se ve.** Con las paredes a su altura, las que quedan entre la cámara y el interior tapan. El resultado que se pide es que desde cualquier giro se vea dentro, bajando o aclarando las paredes que estorban, o con un control «Paredes bajas». Cuál de las dos se decide probándolo en el emulador con el ejemplo de dos plantas, y se cuenta en la entrega.
- Los nombres de las estancias como rótulos en HTML sobre la maqueta, con las mismas reglas que el plano cuando no caben.
- Tocar una estancia abre una hoja con su nombre, ancho, fondo y altura, cada una con su origen, y «Ver en el plano».
- Estados: cargando, plano vacío, y «Este móvil no puede enseñar el 3D» si no hay WebGL o se pierde el contexto y no vuelve, con vuelta al plano.

Diseño según `DESIGN.md`. Los colores de la maqueta salen de `tokens.css` con un helper nuevo en el núcleo que lee variables CSS, hermano de los de `motion.ts`. Ningún color escrito en TypeScript, aunque el test no lo vigile hoy; si se puede, el test pasa a vigilar la carpeta `three/`. Los tonos que falten se añaden a `tokens.css` en claro y oscuro y entran en `tokens.contrast.test.ts`. La maqueta cambia de tema en vivo. Luz sencilla y sombras suaves solo si no cuestan fluidez.

Accesibilidad: el lienzo lleva nombre y un resumen en texto (plantas y estancias que se ven), y los controles son botones de verdad. Con «reducir movimiento» no hay animaciones de cámara.

Rendimiento: se pinta solo cuando algo cambia, no en bucle. Al salir de la pantalla se libera todo (geometrías, materiales, el contexto). Con el tope de 200 tramos del fichero tiene que moverse con soltura en el emulador.

### Demo
`/demo/plano3d`, con los estados de `samples.ts` que ya usa `PlanDemo.tsx`, más uno sin WebGL forzado.

## Bloques
Construcción: Opus, esfuerzo alto (geometría con muchos casos límite sobre código recién entregado). Una sesión.

1. **El modelo** · normal · `model3d.ts` con sus reglas. Tests primero.
2. **La maqueta** · normal · carpeta `three/`, carga diferida, materiales desde los tokens, luz, cámara y gestos, pintar a demanda y liberar.
3. **La pantalla** · normal · ruta, entrada desde el plano, plantas y «Toda la casa», rótulos, hoja de la estancia, estados y que el interior se vea siempre.
4. **Casos límite** · normal · sin WebGL y contexto perdido, casa grande, cambio de tema, giro de pantalla, letra al 200 %, volver atrás a mitad de carga.
5. **Demo y documentos** · rutinario · `/demo/plano3d`; decisión 0022 con la [plantilla](../../decisiones/plantilla.md); `docs/VISION.md`; `DESIGN.md`; `docs/novedades/0.11.0.md`; versión en `package.json`; fila de three en `TERCEROS.md` y su texto en `licencias/`; iconos nuevos en `src/core/ui/symbols/names.ts` con `npm run build:fonts`; y el comentario viejo de `drawing.ts`, que nombra un `PlanDrawing.tsx` que no existe.

Si se alarga, sale por este orden: las sombras y los rótulos sobre la maqueta (el nombre sigue saliendo al tocar la estancia). Se dice en la entrega.

## Cómo se comprueba
- `npm run check` en verde, sin encadenarlo con nada detrás.
- Tests nuevos del modelo:
  - Una estancia sola da un suelo y cuatro paredes con su grueso y su altura.
  - Dos estancias vecinas levantan una sola pared entre ellas, y con alturas distintas toma la mayor.
  - Una puerta descentrada en cada uno de los cuatro lados cae donde el plano dice, para cazar el espejo. Una ventana deja antepecho, dintel y cristal, y lo que suman las piezas es la pared menos el hueco.
  - Estancia en L sin pared entre sus tramos y con las esquinas cerradas. Exterior sin paredes. Lo no colocado no sale.
  - Dos plantas con escalera, apiladas a su altura y con el desplazamiento de `floorOffsets`.
  - Casos al azar, como en el 008: casas generadas en las que ninguna pieza se sale de su planta ni se repite. Donde una acción se repite por naturaleza, el test también la repite.
- Frontera, leyendo el código: solo los ficheros de `home/plan/three/` importan `three`, a esa carpeta solo se llega con `import()`, y este encargo no toca `schema.ts` ni la copia.
- `npx vite build`: three queda en un trozo aparte y el de entrada no crece más que lo que pesa el código propio nuevo. Las cifras, en la entrega.
- En el emulador, con la casa inventada de dos plantas del ejemplo: entrar desde el plano, girar, acercar, desplazar y centrar; cambiar de planta y ver toda la casa; tocar estancias; comparar una vista desde arriba con el plano en 2D (misma mano, mismas puertas); corregir una medida en el plano y ver el cambio; plano vacío; salir y entrar veinte veces sin que la memoria crezca. Claro, oscuro y letra al 200 %. Si el emulador no da WebGL, se arranca con gráficos del anfitrión o por software y se dice cuál.
- La 0.11.0 de pruebas instalada encima de una 0.10.0 con plano: todo sigue igual y el 3D sale.

## Ayudas externas
Impeccable (audit) sobre la pantalla del 3D, al cerrar el bloque 3.

## Trampas
- **El espejo.** El plano tiene la `y` hacia abajo y three la altura hacia arriba. La comparación con el 2D del apartado anterior es obligada.
- **Paredes dobles y esquinas.** `wallsOf` devuelve segmentos por lado de cada tramo. Si la pared compartida viene dos veces, se funde en el modelo, no se parchea en el dibujo.
- **Lo que ya funciona no se toca.** `walls.ts`, `geometry.ts` y el 2D se usan, no se reescriben. Si al modelo le falta algo de ellos, se añade con su test sin cambiar lo que devuelven.
- **Memoria en el móvil.** Un WebView que pierde el contexto de WebGL deja la pantalla en negro. Se trata como estado, no como fallo raro.
- **Nada sale del móvil.** Ni CDN, ni fuentes, ni telemetría de la biblioteca. Sin permisos nuevos.
- **Datos reales.** `src/dev/inventario.seed.ts` y `entregas/*.zip` no se abren. La casa de los tests y de la demo es la inventada.
- **Lo de casa, fuera.** El repo es público y `src/casaFuera.test.ts` lo vigila, también en `licencias/`.
- **El emulador** puede tenerlo otra sesión. Un AVD propio, creado y borrado en el momento, funciona. Con el PC sin memoria el `check` da rojos falsos.
- **Etiqueta de vuelta atrás** `antes-009` antes de empezar.

## Del usuario
- Nada antes de empezar.
- Después de la entrega, en su móvil: abrir el 3D de su plano y decir si se mueve con soltura y si se entiende. El emulador no dice cómo va en un móvil de verdad.
