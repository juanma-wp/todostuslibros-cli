---
name: todostuslibros
description: Search books, inspect ISBN details, check physical bookstore stock by Spanish postal code/city, and find independent bookstores on TodosTusLibros.com using the local `ttl` CLI. Use whenever the user asks about book prices, availability in Spanish independent bookstores, or where to buy/reserve a book locally.
---

# TodosTusLibros CLI (`ttl`)

Usa esta skill para consultar libros y disponibilidad en librerías independientes de España a través de `todostuslibros-cli` (`ttl`).

## Cuándo usarla
- El usuario busca un libro por título, autor o ISBN en España.
- Quiere saber el precio, editorial, sinopsis o edición de un libro concreto.
- Pregunta en qué librerías físicas cercanas (por código postal, ciudad o provincia) hay stock de un libro.
- Quiere encontrar librerías independientes asociadas en su zona.

## Reglas obligatorias
1. Ejecuta siempre los comandos con `--json` para parsear resultados limpios y deterministas.
2. **Solo lectura + handoff humano:** nunca automatices inicios de sesión, carritos, reservas ni pagos. Entrega siempre el enlace `buyUrl` / `bookUrl` para que el usuario complete la reserva o compra.
3. Respeta la caché local y el rate limit integrado (≥ 1 s). Usa `--no-cache` solo si el usuario pide comprobar stock actualizado al minuto.
4. No hagas consultas masivas en bucle.

## Comandos principales

```bash
# Comprobar entorno y conectividad
ttl doctor --json

# Buscar libros
ttl search "don quijote" --limit 5 --json

# Ficha completa por ISBN (admite guiones o solo dígitos)
ttl isbn 9788420412146 --json

# Stock por código postal (ordena: CP exacto -> misma zona -> misma provincia)
ttl stock 9788420412146 --cp 30001 --json

# Stock por ciudad o provincia
ttl stock 9788420412146 --ciudad "Murcia" --json

# Directorio de librerías cercanas
ttl librerias --cp 30001 --json
ttl librerias --provincia "Murcia" --ciudad "Murcia" --json
```

## Cómo responder al usuario
- Resume título, autoría, editorial, precio en euros e ISBN.
- En consultas de stock, indica claramente si es **Disponible hoy** o **Disponible en 2-3 días**, el nombre de la librería, dirección, código postal, teléfono/web y el enlace directo a la ficha (`bookUrl`) para reservar o comprar.
- Si `matchedCount` es 0 con `--strict-cp`, repite sin `--strict-cp` para mostrar librerías de la misma ciudad o provincia.
