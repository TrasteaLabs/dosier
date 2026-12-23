# 0023 · Muebles y cosas en el plano

- **Estado:** Aceptada
- **Fecha:** 2026-12-23

## Contexto

El plano de la casa ([0021](0021-el-plano-de-la-casa.md)) y su maqueta ([0022](0022-la-casa-en-3d.md)) solo tenían paredes. Se quería ver en el plano los muebles y dónde está cada cosa guardada, moverlos con el dedo e ir de la cosa a su sitio y al revés.

## Decisión

**Una tabla de Casa, `home_plan_things`** (migración 2, `HOME_BACKUP_VERSION` 2). El centro de cada cosa se cuenta desde la esquina de su tramo, y así se mueve con su estancia al colocarla o corregirla. Sin tramo está «Por colocar». El catálogo está en el código (`things.ts`), con las medidas y el alto de costumbre de cada tipo, marcadas como supuestas. Un tipo desconocido es una caja.

**La cosa guardada va en `item_id`, no en los enlaces del núcleo.** Es el mismo patrón que `location_id` en los tramos. La relación es de uno a uno, lleva una posición y el inventario no necesita saber del plano. Tampoco importa nada de Casa, que aporta su bloque de la ficha por el punto `Whereabouts` de `InventoryModuleConfig`.

**Una cosa guardada sale una sola vez.** Sin tamaño es una marca con su icono. Lo vendido, regalado, tirado o borrado deja de verse, sin borrar su fila.

**La habitación de la ficha nunca cambia sola.** Si una cosa acaba en otra habitación, se pregunta. Si la respuesta es que no, o si se cambia después en la ficha, la diferencia sale en «Por revisar» con las dos opciones. La respuesta no se guarda. Lo que es de toda la casa y lo que no tiene habitación en su ficha no avisa.

**Solo se arrastra lo elegido.** Lleva encima un asidero que se queda con el dedo, y se pega a las paredes y a los lados de otros muebles.

**Al traer un fichero**, en las plantas que sustituye, los muebles sueltos se quedan con el plano de antes y las cosas guardadas pasan a la estancia de su habitación o a «Por colocar». El fichero `dosier-plan` sigue en la versión 1, con un campo opcional, `things`. Una app anterior lo lee y dice que no lo usa.

**Las copias.** El formato `personalos-backup` no cambia de nombre. Una copia de antes entra y deja el plano sin cosas. Una copia de la 0.12 no entra en la 0.10 ni en la 0.11: dicen que es de una versión más nueva y no tocan nada, tenga cosas o no.

## Alternativas valoradas

- **Los enlaces del núcleo**: no llevan posición ni hacen falta vistos desde el inventario.
- **Coordenadas de la planta en vez del tramo**: al mover una estancia habría que mover una a una sus cosas.
- **Arrastrar sin elegir antes**: choca con desplazar el plano.
- **Cambiar la ficha sola**: un arrastre por error cambiaría dónde está una cosa sin decirlo.

## Consecuencias

- Desde una cosa se llega a su sitio en el plano y desde el plano a su ficha.
- Las dos habitaciones de una cosa, la de la ficha y la del plano, pueden no coincidir hasta que se revisa.
- Para volver a una versión anterior a la 0.12 hace falta una copia hecha antes de actualizar.
- La maqueta en 3D todavía no los enseña.
