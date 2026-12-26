#!/usr/bin/env node
import { Command } from "commander";
import { CLI_VERSION } from "./core/http.js";
import {
  checkBookStock,
  findBookstores,
  getBookByIsbn,
  listSources,
  runDoctor,
  searchBooks,
} from "./core/query.js";
import { startMcpServer } from "./mcp-server.js";
import {
  BookDetail,
  BookstoreSearchResult,
  CliError,
  DoctorReport,
  IsbnLookupResult,
  SearchResult,
  SourcesResult,
  StockResult,
} from "./core/types.js";

export function resolvePostalCode(opts: { postalCode?: string; cp?: string }): string | undefined {
  return opts.postalCode ?? opts.cp;
}

export function resolveStrictPostalCode(opts: {
  strictPostalCode?: boolean;
  strictCp?: boolean;
}): boolean {
  return Boolean(opts.strictPostalCode || opts.strictCp);
}

function formatPrice(price: number | null, currency: string, fallback?: string | null): string {
  if (price !== null) return `${price.toFixed(2)} ${currency}`;
  return fallback || "Price unavailable";
}

function printSearchHuman(res: SearchResult): void {
  console.log(
    `Search results for "${res.query}" from ${res.source} (${res.count} shown${res.totalEstimate ? `, ~${res.totalEstimate} total` : ""})${res.fromCache ? " [cache]" : ""}`
  );
  console.log("");
  if (res.results.length === 0) {
    console.log("No results.");
  } else {
    for (const [idx, b] of res.results.entries()) {
      const authors = b.authors.length ? b.authors.join(", ") : "Unknown author";
      console.log(`${idx + 1}. ${b.title} [${b.source}]`);
      console.log(`   Author: ${authors} | Publisher: ${b.publisher ?? "—"} | Price: ${formatPrice(b.price, b.currency, b.priceText)}`);
      console.log(`   ISBN: ${b.isbnFormatted ?? b.isbn ?? "—"} | ${b.availability ?? "Availability unknown"}`);
      console.log(`   URL: ${b.url}`);
    }
  }
  printSourceErrors(res.errors);
}

function printBookHuman(result: IsbnLookupResult): void {
  const books = result.books?.length ? result.books : [result.book];
  for (const [index, book] of books.entries()) {
    if (index > 0) console.log("");
    printSingleBook(book, result.fromCache);
  }
  printSourceErrors(result.errors);
}

function printSingleBook(book: BookDetail, fromCache: boolean): void {
  console.log(`${book.title}${fromCache ? " [cache]" : ""} [${book.source}]`);
  if (book.subtitle) console.log(book.subtitle);
  console.log("─".repeat(60));
  console.log(`Authors:       ${book.authors.join(", ") || "—"}`);
  console.log(`Publisher:     ${book.publisher ?? "—"}${book.collection ? ` (${book.collection})` : ""}`);
  console.log(`ISBN:          ${book.isbnFormatted ?? book.isbn}`);
  console.log(`Price:         ${formatPrice(book.price, book.currency, book.priceText)}`);
  console.log(
    `Availability:  ${book.availability ? `${book.availability}` : "—"}${book.availableBookshopsCount !== null ? ` (${book.availableBookshopsCount} bookstores)` : ""}`
  );
  if (book.publicationDate) console.log(`Published:     ${book.publicationDate}`);
  if (book.pages || book.binding) {
    console.log(`Edition:       ${[book.pages ? `${book.pages} pages` : null, book.binding].filter(Boolean).join(" · ")}`);
  }
  if (book.language) console.log(`Language:      ${book.language}`);
  if (book.categories.length) console.log(`Categories:    ${book.categories.join(" | ")}`);
  if (book.synopsis) {
    const short = book.synopsis.length > 420 ? `${book.synopsis.slice(0, 420)}…` : book.synopsis;
    console.log(`\nSynopsis:\n${short}`);
  }
  console.log(`\nBuy / Reserve: ${book.buyUrl}`);
}

function printStockHuman(res: StockResult): void {
  const filterLabel = [
    res.filters.postalCode ? `postal code ${res.filters.postalCode}` : null,
    res.filters.city ? `city "${res.filters.city}"` : null,
    res.filters.province ? `province "${res.filters.province}"` : null,
  ]
    .filter(Boolean)
    .join(", ");

  console.log(
    `Availability of ${res.title ?? res.isbnFormatted} (${res.isbnFormatted}) from ${res.source}${res.fromCache ? " [cache]" : ""}`
  );
  console.log(`Filter: ${filterLabel || "All"} · Matches: ${res.matchedCount} (of ${res.totalBookshopsSpain} bookstores)`);
  console.log("");

  if (res.bookshops.length === 0) {
    console.log("No bookstores with availability matched that filter.");
    console.log(`Book page: ${res.bookUrl}`);
  } else {
    for (const [idx, shop] of res.bookshops.entries()) {
      const loc = [shop.address, shop.postalCode, shop.city, shop.province].filter(Boolean).join(", ");
      console.log(`${idx + 1}. ${shop.name} — ${shop.availabilityLabel} [${shop.matchLevel}] [${shop.source}]`);
      console.log(`   Address: ${loc || "—"}`);
      if (shop.phone || shop.website) {
        console.log(`   Contact: ${[shop.phone, shop.website].filter(Boolean).join(" | ")}`);
      }
      const flags = [
        shop.allowsReservation ? "Online reservation" : null,
        shop.supportsOnlineSale ? "Online sale" : null,
        shop.onVacation ? "On vacation" : null,
      ].filter(Boolean);
      if (flags.length) console.log(`   Options: ${flags.join(" · ")}`);
    }
    console.log(`\nReserve / Buy on the book page: ${res.bookUrl}`);
  }
  printSourceErrors(res.errors);
}

function printBookstoresHuman(res: BookstoreSearchResult): void {
  console.log(`${res.pageTitle ?? "Bookstores"} from ${res.source} (${res.count} shown)${res.fromCache ? " [cache]" : ""}`);
  if (res.filters.postalCode) {
    console.log(`Note: filtered by province of postal code ${res.filters.postalCode} (${res.filters.province ?? "—"}).`);
  }
  console.log("");
  if (res.bookstores.length === 0) {
    console.log("No bookstores matched that filter.");
  } else {
    for (const [idx, shop] of res.bookstores.entries()) {
      console.log(`${idx + 1}. ${shop.name} [${shop.source}]`);
      console.log(`   ${shop.fullAddress ?? "Address unavailable"}`);
      console.log(`   ${shop.url}`);
    }
  }
  printSourceErrors(res.errors);
}

function printSourcesHuman(res: SourcesResult): void {
  console.log(`Registered sources (${res.count})`);
  console.log("");
  for (const source of res.sources) {
    const caps = Object.entries(source.capabilities)
      .filter(([, enabled]) => enabled)
      .map(([name]) => name)
      .join(", ");
    console.log(`${source.id} — ${source.name}`);
    console.log(`   Countries: ${source.countries.join(", ") || "—"}`);
    console.log(`   Homepage:  ${source.homepage}`);
    console.log(`   Capabilities: ${caps || "—"}`);
  }
}

function printDoctorHuman(report: DoctorReport): void {
  console.log(`localbook v${report.version} (Node ${report.nodeVersion})`);
  console.log(`Overall: ${report.ok ? "OK" : "ERROR"}`);
  console.log(
    `Local cache: ${report.cache.writable ? "OK" : "NOT WRITABLE"} (${report.cache.dir}, ${report.cache.entries} entries)`
  );
  console.log(`Rate limit: ${report.rateLimitMs} ms between live requests`);
  for (const source of report.sources) {
    console.log("");
    console.log(`Source ${source.source}: ${source.ok ? "OK" : "ERROR"}`);
    console.log(
      `   Connectivity: ${source.connectivity.ok ? "OK" : "FAIL"} (HTTP ${source.connectivity.status ?? "—"}, ${source.connectivity.latencyMs} ms)`
    );
    console.log(`   Selectors:    ${source.selectors.ok ? "OK" : "FAIL"}`);
    if (source.connectivity.error) console.log(`   Connectivity error: ${source.connectivity.error}`);
    if (source.selectors.error) console.log(`   Selector error: ${source.selectors.error}`);
  }
  printSourceErrors(report.errors);
}

function printSourceErrors(errors: { source: string; error: { code: string; message: string } }[] | undefined): void {
  if (!errors?.length) return;
  console.error("");
  for (const item of errors) {
    console.error(`Source ${item.source} failed [${item.error.code}]: ${item.error.message}`);
  }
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

function parseLimit(raw: string): number {
  const limit = Number.parseInt(raw, 10);
  if (!Number.isFinite(limit) || limit < 1) {
    throw new CliError("INVALID_ARGUMENT", `Invalid --limit value: "${raw}".`);
  }
  return limit;
}

const program = new Command();

program
  .name("localbook")
  .description("Read-only CLI for finding books in local independent bookstores")
  .version(CLI_VERSION);

program
  .command("search <query>")
  .description("Search books by title, author, or keywords")
  .option("-s, --source <id|all>", "Source adapter id, or all", "all")
  .option("-l, --limit <n>", "Maximum number of results (1-50)", "10")
  .option("--json", "Structured JSON output", false)
  .option("--no-cache", "Ignore the local disk cache")
  .action(async (query: string, opts: { source: string; limit: string; json: boolean; cache: boolean }) => {
    try {
      const res = await searchBooks(query, {
        source: opts.source,
        limit: parseLimit(opts.limit),
        noCache: !opts.cache,
      });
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
  .description("Look up a full book record by ISBN-10 or ISBN-13")
  .option("-s, --source <id|all>", "Source adapter id, or all", "all")
  .option("--json", "Structured JSON output", false)
  .option("--no-cache", "Ignore the local disk cache")
  .action(async (isbn: string, opts: { source: string; json: boolean; cache: boolean }) => {
    try {
      const res = await getBookByIsbn(isbn, { source: opts.source, noCache: !opts.cache });
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printBookHuman(res);
      }
    } catch (err) {
      handleError(err, opts.json);
    }
  });

program
  .command("stock <isbn>")
  .description("Check availability of a book in independent bookstores")
  .option("--postal-code <cp>", "Postal code used to rank nearby bookstores")
  .option("--cp <cp>", "Alias for --postal-code")
  .option("--city <city>", "Filter by city or municipality")
  .option("--province <province>", "Filter by province or region")
  .option("--strict-postal-code", "Show only exact postal code matches", false)
  .option("--strict-cp", "Alias for --strict-postal-code", false)
  .option("-s, --source <id|all>", "Source adapter id, or all", "all")
  .option("-l, --limit <n>", "Maximum number of bookstores to show", "20")
  .option("--json", "Structured JSON output", false)
  .option("--no-cache", "Ignore the local disk cache")
  .action(
    async (
      isbn: string,
      opts: {
        postalCode?: string;
        cp?: string;
        city?: string;
        province?: string;
        strictPostalCode: boolean;
        strictCp: boolean;
        source: string;
        limit: string;
        json: boolean;
        cache: boolean;
      }
    ) => {
      try {
        const postalCode = resolvePostalCode(opts);
        if (!postalCode) {
          throw new CliError("INVALID_ARGUMENT", "Provide --postal-code (or --cp).");
        }
        const res = await checkBookStock(isbn, {
          source: opts.source,
          postalCode,
          city: opts.city,
          province: opts.province,
          strictPostalCode: resolveStrictPostalCode(opts),
          limit: parseLimit(opts.limit),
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
  .command("bookstores")
  .description("List independent bookstores by postal code or province")
  .option("--postal-code <cp>", "Postal code (resolved to a region by the source adapter)")
  .option("--cp <cp>", "Alias for --postal-code")
  .option("--province <name>", "Province or region name")
  .option("--city <city>", "Filter by city or municipality")
  .option("--name <q>", "Filter by bookstore name")
  .option("-s, --source <id>", "Source adapter id, or all", "all")
  .option("-l, --limit <n>", "Maximum number of bookstores to show", "30")
  .option("--json", "Structured JSON output", false)
  .option("--no-cache", "Ignore the local disk cache")
  .action(
    async (opts: {
      postalCode?: string;
      cp?: string;
      province?: string;
      city?: string;
      name?: string;
      source: string;
      limit: string;
      json: boolean;
      cache: boolean;
    }) => {
      try {
        const postalCode = resolvePostalCode(opts);
        if (!postalCode && !opts.province) {
          throw new CliError("INVALID_ARGUMENT", "Provide --postal-code (or --cp) or --province.");
        }
        const res = await findBookstores({
          source: opts.source,
          postalCode,
          city: opts.city,
          province: opts.province,
          name: opts.name,
          limit: parseLimit(opts.limit),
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
  .command("sources")
  .description("List registered source adapters")
  .option("--json", "Structured JSON output", false)
  .action((opts: { json: boolean }) => {
    try {
      const res = listSources();
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printSourcesHuman(res);
      }
    } catch (err) {
      handleError(err, opts.json);
    }
  });

program
  .command("doctor")
  .description("Check per-source connectivity, selectors, local cache, and Node version")
  .option("-s, --source <id|all>", "Source adapter id, or all", "all")
  .option("--json", "Structured JSON output", false)
  .action(async (opts: { source: string; json: boolean }) => {
    try {
      const report = await runDoctor({ source: opts.source });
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

program
  .command("mcp")
  .description("Start the stdio MCP server")
  .action(async () => {
    try {
      await startMcpServer();
    } catch (err) {
      process.stderr.write(
        `[localbook] Fatal MCP startup error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`
      );
      process.exit(1);
    }
  });

program.parseAsync(process.argv);
