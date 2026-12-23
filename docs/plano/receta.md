# Hacer el plano de tu casa en el ordenador

En Dosier puedes medir cada estancia con el móvil en la mano y juntarlas con toques. Esta receta es la otra forma, que es pedirle a una inteligencia artificial que escriba el plano en tu ordenador y luego traerlo a la app.

**Dosier no hace nada de esto.** La app no lleva inteligencia artificial ni envía nada. Todo ocurre en tu ordenador, con la herramienta que elijas, y lo que le des sigue las normas de esa herramienta. Mira antes qué hace con lo que recibe.

## Qué puedes esperar

Hay tres formas, de más a menos de fiar.

| | Lo que das | Lo que sale |
|---|---|---|
| **1. Solo tus medidas** | El ancho y el fondo de cada estancia, y qué da a qué | Un plano tan bueno como tu metro. No sale ninguna imagen de tu casa |
| **2. Un plano que ya tengas** | La hoja de la escritura, de una reforma o del catastro | Un plano muy aproximado, que hay que comprobar |
| **3. Un vídeo** | Un paseo grabado por la casa | La distribución, bien. Las medidas y los muebles, solo aproximados |

Si puedes, usa la primera. Medir una casa entera con un medidor láser es cosa de media hora.

Del vídeo conviene saber esto. El mejor estudio que hemos encontrado se equivoca cerca de un 5 % en la escala, que son unos 18 cm en una pared de 4 m. En una prueba nuestra con un vídeo de 40 segundos de un dormitorio, sin metro, el margen que se dio fue de unos 6 cm en el lado corto y de 8 a 10 en el largo, en una habitación de unos 3 por 5 metros. Nadie lo ha comprobado aún con un metro, así que es una estimación y no un resultado. Lo que queda tapado, como el fondo de un armario o un alféizar detrás de una cortina, el vídeo no lo da.

## Lo que necesitas

- Un ordenador con una herramienta de inteligencia artificial que pueda leer ficheros y escribirlos. Para el vídeo, además, que vea imágenes y que tenga `ffmpeg`.
- Los ficheros [formato.md](formato.md), [ejemplo.json](ejemplo.json) e [instrucciones-ia.md](instrucciones-ia.md).
- Para comprobar el resultado en el ordenador, [Node 24](https://nodejs.org) y el código de Dosier, con `npm ci` hecho. Si no quieres instalar nada, puedes saltarte esa parte, porque la app comprueba el fichero igual al traerlo.

## 1. Prepara lo que le vas a dar

**Con tus medidas.** Escribe o dicta una línea por estancia, con el ancho y el fondo de pared a pared, y lo que tiene a cada lado. Por ejemplo:

> Planta baja. Entro por el zaguán, que mide 4,60 de ancho y 2,20 de fondo. Enfrente está el taller, 4,60 por 3,80, con una puerta a la izquierda. A la derecha del zaguán, la escalera. A la derecha del taller, el lavadero, 2,10 de ancho.

Ancho es de izquierda a derecha y fondo es hacia delante, siempre mirando la casa desde el mismo sitio, aunque estés en otra habitación. Es lo que más confunde.

**Con un plano.** Una foto recta o el PDF. Tapa antes los nombres, la dirección y la referencia catastral.

**Con un vídeo.** Graba así:

- Un vídeo por planta, despacio y con luz. En cada estancia, una vuelta completa desde el centro y otra desde una esquina.
- Al entrar en cada estancia, enfoca un papel con su nombre. La herramienta mira fotogramas sueltos y no oye lo que digas.
- Deja a la vista algo de tamaño conocido. Lo mejor es un metro abierto en el suelo o una hoja de papel A4 (297 por 210 mm) pegada en la pared.
- Que se vean las puertas abiertas y lo que hay al otro lado, para saber qué da a qué.
- Recoge antes lo que no quieras enseñar. Que no salga nadie.
- Mide con el metro al menos una pared larga de cada planta. Es lo que más mejora el resultado.

## 2. Pídele el plano

Dale los tres ficheros y lo que has preparado, y dile:

> Lee `instrucciones-ia.md`, `formato.md` y `ejemplo.json`. Escribe el plano de mi casa en `mi-plano.json` con lo que te doy. Si falta algo que cambie el plano, pregúntamelo todo junto antes de empezar.

**Con los muebles.** Si los quieres también, añade esto:

> Pon además los muebles grandes de cada estancia, con el apartado «Los muebles» de `instrucciones-ia.md`.

Con el vídeo o con tus medidas salen en su pared y con un tamaño aproximado, y luego los arrastras en la app hasta su sitio. En un plano de obra no suelen venir. Lo que tienes guardado en Dosier, como la tele o la lavadora, no lo conoce la herramienta. Eso se marca en la app, desde la ficha de cada cosa.

## 3. Compruébalo en el ordenador

En la carpeta del código de Dosier:

```
npm run plano -- mi-plano.json
```

Dice «Vale» con las estancias y los metros de cada planta, o qué falla y dónde. Si falla, pásale el mensaje a la herramienta y que lo corrija. Los avisos de «Para mirar» no impiden traerlo.

Para verlo dibujado, `npm run dev` y abre `http://localhost:5173/hogar/plano/importar`. Elige el fichero y compáralo con tu casa. Mira sobre todo que **no esté en espejo**, porque es el fallo que menos se nota. Ponte en la puerta de la calle y comprueba que lo que tienes a la derecha está a la derecha.

## 4. Tráelo a la app

1. Pasa `mi-plano.json` al móvil como quieras, por cable, por Drive o enviándotelo.
2. En Dosier, entra en Casa › Plano de la casa › Traer un fichero. Si ya tienes un plano, está en los tres puntos de arriba. También puedes pegar el texto.
3. Mira cómo queda. Ahí puedes voltearlo o girarlo, decir con qué habitación tuya casa cada estancia y, si nada está tomado con metro, ajustar la escala midiendo una sola pared.
4. Si vienes de un plano con muebles, los que habías puesto en esas plantas se quedan con el plano de antes. Tus cosas guardadas no se pierden. Van a su habitación o a «Por colocar».
5. Si el fichero dice que hay medidas tomadas con metro, te preguntará si las tomaste tú. Con un «No», quedan por comprobar.

Traerlo sustituye a las plantas que vengan en el fichero. El plano de antes se puede recuperar desde los tres puntos, hasta que traigas otro.

## 5. Pasa el metro

«Por comprobar» tiene la lista de lo que nadie ha medido. Toca cada una con el metro en la mano. Si coincide, un toque; si no, escribes la buena, dices hacia qué lado crece y lo que haya detrás se corre con ella. Empieza por las paredes largas.
