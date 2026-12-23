# 0022 · La casa en 3D

- **Estado:** Aceptada
- **Fecha:** 2026-12-23

## Contexto

El plano de la casa ([0021](0021-el-plano-de-la-casa.md)) ya guarda las medidas. Se quería ver la casa en 3D, como una maqueta sin techo que se gira con los dedos, sin guardar nada nuevo y sin que nada salga del móvil.

## Decisión

**Se pinta con three.js** (licencia MIT), empaquetada en la app, sin nada traído de internet. Se pide con `import()` solo al abrir la maqueta. Medido con `npx vite build`, el trozo nuevo pesa 532 kB (132 kB comprimido). El de entrada pasa de 793 a 817 kB (de 249 a 258 kB comprimido), y esa subida es código propio.

**No se guarda nada nuevo.** La maqueta sale siempre de las tablas del plano. No hay tablas ni columnas nuevas y la copia de seguridad no cambia. Solo se recuerda en las preferencias qué planta se mira, como en el plano.

**El modelo va aparte del dibujo.** `model3d.ts` convierte el plano en cajas, sin la biblioteca, y se prueba en Node. Cada planta se corta en cuadrícula, y así una pared compartida se levanta una vez, las esquinas cierran y ninguna caja pisa a otra. Las paredes siguen saliendo de `walls.ts`. Solo la carpeta `three/` importa three, y lo vigila `boundary.test.ts`.

**La cámara y los gestos son propios** (`camera3d.ts`), no los controles que trae three. Son pocas cuentas, se prueban sin pantalla y las usan también los rótulos y los toques.

**El interior siempre se ve.** Bajan a 40 cm las paredes que tapan algo desde donde se mira. Los tabiques entre dos estancias van siempre bajos. Las fachadas del fondo se ven enteras.

**Algunas cosas son de costumbre**, porque el plano no las dice.

- El forjado entre plantas mide 300 mm (`USUAL.slab`).
- La escalera sube hacia la derecha o hacia abajo del plano, porque el plano no guarda el sentido. Si son varios tramos, sube del primero al último.
- La última planta es donde se llega, así que la escalera a la que llega la de abajo no sube. Con toda la casa a la vista, donde llega una escalera hay hueco en el suelo.
- Dos estancias que se tocan sin muro llevan una pared fina de 60 mm.

**Sin sombras.** En un emulador no se puede medir lo que cuestan, y se quedaron fuera por prudencia.

**Se pinta solo cuando algo cambia**, nunca en bucle. Al salir se suelta todo, también el contexto gráfico.

**Si el móvil no puede, se dice.** Cuando no tiene WebGL 2, o el sistema se lleva el dibujo y no lo devuelve en 4 segundos, sale el aviso y queda la lista de estancias.

## Alternativas valoradas

- **Un botón «Paredes bajas»**: pide un paso más y quita las ventanas de la vista.
- **Paredes transparentes**: descartadas a favor de bajar solo las que tapan.
- **Los controles de cámara de three**: las cuentas propias se prueban sin pantalla y sirven también para los rótulos y los toques.

## Consecuencias

- Corregir una medida en el plano cambia la maqueta.
- La app pesa más, aunque la biblioteca no se carga hasta abrir la maqueta.
- Desde la maqueta no se edita nada.
- Un emulador no dice con qué soltura se mueve en un móvil de verdad.
