# 0007 · La app es un contenedor de módulos independientes

- **Estado:** Aceptada
- **Fecha:** 2026-10-04

## Contexto

El MVP tiene dos módulos de inventario (Hogar y Vehículos), pero en el futuro quiero módulos que no tienen nada que ver con "cosas que tengo": notas, calendario, lista de la compra, videojuegos… Si toda la app se construye alrededor de la ficha de inventario ([0006](0006-ficha-base-comun-y-modulos.md)), esos módulos quedarían forzados o habría que rehacer la base.

## Decisión

PersonalOS se organiza en dos capas.

**1. Núcleo**, que es común a toda la app y no sabe nada de hogares ni vehículos:
- navegación y pantalla de inicio con los módulos;
- base de datos y migraciones;
- **adjuntos**: archivos asociados a cualquier registro de cualquier módulo;
- **enlaces**: relaciones entre registros de módulos distintos, del tipo `(módulo, tipo, id) → (módulo, tipo, id)`;
- **buscador global**: cada módulo aporta qué se puede buscar de lo suyo;
- **copia de seguridad**: cada módulo exporta e importa su parte dentro del mismo `.zip`;
- **próximamente**: cada módulo aporta sus fechas relevantes (ITV, seguro, garantías que vencen…) y el inicio las muestra juntas;
- ajustes.

**2. Módulos**: cada uno en su carpeta, con sus tablas, migraciones, pantallas y su contribución a los servicios del núcleo (búsqueda, copia de seguridad, enlaces).

Además:
- Los módulos **no se leen las tablas entre sí**: se relacionan mediante enlaces o a través de lo que cada módulo expone.
- La ficha base de [0006](0006-ficha-base-comun-y-modulos.md) es una pieza **compartida por los módulos de inventario**, no por todos.
- Los módulos se compilan dentro de la app. Añadir uno es programarlo y generar una APK nueva. **No hay sistema de plugins dinámicos.**

## Alternativas valoradas

- **Un único modelo genérico para todo** (todo es una "entidad" con propiedades): flexible en teoría, pero cada módulo acaba luchando contra un modelo que no es el suyo, y las consultas se complican.
- **Plugins instalables en caliente**: no tiene sentido para una app con un solo usuario. Añade complejidad (versiones, carga dinámica, permisos) sin beneficio real.
- **Apps separadas por módulo**: se pierden el buscador común, los enlaces y la copia única.

## Consecuencias

- Se pueden añadir módulos de cualquier tipo sin tocar los existentes.
- El núcleo debe diseñarse bien desde el MVP, aunque solo haya dos módulos: adjuntos, enlaces, buscador y copia de seguridad no pueden depender de Hogar ni de Vehículos.
- El formato de la copia de seguridad se organiza por módulos, cada uno con su propia versión de formato.
- En el futuro, los avisos y la IA serán servicios del núcleo que trabajan sobre todos los módulos.
