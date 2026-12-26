---
name: localbook
description: Find books in local independent bookstores with the localbook CLI or MCP server. Search titles, inspect ISBN details, check physical stock by postal code, and list nearby bookstores. Use whenever the user asks about book prices, availability in independent bookstores, or where to buy or reserve a book locally.
---

# localbook

Use this skill to query local independent bookstores through the `localbook` CLI or the `localbook-mcp` stdio server. TodosTusLibros (Spain) is the first registered source.

## When to use it
- The user is looking for a book by title, author, or ISBN.
- They want price, publisher, synopsis, or edition details.
- They ask which nearby physical bookstores have stock (postal code, city, or province).
- They want independent bookstores in an area.

## Required rules
1. Always run commands with `--json` so results are deterministic and machine-readable.
2. **Read-only + human handoff:** never automate login, cart, reservation, or payment. Always give the user `buyUrl` / `bookUrl` / bookstore `url`.
3. Respect the local cache and built-in rate limit (≥ 1 s). Use `--no-cache` only if the user asks for up-to-the-minute stock.
4. Do not run bulk query loops.
5. Default `--source` is `all`. Use `localbook sources --json` to list adapters.

## Main commands

```bash
# List registered sources
localbook sources --json

# Check environment, connectivity, and selectors
localbook doctor --json

# Search books
localbook search "don quijote" --limit 5 --json

# Full record by ISBN (hyphens or digits)
localbook isbn 9788420412146 --json

# Stock by postal code (--cp is an alias)
localbook stock 9788420412146 --postal-code 30001 --json
localbook stock 9788420412146 --cp 30001 --json

# Bookstore directory
localbook bookstores --postal-code 30001 --json
localbook bookstores --province "Murcia" --name "Corelia" --json
```

MCP tools: `search_books`, `get_book_by_isbn`, `check_book_stock`, `find_bookstores`, `list_sources`, `doctor`. Optional `source` argument defaults to `all`.

## How to answer the user
- Summarize title, authors, publisher, price, and ISBN. Mention `source` when more than one adapter is in play.
- For stock, say whether the copy is available today or in 2-3 days, plus bookstore name, address, postal code, phone/website, and the direct `bookUrl` to reserve or buy.
- If `matchedCount` is 0 with `--strict-postal-code`, retry without that flag to show nearby bookstores in the same area or province.
- If JSON includes `errors`, report the successful results and mention which source failed.
