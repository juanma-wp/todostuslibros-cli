import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  parseBookDetailHtml,
  parseBookstoresHtml,
  parseSearchHtml,
  parseStockResponse,
  RawStockItem,
} from "../src/adapters/todostuslibros/index.js";
import {
  findProvinceByName,
  findProvinceByPostalCode,
  normalizePostalCode,
} from "../src/adapters/todostuslibros/provinces.js";
import { normalizeIsbn } from "../src/core/isbn.js";
import { CliError } from "../src/core/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

test("normalizeIsbn handles hyphens, spaces, ISBN-10/13 and rejects invalid input", () => {
  assert.equal(normalizeIsbn("978-84-204-1214-6"), "9788420412146");
  assert.equal(normalizeIsbn(" 978 84 204 1214 6 "), "9788420412146");
  assert.equal(normalizeIsbn("84-204-1214-7"), "8420412147");
  assert.equal(normalizeIsbn("0-9752298-0-X"), "097522980X");
  assert.throws(() => normalizeIsbn("12345"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ISBN";
  });
});

test("province lookup maps postal codes and names accurately (including Palencia quirk)", () => {
  assert.equal(normalizePostalCode("30001"), "30001");
  assert.equal(findProvinceByPostalCode("30001")?.id, 30);
  assert.equal(findProvinceByPostalCode("30001")?.name, "Murcia");
  assert.equal(findProvinceByPostalCode("34001")?.id, 53);
  assert.equal(findProvinceByPostalCode("34001")?.name, "Palencia");
  assert.equal(findProvinceByName("murcia")?.id, 30);
  assert.equal(findProvinceByName("Málaga")?.id, 29);
  assert.throws(() => normalizePostalCode("300"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ARGUMENT";
  });
});

test("parseSearchHtml extracts books, prices, ISBNs, and result count from real fixture", () => {
  const html = fixture("search-don-quijote.html");
  const res = parseSearchHtml(html, "don quijote", 5);

  assert.equal(res.source, "todostuslibros");
  assert.equal(res.query, "don quijote");
  assert.equal(res.count, 5);
  assert.equal(res.results.length, 5);
  assert.ok((res.totalEstimate ?? 0) > 10000);
  assert.ok(res.results.every((book) => book.source === "todostuslibros"));

  const priced = res.results.find((b) => b.price !== null);
  assert.ok(priced, "expected at least one book with numeric price in first 5 results");
  assert.equal(priced.currency, "EUR");
  assert.ok(priced.url.startsWith("https://www.todostuslibros.com/libros/"));
  assert.equal(priced.isbn.length, 13);
});

test("parseBookDetailHtml extracts full metadata from real Don Quijote RAE fixture", () => {
  const html = fixture("book-9788420412146.html");
  const url =
    "https://www.todostuslibros.com/libros/don-quijote-de-la-mancha-edicion-conmemorativa-de-la-rae-y-la-asale_978-84-204-1214-6";
  const book = parseBookDetailHtml(html, url);

  assert.equal(book.source, "todostuslibros");
  assert.match(book.title, /Don Quijote de la Mancha/i);
  assert.match(book.subtitle ?? "", /CENTENARIO CERVANTES/i);
  assert.deepEqual(book.authors, ["Miguel de Cervantes"]);
  assert.equal(book.publisher, "RAE");
  assert.equal(book.isbn, "9788420412146");
  assert.equal(book.isbnFormatted, "978-84-204-1214-6");
  assert.equal(book.price, 21.9);
  assert.equal(book.currency, "EUR");
  assert.equal(book.pages, 1376);
  assert.equal(book.binding, "Cartoné");
  assert.equal(book.language, "Castellano");
  assert.equal(book.publicationDate, "10-09-2015");
  assert.equal(book.availabilityLevel, "high");
  assert.ok((book.availableBookshopsCount ?? 0) > 100);
  assert.ok((book.synopsis?.length ?? 0) > 200);
  assert.equal(book.buyUrl, url);
});

test("parseStockResponse filters and ranks Murcia bookstores by CP proximity and availability", () => {
  const raw = JSON.parse(fixture("stock-9788420412146.json")) as RawStockItem[];
  const ctx = {
    isbn: "9788420412146",
    isbnFormatted: "978-84-204-1214-6",
    title: "Don Quijote de la Mancha",
    bookUrl: "https://www.todostuslibros.com/libros/don-quijote_978-84-204-1214-6",
  };

  const res = parseStockResponse(raw, ctx, { postalCode: "30001" });
  assert.equal(res.totalBookshopsSpain, raw.length);
  assert.equal(res.matchedCount, 4);
  assert.equal(res.bookshops[0]?.postalCode, "30007");
  assert.equal(res.bookshops[0]?.matchLevel, "same_area");
  assert.equal(res.bookshops[0]?.source, "todostuslibros");
  assert.match(res.bookshops[0]?.name ?? "", /Corelia/i);
  // Within same_province, available_today (Alcaraz Cómic) comes before available_2_3_days
  assert.equal(res.bookshops[1]?.availabilityStatus, "available_today");
  assert.match(res.bookshops[1]?.name ?? "", /Alcaraz/i);
  assert.ok(res.bookshops[1]?.website?.startsWith("https://"));

  const strict = parseStockResponse(raw, ctx, { postalCode: "30001", strictPostalCode: true });
  assert.equal(strict.matchedCount, 0);

  const exact = parseStockResponse(raw, ctx, { postalCode: "30007", strictPostalCode: true });
  assert.equal(exact.matchedCount, 1);
  assert.equal(exact.bookshops[0]?.matchLevel, "exact_cp");
});

test("parseBookstoresHtml extracts Murcia bookstores and supports city filtering", () => {
  const html = fixture("bookstores-murcia.html");
  const all = parseBookstoresHtml(html, { postalCode: "30001", province: "Murcia", provinceId: 30 });
  assert.equal(all.count, 10);
  assert.match(all.pageTitle ?? "", /Murcia/i);
  assert.ok(all.bookstores.some((b) => /Corelia/i.test(b.name)));
  assert.ok(all.bookstores.every((b) => b.source === "todostuslibros"));
  assert.ok(all.bookstores.every((b) => b.url.startsWith("https://www.todostuslibros.com/libreria/")));

  const cartagena = parseBookstoresHtml(html, { city: "Cartagena", province: "Murcia", provinceId: 30 });
  assert.ok(cartagena.count >= 1);
  assert.ok(cartagena.bookstores.every((b) => /cartagena/i.test(b.city ?? "")));
});
