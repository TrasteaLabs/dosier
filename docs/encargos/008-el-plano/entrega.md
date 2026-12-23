# 008 · Entrega

2026-12-23 · en `main` (de3abdf) · vuelta atrás: etiqueta `antes-008`

## Qué hace ahora
En Casa hay un «Plano de la casa» por plantas. Se miden el ancho y el fondo de cada estancia y se juntan con toques, con sus puertas, ventanas, pasos y escaleras. Cada medida dice si está tomada con metro, a ojo o es la de costumbre, y «Por comprobar» lista lo que falta. Al corregir una, lo de al lado se corre con ella. El plano también se trae de un fichero, se guarda en uno, y en `docs/plano/` está la receta para que una inteligencia artificial lo escriba en el ordenador. El buscador encuentra las estancias y cada habitación enseña sus medidas.

## Cómo verlo
1. Hacer una copia en Ajustes › Copia de seguridad, y después instalar la beta de la 0.10.0 desde Ajustes › Actualizaciones, con «Recibir versiones beta» encendido.
2. Casa › Plano de la casa › Medir la primera estancia. La segunda sale en «Por colocar».
3. Para el fichero, [receta.md](../../plano/receta.md) y luego Casa › Plano de la casa › Traer un fichero.

Capturas, con una casa inventada: [plano-claro.jpg](plano-claro.jpg), [plano-oscuro.jpg](plano-oscuro.jpg), [colocar-claro.jpg](colocar-claro.jpg)

## Comprobado
- `check`: 55 ficheros, 611 pruebas pasadas y 1 saltada.
- En el emulador (Android 16), con una casa inventada: medir, colocar, girar, mover, corregir, puertas y ventanas, estancia en L, dos plantas con escalera, pellizco y arrastre, traer el ejemplo desde Descargas y pegado, recuperar el anterior, guardar y volver a traer. Copia, app vacía y traerla, todo igual. La 0.10.0 encima de una 0.9.0 con habitaciones deja Casa como estaba, con la fila nueva y el plano vacío. Claro, oscuro y letra al 200 %.
- TalkBack no se ha encendido. Se ha leído lo que la app le entrega, y la lista dice cada estancia con sus medidas.
- La receta, de punta a punta: un agente que solo tenía los documentos, unas medidas dictadas y un plano dibujado, todo inventado, escribió un fichero que el validador aceptó a la primera y con la geometría exacta. Lo que le resultó confuso está aclarado. La vía del vídeo no se ha probado.
- Auditoría de Impeccable: nada grave.
- Revisión, dos vueltas. En la primera, un bloqueante: corregir dos estancias alineadas corría dos veces a la vecina. También se arregló que corregir la escalera de abajo descolocaba la planta de arriba, que una distancia tomada con metro podía cambiar, que la app podía guardar un fichero que ella misma rechazaba y que un fichero malicioso podía colgarla. En la segunda, ningún bloqueante. De lo que quedó, están arreglados los tramos en L, los tabiques finos, los nombres al deshacer y recuperar, y el aviso al colocar.
- Esos últimos arreglos no han tenido una tercera revisión. Se han probado con tests y con 18.000 casas al azar, corregidas en cualquier orden y creciendo hacia la derecha, y todas acabaron en su medida exacta.

## Pendiente
- Del usuario: la copia antes de instalar; medir y colocar dos o tres estancias y decir si colocar con toques basta; pasar la receta con su casa en el ordenador.
- En el móvil real (el emulador no lo ve): con qué tipo llega el fichero desde Drive o por mensajería. Si no se deja elegir, «Pegar el texto» sirve igual.
- Queda sin arreglar, y es raro: al encoger un tramo de una L, el otro puede pisar a su vecina, con aviso, hasta que se corrige ella. Y si se corrige la escalera de abajo hacia la izquierda, se trae otra planta baja, se corrige también la suya y se recupera la anterior, la planta de arriba puede quedar corrida.
- Para más adelante: GitHub avisa de 3 dependencias con fallos moderados. Con el servidor de desarrollo, la base de datos falla en el emulador («Connection personalos already exists»); con la app instalada no pasa.

## Decisiones tomadas por el camino
- No se ha recortado nada del plan. Girar, pegar el texto y ajustar la escala entran.
- Tres columnas que el plan no traía. `group_id` une los tramos de una estancia que solo está en el plano. `over_x_mm` y `over_y_mm` apuntan lo que se aparta una planta de otra al corregir la escalera. Decisión [0021](../../decisiones/0021-el-plano-de-la-casa.md).
- Al corregir solo se corre lo que toca, y lo justo para conservar el muro. El plan decía «lo que queda más allá», y así se movía de más.
- Un fichero admite 200 tramos como mucho, y se enseñan hasta 30 avisos.
- La vista previa ofrece añadir de golpe a tus habitaciones las que no casan. El texto pegado puede venir envuelto en lo que diga el chat.
- «Guardar como» necesitó un cambio pequeño en el complemento de Android, para admitir ficheros que no son `.zip`.

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 6, pruebas y arreglos | construcción | Opus |
| 7 y 8 | rutinario, repasado por la construcción | Sonnet |
| Probar la receta | un agente | Sonnet |
| Revisión, dos vueltas | revisor | Opus |

Reparto por modelo (de `consumo.py`): Opus 96 % (18 % en el revisor), Sonnet 4 % · Uso semanal: 47 % → 48 %, contando lo que gastaran otras sesiones

## Para la casa
- Los tests corregían una sola estancia, y el fallo grave salía al corregir la segunda. Donde una acción se repite por naturaleza, el test también la repite.
