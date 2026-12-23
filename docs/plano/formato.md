# El fichero `dosier-plan`

El plano de una casa en un fichero de texto (JSON), para traerlo a Dosier o sacarlo de él. Esta es la versión 1. Un ejemplo completo, de una casa inventada de dos plantas, está en [ejemplo.json](ejemplo.json). Cómo se hace uno, en [receta.md](receta.md).

## Lo básico

- **Todo va en milímetros**, sin decimales. Una pared de 3,42 m es `3420`.
- **`x` crece hacia la derecha e `y` hacia abajo**, como en el dibujo. El origen da igual y puede haber coordenadas negativas. Cada planta tiene el suyo.
- **Una estancia es uno o varios rectángulos**, que aquí se llaman tramos. Una estancia en L son dos tramos.
- **Un tramo es el suelo, de pared a pared, sin contar los muros.** Los muros no se escriben. Son el hueco que queda entre dos tramos, normalmente 100 mm.
- **Cada medida dice de dónde sale**, con `source`:
  - `measured`, tomada con un metro por una persona;
  - `estimated`, sacada de un plano, de fotos o de un vídeo;
  - `assumed`, la de costumbre, que nadie ha visto.

En las tablas, todo es obligatorio salvo lo que ponga «Opcional».

## El fichero

```json
{
  "format": "dosier-plan",
  "version": 1,
  "floors": []
}
```

| Campo | Qué es |
|---|---|
| `format` | Siempre `"dosier-plan"`. |
| `version` | Siempre `1`. |
| `floors` | Las plantas, al menos una. |
| `notes` | Opcional. Texto para quien lo lea; la app no lo usa. |

## Planta

| Campo | Qué es |
|---|---|
| `level` | `0` la baja, `1` la primera, `-1` el sótano. No se repite. |
| `name` | El nombre, como «Planta baja». |
| `height` | Opcional. Del suelo al techo, como medida: `{ "mm": 2500, "source": "measured" }`. Sin ella, 2500 supuesta. |
| `rooms` | Sus estancias. |

## Estancia

| Campo | Qué es |
|---|---|
| `key` | Una clave corta y propia, como `"bano-de-arriba"`. No se repite dentro de una planta. |
| `name` | El nombre, hasta 60 letras. Si coincide con el de una habitación que ya está en Dosier, casa con ella. En una escalera es opcional. |
| `kind` | Opcional. `room` (lo que se entiende si no se pone), `stairs` (escalera) u `outdoor` (patio, terraza, balcón). Las escaleras y los exteriores no suman superficie interior. |
| `pieces` | Sus tramos, al menos uno. |
| `locationId` | Solo lo escribe la app al guardar un plano, para que al traerlo case sin dudas. No lo inventes. |

**La escalera** va en las dos plantas que une, con la misma `key`. Así Dosier pone una encima de la otra y las dos plantas quedan alineadas, aunque cada una tenga su origen. Lo más cómodo es usar el mismo origen en las dos. Si la escalera solo se ha visto en una planta, en la otra se repiten sus medidas como `estimated`. Donde se sale de la escalera sin puerta va un hueco `gap`, en cada planta.

## Tramo

| Campo | Qué es |
|---|---|
| `shape` | Siempre `"rect"`. |
| `position` | La esquina de arriba a la izquierda: `{ "x": 0, "y": 0, "source": "estimated" }`. Sin ella, la estancia llega «por colocar». |
| `width` | Lo que mide de izquierda a derecha, como medida. |
| `depth` | Lo que mide de arriba abajo, como medida. |
| `height` | Opcional. Del suelo al techo, si no es la de su planta. |
| `over` | Opcional. El tramo de la planta de abajo sobre el que va: `{ "key": "escalera", "piece": 0 }`. Con la misma `key` en las dos escaleras no hace falta. Si sus esquinas de arriba a la izquierda no caen en el mismo punto, `dx` y `dy` dicen cuánto se aparta la de arriba hacia la derecha y hacia abajo. |
| `openings` | Opcional. Sus puertas, ventanas y pasos. |
| `things` | Opcional. Sus muebles y sus cosas. |

Una medida se escribe siempre entera, `{ "mm": 3420, "source": "measured" }`. Los anchos y los fondos van de 100 a 100000.

## Hueco

Cada puerta, ventana o paso se escribe **una sola vez**, en una de las dos estancias que une.

| Campo | Qué es |
|---|---|
| `side` | En qué pared del tramo está: `top`, `right`, `bottom` o `left`, tal como se ve en el dibujo. |
| `kind` | `door` (puerta), `window` (ventana) o `gap` (paso sin puerta). |
| `offset` | Desde la esquina hasta donde empieza el hueco. En `top` y `bottom` se cuenta desde la izquierda; en `left` y `right`, desde arriba. |
| `width` | El ancho del hueco. Si no se sabe, 800 una puerta, 1200 una ventana y 900 un paso, con `assumed`. |
| `height` | Opcional. El alto. De costumbre, 2030 una puerta, 1200 una ventana y 2100 un paso. |
| `sill` | Opcional. Del suelo a la parte baja del hueco. De costumbre, 900 una ventana y 0 lo demás. |
| `source` | Una sola marca para el sitio y el ancho del hueco, la de lo menos seguro. Con un ancho de metro en un sitio que nadie sabe, `assumed`. El alto y la parte baja no cuentan. |

Aquí `offset`, `width`, `height` y `sill` son números sueltos, sin `mm`.

## Mueble o cosa

Cada uno se escribe en el tramo donde está. Todo él tiene que caber en su estancia.

| Campo | Qué es |
|---|---|
| `type` | Qué es, de la tabla de abajo. Lo que no esté en ella, `other` con su nombre. |
| `name` | Opcional. Hasta 60 letras. Sin él sale el de su tipo. |
| `position` | Su **centro**, contado desde la esquina de arriba a la izquierda de su tramo: `{ "x": 1500, "y": 450, "source": "estimated" }`. |
| `width` | Lo que mide a lo largo de su espalda. En una cama, el cabecero; en un armario, las puertas. |
| `depth` | Lo que mide de la espalda al frente. |
| `rotation` | Opcional. A qué lado mira su espalda, que es el respaldo, el cabecero o lo que va contra la pared. `0` arriba (lo que se entiende si no se pone), `90` a la derecha, `180` abajo y `270` a la izquierda. |
| `height` | Opcional. El alto, si no es el de costumbre. |
| `source` | De dónde salen el ancho y el fondo. |
| `itemId` | Solo lo escribe la app en las cosas que tienes guardadas, para que al traerlo siga siendo la misma. No lo inventes. |

`width`, `depth` y `height` son números sueltos, sin `mm`. Al girar un mueble no se cambian el ancho por el fondo. Una cama de 1500 por 2000 con el cabecero a la izquierda es `"width": 1500, "depth": 2000, "rotation": 270`, y en el dibujo ocupa 2000 a lo ancho y 1500 a lo alto.

Con `width` y `depth` hace falta `source`. Sin ninguno de los dos es una marca, un punto con su nombre, para lo que importa dónde está y no cuánto ocupa.

Estos son los tipos, con lo que suelen medir. Si no sabes cuánto mide uno, pon lo de la tabla con `assumed`.

| `type` | Qué es | Ancho × fondo |
|---|---|---|
| `double-bed` | Cama de dos | 1500 × 2000 |
| `single-bed` | Cama de una | 900 × 2000 |
| `crib` | Cuna | 1250 × 650 |
| `nightstand` | Mesilla | 450 × 400 |
| `wardrobe` | Armario | 1500 × 600 |
| `dresser` | Cómoda | 1000 × 450 |
| `bookcase` | Estantería | 800 × 300 |
| `desk` | Escritorio | 1200 × 600 |
| `table` | Mesa | 1400 × 800 |
| `chair` | Silla | 450 × 500 |
| `sofa` | Sofá | 2000 × 900 |
| `armchair` | Sillón | 850 × 850 |
| `tv-stand` | Mueble de tele | 1600 × 400 |
| `tv` | Tele | 1200 × 100 |
| `fridge` | Nevera | 600 × 650 |
| `washer` | Lavadora | 600 × 600 |
| `dishwasher` | Lavavajillas | 600 × 600 |
| `stove` | Horno o placa | 600 × 600 |
| `sink` | Fregadero | 800 × 600 |
| `toilet` | Inodoro | 380 × 680 |
| `washbasin` | Lavabo | 600 × 450 |
| `shower` | Ducha | 1200 × 800 |
| `bathtub` | Bañera | 1600 × 700 |
| `rug` | Alfombra | 2000 × 1400 |
| `other` | Otro | 600 × 600 |

## Cómo se juntan dos estancias

Con un muro de 100 mm en medio, la de la derecha empieza donde acaba la de la izquierda, más 100:

```
x de la derecha = x de la izquierda + ancho de la izquierda + 100
```

Y la de abajo empieza donde acaba la de arriba, más 100. Con un muro grueso, lo que mida. Dos tramos de la misma estancia van pegados, sin nada en medio. Un patio al otro lado de una fachada, a 300.

Se considera que dos estancias comparten pared si las separan 500 mm o menos.

## Qué no vale y qué es solo un aviso

No se puede traer un fichero al que le falte algo obligatorio o que se salga de estos topes.

| Qué | Tope |
|---|---|
| El fichero entero | 1 MB y 200 tramos |
| Plantas | 20, con `level` entre -9 y 99 |
| Estancias en una planta | 100 |
| Tramos en una estancia | 20 |
| Huecos en un tramo | 40 |
| `name` y `key` | 60 letras |
| Ancho y fondo de un tramo | de 100 a 100000 |
| `height` de plantas, tramos y huecos | de 500 a 20000 |
| `width` de un hueco | de 100 a 30000 |
| Muebles y cosas | 200 en un tramo y 1000 en total |
| `width` y `depth` de un mueble | de 50 a 20000 |
| `height` de un mueble | de 5 a 10000 |
| `sill` | de 0 a 20000 |
| `offset`, y el centro de un mueble | de -100000 a 100000 |
| `x` e `y` | de -1000000 a 1000000 |

La app y `npm run plano` dicen qué falla y dónde, como `floors[0].rooms[2] (Cocina).pieces[0].width.mm: falta`.

Que dos estancias se pisen o que una puerta se salga de su pared **no impide traerlo**. Dosier lo enseña en «Por revisar» con los centímetros, y se arregla allí.

Un mueble que se salga de su estancia tampoco lo impide. Dosier lo mete dentro y dice cuánto se salía. Uno que no quepa se queda en medio y sale en «Por revisar».

Un campo que no esté en estas tablas se dice y no se usa.

## Todavía no

Solo hay rectángulos rectos. Una pared en diagonal, un techo inclinado o una media planta se aproximan con rectángulos, con sus medidas como `estimated`. `shape` está para poder añadir otras formas más adelante.
