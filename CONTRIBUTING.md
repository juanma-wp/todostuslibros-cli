# Contributing

## How to add an adapter

localbook talks to bookstore sources through adapters. TodosTusLibros is the first one. To add another source:

1. Create `src/adapters/<id>/` with the adapter implementation, parsers, and any country-specific helpers (province maps, postal-code rules, selectors).
2. Implement `BookstoreAdapter` from `src/adapters/types.ts`:
   - `id`, `name`, `homepage`, `countries` (ISO 3166-1 alpha-2), `capabilities`
   - `search`, `getByIsbn`, `getStock`, `listBookstores`, and `doctor` when the matching capability is true
   - optional `coversPostalCode(postalCode)` so `--source all` can skip adapters that do not cover that location
3. Register the adapter in `src/adapters/registry.ts`.
4. Put every result object (`Book`, `BookDetail`, stock entry, bookstore) behind `source: "<id>"`.
5. Add HTML/JSON fixtures under `tests/fixtures/` and tests for parsing, ISBN exact-match, and selector/`PARSE_ERROR` failures. Keep fixtures small: strip scripts, styles, SVGs, CSRF tokens, and unrelated personal data.
6. Respect the shared HTTP policy in `src/core/http.ts`:
   - identifiable User-Agent
   - timeout on every request
   - rate limit of at least 1 second per host, including concurrent MCP calls
   - disk cache
7. Stay read-only: no login, cart, checkout, or payment automation. Return the public book or bookstore URL for a human to finish the purchase or reservation.

Do not put source-specific province or postal-code tables in `src/core`. Generic ISBN normalization and check digits live in `src/core/isbn.ts`.
