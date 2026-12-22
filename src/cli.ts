#!/usr/bin/env node
import { Command } from "commander";
import { TodosTusLibrosAdapter } from "./adapters/todostuslibros.js";
import { CLI_VERSION } from "./core/http.js";
import {
  BookDetail,
  BookstoreSearchResult,
  CliError,
  DoctorReport,
  SearchResult,
  StockResult,
} from "./core/types.js";

function formatEur(price: number | null, fallback?: string | null): string {
  if (price !== null) return `${price.toFixed(2).replace(".", ",")} €`;
  return fallback || "Precio no disponible";
}

function printSearchHuman(res: SearchResult): void {
  console.log(`Resultados en TodosTusLibros para "${res.query}" (${res.count} mostrados${res.totalEstimate ? `, ~${res.totalEstimate} totales` : ""})${res.fromCache ? " [caché]" : ""}`);
  console.log("");
  if (res.results.length === 0) {
    console.log("Sin resultados.");
    return;
  }
  for (const [idx, b] of res.results.entries()) {
    const authors = b.authors.length ? b.authors.join(", ") : "Autor desconocido";
    console.log(`${idx + 1}. ${b.title}`);
    console.log(`   Autor: ${authors} | Editorial: ${b.publisher ?? "—"} | Precio: ${formatEur(b.price, b.priceText)}`);
    console.log(`   ISBN: ${b.isbnFormatted ?? b.isbn ?? "—"} | ${b.availability ?? "Disponibilidad desconocida"}`);
    console.log(`   URL: ${b.url}`);
  }
}

function printBookHuman(book: BookDetail, fromCache: boolean): void {
  console.log(`${book.title}${fromCache ? " [caché]" : ""}`);
  if (book.subtitle) console.log(book.subtitle);
  console.log("─".repeat(60));
  console.log(`Autoría:       ${book.authors.join(", ") || "—"}`);
  console.log(`Editorial:     ${book.publisher ?? "—"}${book.collection ? ` (${book.collection})` : ""}`);
  console.log(`ISBN:          ${book.isbnFormatted ?? book.isbn}`);
  console.log(`Precio:        ${formatEur(book.price, book.priceText)}`);
  console.log(
    `Disponibilidad:${book.availability ? ` ${book.availability}` : " —"}${book.availableBookshopsCount !== null ? ` (${book.availableBookshopsCount} librerías)` : ""}`
  );
  if (book.publicationDate) console.log(`Publicación:   ${book.publicationDate}`);
  if (book.pages || book.binding) {
    console.log(`Edición:       ${[book.pages ? `${book.pages} págs.` : null, book.binding].filter(Boolean).join(" · ")}`);
  }
  if (book.language) console.log(`Idioma:        ${book.language}`);
  if (book.categories.length) console.log(`Categorías:    ${book.categories.join(" | ")}`);
  if (book.synopsis) {
    const short = book.synopsis.length > 420 ? `${book.synopsis.slice(0, 420)}…` : book.synopsis;
    console.log(`\nSinopsis:\n${short}`);
  }
  console.log(`\nComprar / Reservar: ${book.buyUrl}`);
}

function printStockHuman(res: StockResult): void {
  const filterLabel = [
    res.filters.cp ? `CP ${res.filters.cp}` : null,
    res.filters.ciudad ? `ciudad "${res.filters.ciudad}"` : null,
    res.filters.provincia ? `provincia "${res.filters.provincia}"` : null,
  ]
    .filter(Boolean)
    .join(", ");

  console.log(
    `Disponibilidad de ${res.title ?? res.isbnFormatted} (${res.isbnFormatted})${res.fromCache ? " [caché]" : ""}`
  );
  console.log(
    `Filtro: ${filterLabel || "Toda España"} · Coincidencias: ${res.matchedCount} (de ${res.totalBookshopsSpain} librerías en España)`
  );
  console.log("");

  if (res.bookshops.length === 0) {
    console.log("No se encontraron librerías con disponibilidad para ese filtro.");
    console.log(`Ficha del libro: ${res.bookUrl}`);
    return;
  }

  for (const [idx, shop] of res.bookshops.entries()) {
    const loc = [shop.address, shop.postalCode, shop.city, shop.province].filter(Boolean).join(", ");
    console.log(`${idx + 1}. ${shop.name} — ${shop.availabilityLabel} [${shop.matchLevel}]`);
    console.log(`   Dirección: ${loc || "—"}`);
    if (shop.phone || shop.website) {
      console.log(`   Contacto:  ${[shop.phone, shop.website].filter(Boolean).join(" | ")}`);
    }
    const flags = [
      shop.allowsReservation ? "Reserva online" : null,
      shop.supportsOnlineSale ? "Venta online" : null,
      shop.onVacation ? "De vacaciones" : null,
    ].filter(Boolean);
    if (flags.length) console.log(`   Opciones:  ${flags.join(" · ")}`);
  }
  console.log(`\nReservar / Comprar en la ficha: ${res.bookUrl}`);
}

function printBookstoresHuman(res: BookstoreSearchResult): void {
  console.log(`${res.pageTitle ?? "Librerías en TodosTusLibros"} (${res.count} mostradas)${res.fromCache ? " [caché]" : ""}`);
  if (res.filters.cp) {
    console.log(`Nota: filtrado por provincia del CP ${res.filters.cp} (${res.filters.provincia ?? "—"}).`);
  }
  console.log("");
  if (res.bookstores.length === 0) {
    console.log("No se encontraron librerías con ese filtro.");
    return;
  }
  for (const [idx, shop] of res.bookstores.entries()) {
    console.log(`${idx + 1}. ${shop.name}`);
    console.log(`   ${shop.fullAddress ?? "Dirección no disponible"}`);
    console.log(`   ${shop.url}`);
  }
}

function printDoctorHuman(report: DoctorReport): void {
  console.log(`todostuslibros-cli v${report.version} (Node ${report.nodeVersion})`);
  console.log(`Estado general: ${report.ok ? "OK" : "ERROR"}`);
  console.log(
    `Conectividad:   ${report.connectivity.ok ? "OK" : "FALLO"} (HTTP ${report.connectivity.status ?? "—"}, ${report.connectivity.latencyMs} ms)`
  );
  console.log(
    `Caché local:    ${report.cache.writable ? "OK" : "NO ESCRIBIBLE"} (${report.cache.dir}, ${report.cache.entries} entradas)`
  );
  console.log(`Rate limit:     ${report.rateLimitMs} ms entre peticiones en vivo`);
}

function handleError(err: unknown, asJson: boolean): never {
  const cliErr =
    err instanceof CliError
      ? err
      : new CliError("NETWORK_ERROR", err instanceof Error ? err.message : String(err));

  if (asJson) {
    console.error(JSON.stringify(cliErr.toJSON(), null, 2));
  } else {
    console.error(`Error [${cliErr.code}]: ${cliErr.message}`);
  }
  process.exit(1);
}

const program = new Command();
const adapter = new TodosTusLibrosAdapter();

program
  .name("ttl")
  .description("CLI agent-friendly (solo lectura) para TodosTusLibros.com")
  .version(CLI_VERSION);

program
  .command("search <query>")
  .description("Buscar libros por título, autor o palabras clave")
  .option("-l, --limit <n>", "Número máximo de resultados (1-50)", "10")
  .option("--json", "Salida en JSON estructurado", false)
  .option("--no-cache", "Ignorar la caché local en disco")
  .action(async (query: string, opts: { limit: string; json: boolean; cache: boolean }) => {
    try {
      const limit = Number.parseInt(opts.limit, 10);
      if (!Number.isFinite(limit) || limit < 1) {
        throw new CliError("INVALID_ARGUMENT", `Valor inválido para --limit: "${opts.limit}".`);
      }
      const res = await adapter.search(query, { limit, noCache: !opts.cache });
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printSearchHuman(res);
      }
    } catch (err) {
      handleError(err, opts.json);
    }
  });

program
  .command("isbn <isbn>")
  .description("Consultar la ficha completa de un libro por ISBN-10 o ISBN-13")
  .option("--json", "Salida en JSON estructurado", false)
  .option("--no-cache", "Ignorar la caché local en disco")
  .action(async (isbn: string, opts: { json: boolean; cache: boolean }) => {
    try {
      const { book, fromCache } = await adapter.getByIsbn(isbn, { noCache: !opts.cache });
      if (opts.json) {
        console.log(JSON.stringify({ source: "todostuslibros", fromCache, book }, null, 2));
      } else {
        printBookHuman(book, fromCache);
      }
    } catch (err) {
      handleError(err, opts.json);
    }
  });

program
  .command("stock <isbn>")
  .description("Consultar disponibilidad de un libro en librerías independientes")
  .option("--cp <codigo_postal>", "Código postal español de 5 dígitos (prioriza exacto, zona y provincia)")
  .option("--ciudad <ciudad>", "Filtrar por localidad o ciudad")
  .option("--provincia <provincia>", "Filtrar por provincia")
  .option("--strict-cp", "Mostrar únicamente coincidencias exactas de código postal", false)
  .option("-l, --limit <n>", "Número máximo de librerías a mostrar", "20")
  .option("--json", "Salida en JSON estructurado", false)
  .option("--no-cache", "Ignorar la caché local en disco")
  .action(
    async (
      isbn: string,
      opts: {
        cp?: string;
        ciudad?: string;
        provincia?: string;
        strictCp: boolean;
        limit: string;
        json: boolean;
        cache: boolean;
      }
    ) => {
      try {
        const limit = Number.parseInt(opts.limit, 10);
        if (!Number.isFinite(limit) || limit < 1) {
          throw new CliError("INVALID_ARGUMENT", `Valor inválido para --limit: "${opts.limit}".`);
        }
        const res = await adapter.getStock(isbn, {
          cp: opts.cp,
          ciudad: opts.ciudad,
          provincia: opts.provincia,
          strictCp: opts.strictCp,
          limit,
          noCache: !opts.cache,
        });
        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else {
          printStockHuman(res);
        }
      } catch (err) {
        handleError(err, opts.json);
      }
    }
  );

program
  .command("librerias")
  .description("Listar librerías independientes asociadas por código postal, provincia o ciudad")
  .option("--cp <codigo_postal>", "Código postal de 5 dígitos (filtra por su provincia)")
  .option("--ciudad <ciudad>", "Filtrar por localidad o ciudad")
  .option("--provincia <provincia>", "Filtrar por provincia")
  .option("-q, --query <nombre>", "Filtrar por nombre de la librería")
  .option("-l, --limit <n>", "Número máximo de librerías a mostrar", "30")
  .option("--json", "Salida en JSON estructurado", false)
  .option("--no-cache", "Ignorar la caché local en disco")
  .action(
    async (opts: {
      cp?: string;
      ciudad?: string;
      provincia?: string;
      query?: string;
      limit: string;
      json: boolean;
      cache: boolean;
    }) => {
      try {
        const limit = Number.parseInt(opts.limit, 10);
        if (!Number.isFinite(limit) || limit < 1) {
          throw new CliError("INVALID_ARGUMENT", `Valor inválido para --limit: "${opts.limit}".`);
        }
        const res = await adapter.findBookstores({
          cp: opts.cp,
          ciudad: opts.ciudad,
          provincia: opts.provincia,
          query: opts.query,
          limit,
          noCache: !opts.cache,
        });
        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else {
          printBookstoresHuman(res);
        }
      } catch (err) {
        handleError(err, opts.json);
      }
    }
  );

program
  .command("doctor")
  .description("Comprobar conectividad, caché local, rate limit y versión de Node")
  .option("--json", "Salida en JSON estructurado", false)
  .action(async (opts: { json: boolean }) => {
    try {
      const report = await adapter.doctor();
      if (opts.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        printDoctorHuman(report);
      }
      if (!report.ok) process.exit(1);
    } catch (err) {
      handleError(err, opts.json);
    }
  });

program.parseAsync(process.argv);
