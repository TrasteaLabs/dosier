# 0006 · Ficha base común para los módulos de inventario

> **Alcance:** esta ficha base es para los módulos que tratan de **cosas que tengo** (Hogar, Vehículos). No es el modelo de toda la app: los módulos de otro tipo (notas, calendario, videojuegos…) tienen sus propios datos. Ver [0007](0007-app-contenedor-de-modulos.md).

- **Estado:** Aceptada
- **Fecha:** 2026-10-04

## Contexto

Quiero dos módulos diferenciados, **Hogar** y **Vehículos**, porque cada uno necesita lo suyo. Pero también quiero buscar en todo a la vez, ver juntas todas las garantías y poder añadir módulos en el futuro sin rehacer la app.

En el hogar, organizar solo por habitaciones falla con las cosas que se mueven (portátil, aspirador), con las instalaciones de toda la casa (fibra, cuadro eléctrico) y con lo guardado (trastero).

## Decisión

- Hay **una ficha base común** para cualquier cosa: nombre, categoría, marca, modelo, compra, garantía, número de serie, estado, adjuntos, notas y campos extra.
- Los **módulos** son secciones propias de la app, con sus pantallas y sus campos, construidas sobre esa ficha base:
  - **Hogar**: cosas colocadas en una **ubicación** (habitaciones, más *Toda la casa* y *Guardado*) y clasificadas por **categoría**.
  - **Vehículos**: el vehículo tiene datos propios (matrícula, bastidor, km, próxima ITV, vencimiento del seguro) y puede tener **accesorios**, que son cosas con la ficha base asociadas a él.
- El **buscador**, **Próximamente** (fechas que vencen) y la **copia de seguridad** abarcan todos los módulos. La garantía es un dato de la ficha, no una sección aparte (el filtro "En garantía" se retiró el 2026-10-05: se consulta en la ficha y en Próximamente).
- Las cosas **no se borran** al venderlas o tirarlas: cambian de estado.

## Alternativas valoradas

- **Módulos totalmente independientes**: cada uno con su modelo. Se duplica trabajo y no se puede buscar en todo a la vez.
- **Árbol estricto (casa → habitación → cosa → documento)**: no encaja con cosas compartidas, que se mueven o que son de toda la casa.
- **Sistema totalmente configurable** (tipos y campos definidos por el usuario): flexible pero muy complejo para un MVP. El punto intermedio son los campos extra por categoría.

## Consecuencias

- Un futuro módulo de inventario (por ejemplo, compras) reutiliza casi todo.
- Las relaciones entre cosas se limitan, de momento, a "está en una ubicación" y "pertenece a un vehículo". Relaciones más ricas (accesorio de, sustituye a, alternativa a) quedan para cuando hagan falta.
