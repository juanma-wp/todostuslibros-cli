# Revisión de PRs

Estrategia de revisión en 4 capas para PRs de este repo. Úsala junto con la plantilla de PR y el CI.

## Capa 1 — Puerta automática

Antes de revisar lógica:

- CI en verde: `typecheck`, `build` y `test` (Node 20 y 22).
- Auditoría de dependencias revisada (`npm audit --omit=dev --audit-level=high`). Hoy es **advisory**: los avisos transitivos de `cheerio@1.2.0` no tienen aún un arreglo no rupturista.
- No hay `dist/` ni `node_modules/` commiteados.

## Capa 2 — Contratos, seguridad y errores silenciosos

- **`stdout` limpio** con `--json` y en MCP stdio (`localbook-mcp` / `localbook mcp`). Nada de `console.log` fuera de `src/cli.ts`.
- **Errores CLI** siempre en `stderr`, con el mismo formato y código de salida distinto de cero.
- **ISBN:** si la ficha no coincide con el ISBN pedido, no devolver otro libro. Usar `INVALID_ISBN` o `NOT_FOUND`.
- **Selectores HTML rotos:** detectar el fallo (`PARSE_ERROR`) en lugar de devolver 0 resultados en silencio.
- **Rate limit** ≥ 1 s, también en llamadas concurrentes (MCP). Timeout en todas las peticiones HTTP.
- **Solo lectura:** sin login, carrito, checkout ni automatización de pagos.

## Capa 3 — Tests y alcance

- Cada bugfix incluye un test de regresión que cubre el fallo o el caso límite, no solo el fixture del camino feliz.
- PRs pequeños (~300–400 líneas de lógica).
- Fixtures HTML/JSON mínimos: quitar `<script>`, `<style>`, SVGs, tokens CSRF y datos personales o de contacto no relacionados.

## Capa 4 — Segunda pasada

Antes del merge humano: revisión automática o con un segundo modelo contra este `REVIEW.md`.

## Checklist rápido

- [ ] CI verde (`typecheck`, `build`, `test`)
- [ ] Audit revisado; `dist/` y `node_modules/` fuera del commit
- [ ] Contratos JSON/MCP, errores en `stderr`, ISBN, parsers, rate limit y solo lectura
- [ ] Tests de regresión y fixtures recortados
- [ ] Segunda pasada contra este documento
