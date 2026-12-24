## Summary

<!-- Qué cambia y por qué. -->

## Risk & blast radius

<!-- Qué puede romperse: CLI, MCP, parsers, caché, rate limit, contratos JSON. -->

## Files/areas intentionally not touched

<!-- Qué se deja fuera a propósito y por qué. -->

## Manual verification steps

<!-- Comandos o pasos para comprobar el cambio a mano. -->

## Logic diff size

<!-- Líneas de lógica, sin fixtures ni lockfile. Objetivo: ~300–400. -->

## Checklist (`REVIEW.md`)

- [ ] CI verde: `npm run typecheck`, `npm run build`, `npm test`
- [ ] Audit revisado; sin `dist/` ni `node_modules/` en el commit
- [ ] Contratos `--json` / MCP, errores en `stderr`, ISBN, `PARSE_ERROR`, rate limit y solo lectura
- [ ] Tests de regresión si hay bugfix; fixtures mínimos
- [ ] Segunda pasada contra `REVIEW.md`
