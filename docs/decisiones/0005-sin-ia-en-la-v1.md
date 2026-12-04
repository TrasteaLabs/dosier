# 0005 · Sin IA en la v1

- **Estado:** Sustituida por [0011](0011-ia-con-gemini.md)
- **Fecha:** 2026-10-04

## Contexto

Lo más útil de la IA en este módulo es meter datos sin teclear: una foto de la etiqueta o de la factura y la ficha se rellena sola. Sin servidor, la app tendría que llamar a la API de Claude con una clave guardada en el móvil, que se paga por uso y necesita conexión.

## Decisión

La v1 **no incluye IA**: los datos se meten a mano. La IA se añadirá en la siguiente fase, cuando la base ya funcione y haya datos reales.

## Alternativas valoradas

- **Extracción con IA desde la v1**: reduce mucho el esfuerzo de meter datos, pero añade la clave de la API, la gestión de errores y depender de la conexión antes de saber si la ficha y la app sirven.

## Consecuencias

- Con unas decenas de cosas, meterlas a mano una vez es asumible.
- La ficha debe diseñarse para que, en el futuro, la IA pueda **proponer** datos y yo los confirme. Por ejemplo, poder rellenar varios campos de una vez desde una propuesta.
- Cuando llegue la IA, probablemente convenga marcar qué datos vienen de ella sin confirmar.
