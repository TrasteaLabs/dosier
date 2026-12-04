# 0013 · Carpetas por persona y de la casa, propuestas por tipo

- **Estado:** Sustituida por [0015](0015-guardar-facil.md)
- **Fecha:** 2026-10-30

## Contexto

El usuario quiere que encontrar un papel sea lo más sencillo posible, y está ordenando el archivador de casa así: primero cada persona (Íñigo, Leo, Nora) y, dentro de cada una, carpetas por tipo de papel. Aparte habrá un bloque común con lo que es de la pareja o de la familia: la casa, el banco y las cuentas comunes, los seguros… Además, cuando llegue la IA ([0011](0011-ia-con-gemini.md)), lo más importante es que sepa de quién es cada papel y en qué carpeta va.

## Decisión

- **Dos niveles, sin carpetas dentro de carpetas**: cada carpeta es de una persona o común («Casa», `person_id` nulo). La app las agrupa en bloques, uno por persona y «Casa» al final, en la pantalla de Documentos, en Ajustes y al elegir carpeta.
- **Cada carpeta sabe qué tipos guarda** (`type_ids_json` en `doc_folders`, migración 3 del módulo). Al dar de alta un papel, la app propone la carpeta según el tipo y la persona: primero la de esa persona que guarda ese tipo y, si no hay, la común que lo guarda. Si se elige la carpeta a mano, deja de proponerla. Esta misma regla es la que usará la IA: solo tendrá que decir el tipo y la persona.
- **Carpetas sugeridas** con un toque, por bloque:
  - por persona: Salud, Identificación y trámites, Trabajo, Estudios y Banco;
  - de la casa: Banco, Vivienda, Suministros, Seguros, Impuestos, Contratos y Vehículos.

  Se crean con el color de la persona y sus tipos, y no se repiten. Luego se pueden renombrar, cambiar o archivar.
- **Tipos de serie nuevos** para que cada carpeta tenga los suyos: nómina, banco, impuestos y título o expediente (migración 3).
- **El nombre lleva al dueño** donde hace falta distinguir: «Guárdalo en la carpeta «Salud · Leo»». Una carpeta común solo lleva «· Casa» si alguna persona tiene otra con el mismo nombre (dos «Banco»).

## Alternativas valoradas

- **Subcarpetas de verdad (árbol)**: más flexible, pero complica las pantallas, la copia y la propuesta, y en la estantería no hay más de dos niveles.
- **Persona como filtro, sin bloques**: es lo que había. Con varias «Salud», la lista se volvía confusa.
- **Proponer por el historial** (la carpeta donde fueron papeles parecidos): no sirve al empezar, con la app vacía. Se mantiene solo para los papeles que se añaden desde una ficha (un coche, Mi casa).

## Consecuencias

- La copia de seguridad del módulo pasa a la versión 2. Al importar una copia anterior se añaden los tipos nuevos y las carpetas quedan sin tipos (`[]`), así que no proponen nada hasta que se les asignen.
- Si se borra (de forma lógica) una persona, sus carpetas se ven en el bloque «Casa» hasta que se les asigne otra.
- La IA de la 0.4 propone tipo y persona, y la carpeta sale de esta regla. Si no hay carpeta que encaje, el papel queda en la bandeja de entrada.
