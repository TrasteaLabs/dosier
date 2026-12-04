# 0004 · Copia de seguridad obligatoria desde la v1

- **Estado:** Aceptada
- **Fecha:** 2026-10-04

## Contexto

Sin servidor, el móvil es la única copia de los datos. Perderlo, romperlo, cambiar de móvil o desinstalar la app supondría perder todo el inventario y sus documentos.

## Decisión

La v1 incluye **exportar e importar** todo el sistema:

- Un único archivo `.zip` que contiene:
  - un **JSON legible** con todos los datos;
  - todos los **adjuntos** con sus nombres originales;
  - la **versión del formato**, para poder importarlo en versiones futuras.
- Se guarda donde yo elija (por ejemplo, una carpeta sincronizada con Google Drive).
- La app muestra la fecha de la última copia.
- Importar una copia en otro móvil, o tras reinstalar, restaura todo.

## Alternativas valoradas

- **Confiar en la copia de seguridad de Android**: poco transparente y no garantiza los adjuntos.
- **Copia automática en la nube desde el principio**: más cómodo, pero añade cuentas y permisos. Queda como mejora posterior.

## Consecuencias

- Mis datos no dependen de la app: el JSON se puede leer o convertir sin ella.
- Hacer la copia depende de mí hasta que sea automática.
- Cada cambio en la estructura de datos debe mantener la compatibilidad con las copias anteriores, o saber convertirlas.
