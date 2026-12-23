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
| `height`, en todas partes | de 500 a 20000 |
| `width` de un hueco | de 100 a 30000 |
| `sill` | de 0 a 20000 |
| `offset` | de -100000 a 100000 |
| `x` e `y` | de -1000000 a 1000000 |

La app y `npm run plano` dicen qué falla y dónde, como `floors[0].rooms[2] (Cocina).pieces[0].width.mm: falta`.

Que dos estancias se pisen o que una puerta se salga de su pared **no impide traerlo**. Dosier lo enseña en «Por revisar» con los centímetros, y se arregla allí.

Un campo que no esté en estas tablas se dice y no se usa.

## Todavía no

Solo hay rectángulos rectos. Una pared en diagonal, un techo inclinado o una media planta se aproximan con rectángulos, con sus medidas como `estimated`. `shape` está para poder añadir otras formas más adelante.
