# MVP: inventario de Hogar y Vehículos

> **Versión 0.1, entregada.** La siguiente es [V02-DOCUMENTOS.md](V02-DOCUMENTOS.md): los documentos de Vehículos y Mi casa pasan al módulo Documentos ([0009](decisiones/0009-modulo-documentos.md)).

> Primera versión de PersonalOS. Objetivo: **saber qué tengo y tener a mano sus datos y documentos**, desde el móvil y en segundos.

## Alcance

- **App Android (APK)** instalada directamente en el móvil, sin Play Store.
- **Sin servidor y sin conexión a internet**: todos los datos viven en el móvil.
- **Sin IA**: los datos se meten a mano.
- **El núcleo de la app** (adjuntos, enlaces, buscador global, copia de seguridad y ajustes), pensado desde ya para módulos de cualquier tipo. Ver [0007](decisiones/0007-app-contenedor-de-modulos.md).
- **Dos módulos**: **Hogar** y **Vehículos**, que comparten la ficha base de inventario.
- **Qué entra en el inventario lo decido yo.** No hay regla fija, solo las cosas que considere relevantes.

## Módulo Hogar

Organizado por **dos ejes**:

1. **Ubicación** (vista principal): las habitaciones de la casa, que defino yo, más dos ubicaciones especiales:
   - **Toda la casa**: instalaciones como fibra/router, cuadro eléctrico, calefacción o termo.
   - **Guardado**: trastero, altillo, armarios.
2. **Categoría** (vista secundaria). Vienen algunas de serie (electrodomésticos, electrónica, climatización, instalaciones, mobiliario, otros) y puedo añadir las mías.

Las instalaciones de la casa entran en el inventario.

Para el MVP hay **una sola vivienda**. El modelo de datos no debe impedir añadir otra en el futuro.

**Mi casa**: la vivienda en sí tiene su propia ficha, accesible desde Hogar: nombre, fecha de compra, notas y su **documentación** (escrituras, hipoteca, contratos, tasación, nota simple, seguro del hogar, justificantes…).

## Módulo Vehículos

Los vehículos del usuario (la app admite coches y motos). Cada vehículo tiene:

- **Ficha**: tipo (coche o moto), marca, modelo, versión, matrícula, número de bastidor, año, fecha de matriculación, fecha de compra, kilómetros actuales y la fecha en que se apuntaron.
- **Etiqueta ambiental de la DGT** (0, ECO, C, B o sin etiqueta), mostrada como un distintivo visual en la lista y en la ficha.
- **Dos fechas clave**: **próxima ITV** y **vencimiento del seguro**. Se muestran destacadas. Los avisos llegarán en otra fase.
- **Documentos con tipo**: permiso de circulación, ficha técnica, seguro, ITV, factura, otro.
- **Detalles libres**: combustible, potencia, datos de la póliza del seguro… (como los datos extra de las cosas).
- **Accesorios**: cosas que pertenecen al vehículo (casco, intercomunicador, portabicis…). Usan la misma ficha base que las cosas de casa.

## Ficha base (común a todo)

**Solo el nombre es obligatorio.** El resto se rellena cuando se quiera.

| Grupo | Campos |
|---|---|
| Básico | nombre*, categoría, marca, modelo, ubicación (habitación) o vehículo al que pertenece, estado |
| Compra | fecha, precio, tienda |
| Garantía | fecha de fin de la garantía. Al rellenarla, la app propone *fecha de compra + 3 años* (garantía legal en España) |
| Identificación | número de serie |
| Adjuntos | fotos (cámara o galería) y archivos (PDF), cada uno con su tipo: factura, manual, garantía, foto, otro |
| Imagen principal | una foto o ilustración que sustituye al icono en la ficha y en las listas. Es un adjunto más, marcado como principal |
| Otros | notas libres y **datos extra libres** (p. ej. pulgadas en una tele, o el modelo de filtro en una campana). Al añadir uno se sugieren los nombres usados en otras cosas de la misma categoría |

**Estado**: *en uso*, *vendido*, *regalado* o *desechado*. Lo que se vende o se tira **no se borra**: cambia de estado y queda fuera de las vistas normales, pero sigue apareciendo en el buscador.

Las cosas pequeñas que no merecen ficha propia (filtros, bombillas, consumibles) se apuntan **como datos dentro de la ficha** de la cosa a la que pertenecen.

## Pantallas

1. **Inicio**: buscador arriba, accesos a los módulos (**Hogar**, **Vehículos**) y **Próximamente**. Próximamente es un servicio del núcleo al que cada módulo aporta sus fechas: ITV y seguro de los vehículos, y garantías que vencen en los próximos 60 días.
2. **Hogar**: lista de habitaciones con el número de cosas de cada una, y opción de ver por categorías. Al entrar, la lista de cosas. Arriba, un acceso discreto a **Mi casa**.
3. **Vehículos**: lista de vehículos, mostrando la próxima ITV y el vencimiento del seguro.
4. **Ficha de cosa**: todos sus datos, los adjuntos (con visor de fotos y PDFs) y botones para editar y para cambiar el estado.
5. **Ficha de vehículo**: sus datos, documentos y accesorios. La garantía de cada accesorio se ve en su ficha.
6. **Buscador**: busca en nombre, marca, modelo, número de serie, tienda y notas de todos los módulos.
7. **Ajustes**: habitaciones, categorías y copia de seguridad.

> La garantía **no es una sección propia**: es un dato de la ficha. Se consulta en la ficha de cada cosa (vigente o vencida, y cuánto queda); en las listas se avisa cuando quedan menos de 60 días, y lo que está a punto de vencer aparece en Próximamente. No hay filtro "En garantía": se descartó por excesivo para el uso real (mirar si algo sigue en garantía cuando falla). Así no hay que crear una sección nueva cada vez que llegue un módulo.

## Meter datos

- **Alta manual** desde Hogar o Vehículos, ya colocada en la habitación o el vehículo desde el que se crea.
- **Adjuntar desde la propia ficha**: hacer foto, elegir de la galería o elegir un archivo.
- **Compartir desde otras apps**: la app aparece en el menú *Compartir* de Android. Al compartir un PDF o una foto (por ejemplo, una factura desde Gmail), la app pregunta a qué ficha va, o permite crear una nueva.

## Copia de seguridad

- **Exportar**: genera un único archivo `.zip` con todos los datos (JSON legible) y todos los adjuntos. Se guarda donde elija (por ejemplo, una carpeta sincronizada con Google Drive).
- **Importar**: restaura ese archivo en el mismo móvil o en otro.
- La app recuerda la fecha de la última copia y la muestra en Ajustes.
- La copia automática queda para más adelante.

## Fuera del MVP

IA, avisos y notificaciones, historial de mantenimiento e incidencias, web para el PC, sincronización, varias viviendas, suministros de la casa (luz, agua, internet), documentación personal, películas y series, videojuegos y decisiones de compra.

## Criterios de "hecho"

- La APK se instala en el móvil de destino y funciona sin conexión.
- Puedo dar de alta mi casa (habitaciones) y mis dos vehículos, y meter las cosas con sus documentos.
- Respondo en **menos de 10 segundos**, desde el móvil, preguntas como:
  - ¿Qué modelo de horno tengo?
  - ¿Dónde está el manual del lavavajillas?
  - ¿Sigue en garantía el lavavajillas?
  - ¿Qué documentación tengo del coche?
  - ¿Cuándo pasa la ITV el coche?
- Exporto una copia, borro la app, la reinstalo, importo la copia y está todo, adjuntos incluidos.

## Inventario inicial

La app no agrupa las habitaciones por plantas (decidido: no aporta), así que dos baños se distinguen por el nombre. El inventario inicial del usuario se preparó como una copia de seguridad fuera de git, para importarla nada más instalar la app.
