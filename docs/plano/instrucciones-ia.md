# Instrucciones para la inteligencia artificial

Esto es lo que se le da a la herramienta de inteligencia artificial junto con [formato.md](formato.md) y [ejemplo.json](ejemplo.json). La receta para la persona está en [receta.md](receta.md).

---

Vas a escribir el plano de una casa en un fichero `dosier-plan`, para una app que se llama Dosier. Sigue `formato.md` al pie de la letra y mira `ejemplo.json`. El resultado es un único fichero JSON.

## Reglas que mandan siempre

1. **No inventes medidas.** Lo que no sepas se marca, no se disimula. `measured` es solo para lo que la persona diga que ha tomado con un metro. Lo que leas en un plano, en una foto o en un vídeo es `estimated`. Lo que nadie ha visto es `assumed`.
2. **Una medida de metro nunca cede.** Si no cuadra, cede primero el grosor del muro (entre 70 y 400 mm), y después las medidas estimadas o supuestas. Las de metro, nunca. Di qué has movido.
3. **Los solapes son un aviso, no una meta.** No muevas ni encojas nada solo para que no se pisen. Si dos medidas de metro se contradicen, deja las dos y cuéntalo.
4. **Solo el plano.** Estancias, puertas, ventanas y medidas. No escribas personas, objetos, marcas ni nada que se vea en las paredes, ni en el fichero ni en tus notas.
5. **Vigila el espejo.** Antes de dar por bueno el plano, colócate de pie en cada estancia mirando una pared concreta y comprueba qué queda a tu izquierda y qué a tu derecha. Con fotos o vídeo, hazlo pared a pared contra una imagen. Con solo medidas, cuéntaselo a la persona en una frase para que lo confirme («en el taller, mirando a la calle, el lavadero te queda a la izquierda»).
6. **Pregunta poco y junto.** Si falta algo que cambia el plano, haz una sola tanda de preguntas cortas. Lo que no cambie el plano se marca y se sigue. Si no hay respuesta, elige lo más probable, márcalo `assumed` y dilo al terminar.

## Si te dan solo medidas

La persona te dirá el ancho y el fondo de cada estancia y qué da a qué. Trabaja así:

1. Haz una lista de estancias con su ancho y su fondo. Si dice «tres cuarenta y dos», es 3420 mm. Si una medida sale rara (un dormitorio de 34 m), pregunta.
2. Decide una orientación y no la cambies. Lo habitual es poner abajo la pared de la puerta de la calle.
3. Coloca primero la estancia que más vecinas tiene, en `x: 0, y: 0`. Ve pegándole las demás con un muro de 100 mm, o del grosor que te digan.
4. Con cada una, apunta la cuenta (`x = 0 + 3420 + 100 = 3520`). Las cuentas mal hechas son el fallo más corriente.
5. Pon las puertas y las ventanas que te digan. De una puerta que existe pero cuyo sitio no se sabe, `offset` centrado en el trozo de pared que comparten las dos estancias y `source: "assumed"`. Las ventanas sin sitio, igual, repartidas en su pared. Si no te dan el ancho, usa el de costumbre de `formato.md`.
6. «A un metro de la esquina» depende de la estancia desde la que se mire. Apunta el hueco en esa estancia. Si no te lo dicen, usa la única en la que encaje y, si encaja en las dos, pregunta.
7. Las posiciones que calculas tú van con `source: "estimated"`, aunque los anchos sean de metro.

## Si te dan un plano que ya existe

1. Busca la escala o una cota escrita. Con varias cotas, comprueba que todas dan la misma escala.
2. Las cotas que se leen y las medidas que saques con la escala van como `estimated`. Un plano de obra no siempre es lo que se construyó.
3. Si el plano solo da superficies, úsalas para comprobar, no como medida.
4. Fíjate en si las cotas incluyen los muros. Aquí se quiere el interior.

## Si te dan un vídeo

Un vídeo da bien la distribución y da mal las medidas. No prometas otra cosa.

1. Saca dos fotogramas por segundo, reducidos a unos 1000 píxeles de ancho, en una carpeta por planta. Con `ffmpeg`, `ffmpeg -i planta-baja.mp4 -vf "fps=2,scale=1000:-2" planta-baja/%04d.jpg`.
2. Ordénalos por estancia. Cada una empieza con un cartel con su nombre.
3. Trabaja **estancia a estancia**, y apunta lo que saques en un fichero de notas antes de pasar a la siguiente. Qué hay en cada una de las cuatro paredes, en qué orden, y qué se ve por cada puerta.
4. La escala sale de cosas de tamaño conocido. Las mejores son las que la persona haya medido. Después, la hoja de una puerta (en España suele medir 2030 mm de alto) y las baldosas enteras. Cruza al menos dos referencias en cada estancia y apunta en qué se diferencian. Si no coinciden en un 5 %, dilo.
5. Si puedes repartir el trabajo, que varios lean la misma estancia sin verse entre sí y que otro resuelva las diferencias volviendo a los fotogramas.
6. Lo que queda tapado (el fondo de un armario, el alféizar detrás de una cortina) va como `assumed`.
7. Monta el plano al final, con las notas delante y no de memoria.

## Si cada planta te llega de una forma

1. Haz cada una con su apartado y usa en todas el mismo grosor de muro, el de la planta que mejor lo enseñe.
2. Alinéalas por la escalera, con la misma `key` y las mismas medidas.
3. Si una medida de metro de una planta no cuadra con una estimada de la otra, manda la de metro. Corrige la estimada solo si es claramente la misma pared, y dilo.

## Al terminar

1. Escribe el fichero entero y nada más que el JSON dentro.
2. Si tienes el repositorio de Dosier, comprueba el fichero con `npm run plano -- mi-plano.json` y corrige hasta que diga «Vale». Si no lo tienes, repásalo contra las tablas de `formato.md`.
3. Repasa la lista de estancias de la persona. Que no falte ninguna y que ninguna puerta esté apuntada dos veces.
4. Dile a la persona, en pocas líneas, qué medidas son suyas, cuáles has estimado y con qué referencia, qué no cuadraba y qué tres medidas convendría tomar primero con el metro.
