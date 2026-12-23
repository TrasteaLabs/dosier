# Visión de Dosier

> Antes se llamaba PersonalOS. Documento vivo: se actualiza cuando cambia la idea, no cuando cambia el código.

## Qué es

Con palabras de su autor: «un archivador digital de todo lo que te rodea que requiera tener almacenado algún documento o información que en algún momento te puede ser relevante, y tenerlo todo centralizado en el mismo sitio, organizado y con acceso a esos documentos […] como una carpeta digital».

La casa, los vehículos, los papeles de cada persona y lo que venga después son **cosas alrededor de las cuales se guardan papeles y datos**. Dosier no pretende organizar toda la vida personal: guarda lo que conviene tener a mano el día que hace falta.

Es una app de Trastea Labs, con el código abierto (GPL-3.0) y para quien quiera usarla: nada de datos ni nombres de casa en la app ni en el repositorio ([0017](decisiones/0017-publicar-en-trastea-labs.md)). Queda fuera todo lo relacionado con el trabajo.

## La idea de fondo

- **Una app, varios módulos.** Dosier es un contenedor de módulos independientes (Casa, Vehículos, Documentos y los que vengan). Cada módulo tiene sus propios datos y pantallas. La app les da servicios comunes: buscador, adjuntos, copia de seguridad, enlaces entre módulos, avisos en el móvil y, más adelante, IA. Ver [0007](decisiones/0007-app-contenedor-de-modulos.md).
- **Todo se puede enlazar.** Un papel se vincula a una cosa del inventario o a un vehículo, y se ve desde los dos lados, en el bloque «Papeles» de la ficha.
- **La base es el inventario.** Las cosas de casa y los vehículos, cada uno con su formato, y con personas en toda la app (de quién es cada cosa, vehículo o papel). Sirve aunque no haya un papel detrás.
- **Los papeles personales, por tipo.** El módulo Documentos guarda los papeles que no son de ninguna cosa (salud, identidad, banco, seguros…), ordenados por tipo y con filtro por persona. Sin carpetas ni bandeja. Ver [0009](decisiones/0009-modulo-documentos.md) y [0015](decisiones/0015-guardar-facil.md).
- **Las cosas son un objeto y su placa de datos.** La ficha enseña la foto y sus datos (marca, modelo, número de serie) y crece solo con lo que el usuario quiera añadir: compra, garantía, papeles, enlaces… En los vehículos, también su historia (mantenimiento, averías, kilómetros); para las cosas de casa, queda para más adelante.
- **Meter datos tiene que costar poco.** Si no, el archivador se abandona. Esto pesa más que cualquier función avanzada: guardar es un toque y una foto o un nombre, y lo que queda a medias se marca «por completar» solo cuando el usuario lo decide.
- **Los datos son del usuario y deben sobrevivir a la app.** Hay copia de seguridad y exportación a formatos abiertos desde la primera versión.
- **Crecer paso a paso.** Cada fase tiene que ser útil por sí sola antes de pasar a la siguiente.

## Hoja de ruta (orientativa)

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Visión, MVP y decisiones escritas | Hecho |
| 1 · MVP (0.1) | App Android local: **Hogar** + **Vehículos**, documentos, garantías, buscador y copia de seguridad. Ver [MVP.md](MVP.md) | Hecho |
| 2 (0.2) | **Documentos**: carpetas como las de casa, personas, escáner y bandeja de entrada (carpetas y bandeja, superadas en la 0.4). Ver [V02-DOCUMENTOS.md](V02-DOCUMENTOS.md) | Hecho |
| 3 (0.3) | **Dosier en Cristal**: el nombre nuevo, el icono y la app entera en el lenguaje de diseño de la casa, con lo próximo que vence como protagonista de Inicio. Ver el encargo 001 y [0014](decisiones/0014-diseno-cristal.md) | Hecho |
| 4 (0.4) | **Guardar fácil**: «Añadir» en un toque, «Por completar», la ficha como objeto con su placa de datos, personas en toda la app, Documentos por tipo sin carpetas y papeles vinculados que se ven desde los dos lados. Ver el encargo 002 y [0015](decisiones/0015-guardar-facil.md) | Hecho |
| 5 (0.5) | **Vehículos a fondo**: historial de mantenimiento, kilómetros en el tiempo y averías; y **avisos en el móvil** cuando algo vence (ITV, seguro, garantías, papeles que caducan). Ver el encargo 003 y [0016](decisiones/0016-historial-y-avisos-locales.md) | Hecho (0.5.0) |
| 6 (0.6) | **Publicación** en Trastea Labs (encargo 004): identificador `com.trastealabs.dosier`, actualizador desde GitHub, mudanza por la copia, licencia GPL-3.0 y documentos públicos (parte 1); clave nueva, repositorio público y primera versión publicada (parte 2) | Hecho |
| 7 (0.7) | **Nada se pierde** (encargo 005): los errores se ven, la copia de seguridad por trozos con «Guardar como» y recordatorio, «Recuperar» al cerrar una hoja sin guardar y «Deshacer» al quitar, las cuentas de los vehículos (ITV, kilómetros del año), lo vencido se resuelve desde la lista y lo compartido entra sin duplicarse | Hecho |
| 8 (0.8) | **A mano** (encargo 006): Inicio nombra lo primero que vence, el vehículo dice qué le toca, los papeles se ven por su primera página, se ordenan y se envían ([0019](decisiones/0019-ver-ordenar-y-enviar-papeles.md)), entran varios de una vez, el buscador encuentra todo lo que promete y lo vendido o desechado queda en «Ya no están» | Hecho |
| 9 (0.9) | **El seguro** (encargo 007): cada vehículo con su seguro año a año, «Renovar» con su papel y los años anteriores ([0020](decisiones/0020-el-seguro-ano-a-ano.md)), el buscador por compañía y póliza, el próximo aviso y uno de prueba en Ajustes y, de una avería resuelta, su reparación | Hecho |
| 10 (0.10) | **El plano de la casa** (encargo 008): en Casa, las estancias por plantas con sus medidas, puertas y ventanas, qué falta por comprobar con el metro, y traer y guardar el plano en un fichero ([0021](decisiones/0021-el-plano-de-la-casa.md)) | Hecho |
| 11 (0.11) | **La casa en 3D** (encargo 009): la vista en 3D a partir de las medidas del plano, para girarla por plantas o entera ([0022](decisiones/0022-la-casa-en-3d.md)) | Hecho |
| 12 (0.12) | **El plano vivo** (encargo 010): muebles y cosas guardadas en el plano, que se arrastran a su sitio, y desde la ficha de una cosa se ve dónde está ([0023](decisiones/0023-muebles-y-cosas-en-el-plano.md)) | Hecho |
| 13 | **IA con Gemini**, opcional: escaneas un papel o haces una foto y la app propone tipo, persona y datos. Ver [0011](decisiones/0011-ia-con-gemini.md) | Pendiente |
| 14 | **Copia en Google Drive**, automática y legible desde el PC. Ver [0010](decisiones/0010-copia-en-google-drive.md) | Pendiente |
| 15 | **Web para el PC**: requiere sincronizar los datos del móvil (por Google Drive, aprovechando la fase 14, o con un servidor pequeño) | Pendiente |
| 16 | **Preguntas en lenguaje natural** sobre todo el archivador («¿qué sigue en garantía?», «¿cuándo caduca el pasaporte?») | Pendiente |

Las fases 5 y 6 van en ese orden. La IA y Drive llegan después de publicar, y el orden de las fases 13 a 16 no está fijado: se decidirá según el uso real. Las ideas aparcadas de abajo siguen aparcadas.

## Ideas de módulos futuros

Apuntadas para no perderlas. No están priorizadas ni diseñadas.

- **Seguimiento de precios**: una lista de artículos que interesan, con su historial de precio, para saber si ahora están caros o baratos y recibir un aviso cuando bajen.
  - **Encaja con el resto**: al comprar, el artículo pasa al inventario con el precio, la tienda y la fecha ya rellenos.
  - **Requiere resolver antes**: quién consulta los precios. El móvil solo no lo hace de forma fiable, porque ColorOS cierra las tareas en segundo plano y las tiendas (sobre todo Amazon) bloquean que se lean sus páginas de forma automática. Opciones: una tarea programada en la nube (por ejemplo, GitHub Actions), un servicio con API (Keepa para Amazon) o un servidor propio. Rompe el «sin servidor» de [0001](decisiones/0001-app-android-local-sin-servidor.md), así que llevará su propia decisión.
