# todostuslibros-cli (`ttl`)

CLI open source y *agent-friendly* (inspirada en [PressShip](https://pressship.org/)) para consultar libros, fichas por ISBN, disponibilidad en librerías físicas y directorio de librerías independientes en [TodosTusLibros.com](https://www.todostuslibros.com/).

> **Aviso importante:** Este proyecto es una herramienta independiente de código abierto y **no está afiliado ni respaldado por CEGAL ni por TodosTusLibros.com**. Funciona únicamente en **modo local y de solo lectura**, con caché en disco y pausa obligatoria (≥ 1 s) entre peticiones en vivo. No automatiza inicios de sesión, carritos ni pagos: siempre devuelve el enlace directo para comprar o reservar en la librería independiente.

## Características

- **Solo lectura y uso responsable:** User-Agent identificable, rate limit obligatorio (≥ 1000 ms entre peticiones en vivo) y caché local en `~/.cache/todostuslibros-cli` (1 h para fichas/búsquedas/librerías, 15 min para stock).
- **Pensada para humanos y agentes de IA:** salida legible por defecto y contrato JSON determinista con `--json` (incluyendo errores estructurados por `stderr`).
- **Incluye capa para agentes:** runbook en texto plano (`AI.txt`) y skill instalable (`skills/todostuslibros/SKILL.md`).
- **Servidor MCP stdio (`ttl-mcp`):** expone 5 herramientas de solo lectura — `search_books`, `get_book_by_isbn`, `check_book_stock`, `find_bookstores` y `doctor`.
- **HTTP plano puro:** rápida, sin navegador headless ni dependencias pesadas.

## Instalación y desarrollo local

Requisitos: **Node.js >= 20**.

```bash
npm install
npm run build
```

Ejecutar sin instalar globalmente:

```bash
node dist/cli.js doctor
# o en modo desarrollo:
npm run dev -- isbn 9788420412146
```

O enlazar los comandos `ttl` y `ttl-mcp` en local:

```bash
npm link
ttl --help
ttl-mcp
```

## Comandos

### `ttl search "<consulta>"`
Busca libros por título, autor o palabras clave.

```bash
ttl search "don quijote" --limit 5
ttl search "don quijote" --limit 5 --json
```

### `ttl isbn <isbn>`
Muestra la ficha completa de un libro (normaliza guiones y espacios automáticamente).

```bash
ttl isbn 9788420412146
ttl isbn 978-84-204-1214-6 --json
```

### `ttl stock <isbn> --cp <codigo_postal>`
Consulta la disponibilidad real en librerías independientes. Con `--cp`, ordena automáticamente por proximidad (`exact_cp` → `same_area` → `same_province`) y prioriza **Disponible hoy** sobre **Disponible en 2-3 días**.

```bash
ttl stock 9788420412146 --cp 30001
ttl stock 9788420412146 --cp 30001 --json
ttl stock 9788420412146 --cp 30007 --strict-cp --json
ttl stock 9788420412146 --ciudad "Cartagena" --json
```

### `ttl librerias`
Lista librerías independientes asociadas por código postal (mapeado a su provincia), provincia, ciudad o nombre.

```bash
ttl librerias --cp 30001
ttl librerias --provincia "Murcia" --ciudad "Murcia" --json
ttl librerias --query "Corelia" --json
```

### `ttl doctor`
Comprueba conectividad con TodosTusLibros.com, permisos de caché local, rate limit y versión de Node.

```bash
ttl doctor --json
```

## Variables de entorno

| Variable | Descripción | Valor por defecto |
| --- | --- | --- |
| `TTL_CACHE_DIR` | Directorio de caché local en disco | `~/.cache/todostuslibros-cli` |
| `TTL_RATE_LIMIT_MS` | Pausa mínima en ms entre peticiones en vivo (mínimo forzado: `1000`) | `1000` |

## Servidor MCP (`ttl-mcp`)

Tras `npm run build`, arranca el servidor MCP por stdio con `ttl-mcp` (o `node dist/mcp.js`). Herramientas de solo lectura:

- `search_books` — busca libros por título, autor, palabras clave o ISBN
- `get_book_by_isbn` — ficha completa de un libro
- `check_book_stock` — disponibilidad en librerías físicas
- `find_bookstores` — directorio de librerías independientes
- `doctor` — conectividad, caché local y rate limit

## Uso con agentes de IA

- Consulta [`AI.txt`](./AI.txt) para el runbook completo en texto plano.
- Instala la skill [`skills/todostuslibros/SKILL.md`](./skills/todostuslibros/SKILL.md) en tu agente compatible.
- Conecta el servidor MCP stdio `ttl-mcp` para usar las 5 herramientas de solo lectura.

## Tests

Los tests unitarios validan los parsers offline contra fixtures HTML/JSON reales:

```bash
npm test
```

## Licencia

MIT
