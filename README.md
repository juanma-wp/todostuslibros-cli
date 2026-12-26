# localbook

CLI and stdio MCP server that help AI agents locate books in local (physical, independent) bookstores. Sources are pluggable adapters. [TodosTusLibros](https://www.todostuslibros.com/) (Spain) is the first adapter.

> **Independent project:** localbook is not affiliated with CEGAL, TodosTusLibros.com, or any bookstore. It runs locally in **read-only** mode, with disk cache and a mandatory pause (≥ 1 s) between live requests. It never logs in, fills a cart, or checks out: results include the bookstore or book URL so a person can buy or reserve.

## Features

- **Read-only and polite:** identifiable User-Agent, ≥ 1000 ms between live requests, cache in `~/.cache/localbook` (or `$XDG_CACHE_HOME/localbook`). HTML/search/bookstore listings cache for 1 h; stock caches for 15 min.
- **Human and agent friendly:** readable output by default, deterministic `--json` on stdout, structured errors on stderr.
- **Agent layer:** plain-text runbook in [`AI.txt`](./AI.txt) and skill [`skills/localbook/SKILL.md`](./skills/localbook/SKILL.md).
- **MCP stdio (`localbook-mcp` or `localbook mcp`):** `search_books`, `get_book_by_isbn`, `check_book_stock`, `find_bookstores`, `list_sources`, `doctor`.
- **Adapter architecture:** `--source all` fans out to every adapter that supports the command. A failing source does not hide results from others.

## Install and local development

Requires **Node.js >= 20**.

```bash
npm install
npm run build
```

Run without a global install:

```bash
node dist/cli.js doctor
# or in development:
npm run dev -- isbn 9788420412146 --json
```

Link `localbook` and `localbook-mcp`:

```bash
npm link
localbook --help
localbook-mcp
```

## Commands

Default `--source` is `all`. Unknown ids fail with `UNKNOWN_SOURCE` and list valid ids.

### `localbook search <query>`

```bash
localbook search "don quijote" --limit 5
localbook search "don quijote" --source todostuslibros --json
```

### `localbook isbn <isbn>`

Hyphens and spaces are normalized.

```bash
localbook isbn 9788420412146 --json
localbook isbn 978-84-204-1214-6 --source all --json
```

### `localbook stock <isbn> --postal-code <cp>`

`--cp` is an alias for `--postal-code`. `--strict-cp` is an alias for `--strict-postal-code`. With a Spanish postal code, TodosTusLibros ranks `exact_cp`, then `same_area`, then `same_province`, and prefers available today over available in 2-3 days.

```bash
localbook stock 9788420412146 --postal-code 30001 --json
localbook stock 9788420412146 --cp 30001 --json
localbook stock 9788420412146 --cp 30007 --strict-cp --json
```

### `localbook bookstores --postal-code <cp> | --province <name>`

```bash
localbook bookstores --postal-code 30001 --json
localbook bookstores --province "Murcia" --name "Corelia" --json
```

### `localbook sources`

```bash
localbook sources --json
```

### `localbook doctor`

Per-source connectivity and selector checks, plus cache and rate-limit status.

```bash
localbook doctor --json
localbook doctor --source todostuslibros --json
```

### `localbook mcp`

Starts the same stdio MCP server as `localbook-mcp`.

## Environment variables

| Variable | Description | Default |
| --- | --- | --- |
| `XDG_CACHE_HOME` | Base cache directory; localbook uses `$XDG_CACHE_HOME/localbook` | `~/.cache` |
| `LOCALBOOK_CACHE_DIR` | Override the full cache directory | `$XDG_CACHE_HOME/localbook` or `~/.cache/localbook` |
| `LOCALBOOK_RATE_LIMIT_MS` | Minimum pause between live requests (forced minimum: `1000`) | `1000` |

## MCP server

After `npm run build`, start the stdio server with `localbook-mcp`, `localbook mcp`, or `node dist/mcp.js`. Tools are read-only and accept an optional `source` argument (`all` by default):

- `search_books`
- `get_book_by_isbn`
- `check_book_stock`
- `find_bookstores`
- `list_sources`
- `doctor`

JSON results include `source` on books, stock entries, and bookstores. Fan-out responses include an `errors` array for sources that failed.

## Adding a source adapter

See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Agents

- [`AI.txt`](./AI.txt) is the plain-text runbook.
- Install [`skills/localbook/SKILL.md`](./skills/localbook/SKILL.md) in a compatible agent.
- Connect `localbook-mcp` or `localbook mcp` for the six read-only tools.

## Tests

Parser tests run offline against HTML/JSON fixtures:

```bash
npm test
```

## License

MIT
