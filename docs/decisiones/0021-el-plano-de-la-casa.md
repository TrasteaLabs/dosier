# 0021 · El plano de la casa

- **Estado:** Aceptada
- **Fecha:** 2026-12-23

## Contexto

Se quería tener en Dosier el plano de la casa, con medidas, y más adelante una vista en 3D. Un vídeo solo no da medidas de fiar y, en un móvil Android sin LiDAR, sacar las paredes con la cámara sigue sin resolverse.

## Decisión

**El plano son datos propios**, no una imagen ni un modelo en 3D. Se corrige medida a medida, se comprueba y de él salen el dibujo, los avisos y, en el encargo 009, el 3D.

**Casa estrena datos.** Módulo de datos `home`, migración 1 y versión 1 de su copia, con tres tablas, `home_floors` (plantas), `home_room_shapes` (tramos) y `home_openings` (puertas, ventanas y pasos). Todo en milímetros enteros. Las habitaciones siguen siendo del inventario y el plano solo las referencia.

**Cada medida lleva su marca**, que es `measured` (tomada con metro), `estimated` (sacada de un vídeo, unas fotos o un plano sin comprobar) o `assumed` (valor de costumbre que nadie ha visto).

**Los muros no se guardan.** Son el hueco entre tramos. Los saca una sola función (`walls.ts`), que usan el dibujo y los avisos y usará el 3D, para que no puedan contradecirse.

**Cada planta tiene su origen.** No se confía en un origen común. `over_shape_id` dice qué tramo de la planta de abajo tiene debajo, normalmente la escalera, y con eso se alinean. `over_x_mm` y `over_y_mm` apuntan lo que se aparta una esquina de la otra cuando se corrige una de las dos por ese lado, para que nada más se mueva.

**Al corregir, cada estancia conserva su muro.** Crecer o encoger una medida empuja lo que hay más allá, y solo lo justo para que siga a la misma distancia de lo que tiene delante. Así, pasar el metro por dos estancias alineadas no corre dos veces a la vecina. Una distancia tomada con metro se conserva desde la esquina en que se midió.

**Una estancia en L son varios tramos con el mismo `group_id`.** La columna no estaba en el plan del encargo. Se añadió porque a un tramo «solo en el plano» no lo une a los demás ninguna habitación.

**Solo rectángulos**, por ahora. Lo demás se aproxima y se marca como estimado.

**El fichero es `dosier-plan`, versión 1**, en JSON, con un validador propio y único que usan la app, los tests y `npm run plano`.

**Importar sustituye plantas enteras**, todo o nada. Lo anterior se puede recuperar hasta la siguiente importación.

**La inteligencia artificial se queda fuera de la app.** Se usa en el PC para escribir el fichero, con una receta pública en [docs/plano/](../plano/).

## Alternativas valoradas

- **Guardar una imagen del plano**: no se puede corregir una medida ni levantar nada de ella.
- **Guardar un modelo en 3D**: pesa, no se edita en el móvil y no dice qué está medido y qué no.
- **Inteligencia artificial o cámara dentro de la app**: exige internet o no da medidas de fiar.
- **Mezclar un fichero con el plano estancia a estancia**: habría que decidir en cada choque cuál vale.

## Consecuencias

- Una copia de seguridad con plano que se trae en una versión anterior a la 0.10 entra sin el plano y sin avisar.
- Traer una copia antigua en la 0.10 deja el plano vacío.
- El plano dice cómo es la casa y dónde está cada cosa, y viaja en la copia, que no va cifrada.
- El fichero exportado tampoco va cifrado.
- La migración 1 de `home` ya no se edita. Lo que falte irá en una migración nueva.
