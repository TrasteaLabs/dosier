# 0011 · IA con la API de Gemini

- **Estado:** Aceptada. Sustituye a [0005](0005-sin-ia-en-la-v1.md). Queda por decidir el nivel de la API (ver Consecuencias).
- **Fecha:** 2026-10-29

## Contexto

Lo que más cuesta es clasificar cada papel: decidir a qué carpeta va, qué es y qué datos tiene. La visión preveía la API de Claude, pero el usuario no tendrá créditos de API de Anthropic, y la tarea (leer un documento y rellenar un formulario) no necesita el modelo más potente.

## Decisión

La IA es un **servicio del núcleo** que llama a la **API de Gemini** directamente desde el móvil, con la clave del usuario guardada en almacenamiento seguro.

- **Uso principal**: al escanear o compartir un documento, Gemini recibe las páginas junto con la lista de carpetas, tipos, personas y fichas que se pueden enlazar, y devuelve una **propuesta** en JSON con carpeta, tipo, título, fechas, persona, datos clave y enlaces.
- **El usuario confirma**: la propuesta rellena el formulario y nada se guarda sin un toque. Los datos que vienen de la IA quedan marcados hasta que se confirman.
- **Desactivable**: sin clave o sin conexión, el documento se queda en la bandeja de entrada y se archiva a mano.
- El modelo se elige en Ajustes, no está fijo en el código.
- Los módulos aportan lo que la IA puede proponer de lo suyo. Más adelante, el mismo servicio servirá para rellenar fichas de cosas desde una foto de la etiqueta.

### Lo que pide el usuario (30-10-2026)

- **Escanear y que se rellene solo**: al escanear (o compartir), la IA lee el papel y rellena todo lo relevante sin que haya que pedirlo. El objetivo es que el usuario rellene lo mínimo posible.
- **Lo más importante es la organización**: de quién es (Leo, Íñigo, Nora…), qué es y en qué carpeta va. Por ejemplo, «analítica de Leo» → tipo Analítica, persona Leo, carpeta de salud de Leo.
- **Datos clave, no el contenido entero**: los que sirven para identificar y encontrar el papel (nº de póliza, emisor, fechas, importe), no transcribirlo. En una analítica no se apuntan los valores de cada prueba.
- **Si duda, lo pregunta**: los campos de los que no esté segura quedan señalados para rellenarlos a mano, en lugar de inventarlos.

## Alternativas valoradas

- **API de Claude**: muy buena, pero sin créditos de API en el plan del usuario.
- **IA dentro del móvil (Gemini Nano)**: no está disponible de forma fiable en el móvil de destino.
- **Solo OCR sin IA**: lee el texto, pero no decide la carpeta ni extrae los datos.

## Consecuencias

- **El plan Gemini Pro del usuario no incluye la API**: la API es un producto aparte (Google AI Studio). Hay dos niveles, y la elección queda pendiente para la fase de IA:
  - **Gratuito**: Google puede usar el contenido para mejorar sus productos, y pueden revisarlo personas. Es delicado con papeles médicos.
  - **De pago**: no usa el contenido para eso. Con el volumen de una casa costaría céntimos al año, y se puede poner un tope de gasto.
- Los documentos salen del móvil hacia Google en el momento de clasificarlos. La app lo avisa la primera vez y se puede desactivar.
- La clave se restringe en Google Cloud a la app Android (paquete + SHA-1), para limitar el daño si se filtra.
