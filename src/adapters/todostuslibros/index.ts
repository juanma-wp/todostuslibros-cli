import * as cheerio from "cheerio";
import {
  DEFAULT_CACHE_HTML_MS,
  DEFAULT_CACHE_STOCK_MS,
  PoliteHttpClient,
} from "../../core/http.js";
import { isbnsEquivalent, normalizeIsbn } from "../../core/isbn.js";
import { normalizeText } from "../../core/text.js";
import {
  Book,
  BookDetail,
  Bookstore,
  BookstoreSearchResult,
  BookstoreStock,
  CliError,
  SearchResult,
  SourceDoctorReport,
  StockMatchLevel,
  StockResult,
} from "../../core/types.js";
import type {
  BookstoreAdapter,
  BookstoreListOptions,
  IsbnLookupOptions,
  SearchOptions,
  StockOptions,
} from "../types.js";
import {
  coversSpanishPostalCode,
  findProvinceByName,
  findProvinceByPostalCode,
  normalizePostalCode,
} from "./provinces.js";
import { BOOK_SELECTORS, BOOKSTORE_SELECTORS, SEARCH_SELECTORS } from "./selectors.js";

export const SOURCE_ID = "todostuslibros";
export const BASE_URL = "https://www.todostuslibros.com";

export interface RawStockItem {
  bookshop_id: number;
  clientesinli: number;
  cantidad?: number | null;
  tipo_disponibilidad?: string | number | null;
  modalidad_ds?: string | null;
  pais?: string | null;
  nombre?: string | null;
  email?: string | null;
  telefono?: string | null;
  url?: string | null;
  web_libros?: string | null;
  direccion?: string | null;
  localidad?: string | null;
  codigo_postal?: string | null;
  latitud?: string | number | null;
  longitud?: string | number | null;
  provincia?: string | null;
  idprovincia?: number | null;
  permite_reservar?: string | null;
  b2c?: string | null;
  b2b?: string | null;
  schedule?: string | null;
  vacaciones?: string | null;
}

function cleanText(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function parsePriceValue(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.,]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function normalizeUrl(raw: string | undefined | null): string | null {
  const value = cleanText(raw);
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return `${BASE_URL}${value}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(value)) return `https://${value}`;
  return null;
}

function parseCoordinate(raw: string | number | undefined | null): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
  return Number.isFinite(n) ? n : null;
}

export function parseSearchHtml(
  html: string,
  query: string,
  limit = 10
): Omit<SearchResult, "fromCache"> {
  const $ = cheerio.load(html);

  const totalText = cleanText($(SEARCH_SELECTORS.resultCount).first().text()) || null;
  let totalEstimate: number | null = null;
  if (totalText) {
    const m = totalText.match(/de\s+(?:más\s+de\s+)?([0-9.]+)\s+resultados/i);
    if (m?.[1]) {
      const parsed = Number.parseInt(m[1].replace(/\./g, ""), 10);
      if (Number.isFinite(parsed)) totalEstimate = parsed;
    }
  }

  const results: Book[] = [];
  $(SEARCH_SELECTORS.bookItem).each((_, el) => {
    if (results.length >= limit) return false;
    const item = $(el);

    const titleAnchor = item.find(SEARCH_SELECTORS.titleLink).first();
    const title = cleanText(titleAnchor.text()) || cleanText(item.attr("data-gtm-titulo"));
    const url = normalizeUrl(titleAnchor.attr("href")) ?? "";
    if (!title || !url) return;

    const isbnFormatted =
      cleanText(item.find(SEARCH_SELECTORS.isbnText).first().text()) ||
      cleanText(item.attr("data-gtm-isbn")) ||
      null;
    const isbn = isbnFormatted ? isbnFormatted.replace(/[^0-9Xx]/g, "").toUpperCase() : "";

    const authorRaw = cleanText(item.find(SEARCH_SELECTORS.author).first().text());
    const authors = authorRaw
      ? authorRaw
          .split(/\s*[;|]\s*|\s+\/\s+/)
          .map((a) => cleanText(a))
          .filter(Boolean)
      : [];

    const publisher =
      cleanText(item.find(SEARCH_SELECTORS.publisherLink).first().text()) ||
      cleanText(item.attr("data-gtm-editorial")) ||
      null;

    const priceStrong = cleanText(item.find(SEARCH_SELECTORS.priceStrong).first().text());
    const priceBoxText = cleanText(item.find(SEARCH_SELECTORS.priceBox).first().text());
    const gtmPrice = item.attr("data-gtm-precio");
    const price = parsePriceValue(priceStrong) ?? parsePriceValue(gtmPrice);
    const priceText = priceStrong || (priceBoxText || null);

    const gtmDisp = item.attr("data-gtm-disponibilidad");
    const badgeText = cleanText(item.find(SEARCH_SELECTORS.availabilityBadge).first().text());
    const availability =
      badgeText ||
      (gtmDisp === "1" ? "Disponible" : gtmDisp === "0" ? "No disponible / bajo pedido" : null);

    const coverUrl = normalizeUrl(item.find(SEARCH_SELECTORS.coverImg).first().attr("src"));

    results.push({
      source: SOURCE_ID,
      title,
      authors,
      publisher,
      isbn,
      isbnFormatted,
      price,
      currency: "EUR",
      priceText,
      availability,
      coverUrl,
      url,
    });
  });

  return {
    source: SOURCE_ID,
    query,
    totalEstimate,
    totalText,
    count: results.length,
    results,
  };
}

export function parseBookDetailHtml(html: string, url: string): BookDetail {
  const $ = cheerio.load(html);

  const title = cleanText($(BOOK_SELECTORS.title).first().text());
  if (!title) {
    throw new CliError("PARSE_ERROR", "Could not extract the book title from the detail page.", {
      details: { url },
    });
  }

  const subtitle = cleanText($(BOOK_SELECTORS.subtitle).first().text()) || null;

  const authorSet = new Set<string>();
  $("h2.author a").each((_, el) => {
    const t = cleanText($(el).text());
    if (t) authorSet.add(t);
  });
  if (authorSet.size === 0) {
    const fallbackAuthor = cleanText($("h2.author").first().text());
    if (fallbackAuthor) authorSet.add(fallbackAuthor);
  }

  // Parse all <dl class="datos-tecnicos"> pairs
  const techMap = new Map<string, string>();
  const categories: string[] = [];
  const subjects: string[] = [];

  $(BOOK_SELECTORS.techDataList).each((_, dl) => {
    const children = $(dl).children("dt, dd").toArray();
    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      if (!node || node.tagName.toLowerCase() !== "dt") continue;
      const key = normalizeText(cleanText($(node).text()).replace(/:$/, ""));
      const next = children[i + 1];
      if (!next || next.tagName.toLowerCase() !== "dd") continue;
      const dd = $(next);
      const val = cleanText(dd.text());
      if (key && val) {
        techMap.set(key, val);
      }
      if (key.includes("categoria")) {
        dd.find("a").each((__, a) => {
          const txt = cleanText($(a).text());
          if (txt && !categories.includes(txt)) categories.push(txt);
        });
      }
      if (key.includes("materia")) {
        dd.find("a").each((__, a) => {
          const txt = cleanText($(a).text());
          if (txt && !subjects.includes(txt)) subjects.push(txt);
        });
      }
      if (key.includes("autoria") && authorSet.size === 0) {
        dd.find("a, span").each((__, a) => {
          const txt = cleanText($(a).text());
          if (txt) authorSet.add(txt);
        });
      }
    }
  });

  const isbnFormatted =
    cleanText($(BOOK_SELECTORS.availabilityContainer).first().attr("data-isbn")) ||
    techMap.get("isbn") ||
    null;
  const ean = techMap.get("ean") || null;
  const isbn = (ean || isbnFormatted || "").replace(/[^0-9Xx]/g, "").toUpperCase();

  const priceText = cleanText($(BOOK_SELECTORS.finalPrice).first().text()) || null;
  const price = parsePriceValue(priceText);

  const synopsisFull = cleanText($(BOOK_SELECTORS.synopsisFull).first().text());
  const synopsisShort = cleanText(
    $(BOOK_SELECTORS.synopsisShort).clone().find("a").remove().end().text()
  );
  const synopsis = synopsisFull || synopsisShort || null;

  const availabilityText = cleanText($(BOOK_SELECTORS.availabilityBadge).first().text()) || null;
  const badgeClasses = $(BOOK_SELECTORS.availabilityBadge).first().attr("class") ?? "";
  let availabilityLevel: BookDetail["availabilityLevel"] = "unknown";
  if (badgeClasses.includes("availability-high")) availabilityLevel = "high";
  else if (badgeClasses.includes("availability-medium")) availabilityLevel = "medium";
  else if (badgeClasses.includes("availability-low")) availabilityLevel = "low";
  else if (availabilityText && /no disponible/i.test(availabilityText)) availabilityLevel = "unavailable";

  const availableNumMatch = html.match(/var\s+availableNum\s*=\s*(\d+)/);
  const availableBookshopsCount = availableNumMatch?.[1]
    ? Number.parseInt(availableNumMatch[1], 10)
    : null;

  const canonical = normalizeUrl($(BOOK_SELECTORS.canonicalLink).first().attr("href")) || url;
  const coverUrl =
    normalizeUrl($(BOOK_SELECTORS.ogImageMeta).first().attr("content")) ||
    normalizeUrl($(BOOK_SELECTORS.coverImg).first().attr("src"));

  const pagesRaw = techMap.get("nº paginas") || techMap.get("n paginas") || techMap.get("paginas");
  const pages = pagesRaw ? Number.parseInt(pagesRaw.replace(/\D/g, ""), 10) || null : null;

  return {
    source: SOURCE_ID,
    title,
    subtitle,
    authors: [...authorSet],
    publisher: techMap.get("editorial") || null,
    isbn,
    isbnFormatted,
    ean,
    collection: techMap.get("coleccion") || null,
    publicationDate: techMap.get("fecha publicacion") || null,
    pages,
    binding: techMap.get("encuadernacion") || null,
    dimensions: techMap.get("dimensiones") || null,
    weight: techMap.get("peso") || null,
    language: techMap.get("idioma de publicacion") || techMap.get("idioma") || null,
    originalLanguage: techMap.get("idioma original") || null,
    publicationCountry: techMap.get("pais de publicacion") || null,
    categories,
    subjects,
    price,
    currency: "EUR",
    priceText,
    availability: availabilityText,
    availabilityLevel,
    availableBookshopsCount,
    synopsis,
    coverUrl,
    url: canonical,
    buyUrl: canonical,
  };
}

export interface StockFilterOptions {
  postalCode?: string;
  city?: string;
  province?: string;
  strictPostalCode?: boolean;
  limit?: number;
}

const MATCH_RANK: Record<StockMatchLevel, number> = {
  exact_cp: 0,
  same_area: 1,
  city: 2,
  same_province: 3,
  province: 4,
  all: 5,
};

export function parseStockResponse(
  rawItems: RawStockItem[],
  context: { isbn: string; isbnFormatted: string; title: string | null; bookUrl: string },
  filters: StockFilterOptions = {}
): Omit<StockResult, "fromCache"> {
  const cp = filters.postalCode ? normalizePostalCode(filters.postalCode) : null;
  const ciudad = filters.city ? cleanText(filters.city) : null;
  const provincia = filters.province ? cleanText(filters.province) : null;
  const strictCp = Boolean(filters.strictPostalCode);
  const limit = filters.limit ?? 20;

  const cpPrefix3 = cp ? cp.slice(0, 3) : null;
  const cpPrefix2 = cp ? cp.slice(0, 2) : null;
  const cpProvince = cp ? findProvinceByPostalCode(cp) : null;
  const provEntry = provincia ? findProvinceByName(provincia) : null;
  const ciudadNeedle = ciudad ? normalizeText(ciudad) : null;
  const provNeedle = provincia ? normalizeText(provincia) : null;

  const matched: BookstoreStock[] = [];

  for (const item of rawItems) {
    const itemCp = cleanText(item.codigo_postal) || null;
    const itemCity = cleanText(item.localidad) || null;
    const itemProv = cleanText(item.provincia) || null;
    const itemProvNorm = itemProv ? normalizeText(itemProv) : "";
    const itemCityNorm = itemCity ? normalizeText(itemCity) : "";

    let matchLevel: StockMatchLevel | null = null;

    if (cp) {
      if (itemCp === cp) {
        matchLevel = "exact_cp";
      } else if (!strictCp && itemCp && cpPrefix3 && itemCp.startsWith(cpPrefix3)) {
        matchLevel = "same_area";
      } else if (
        !strictCp &&
        ((itemCp && cpPrefix2 && itemCp.startsWith(cpPrefix2)) ||
          (cpProvince && item.idprovincia === cpProvince.id))
      ) {
        matchLevel = "same_province";
      }
    } else if (ciudadNeedle) {
      if (itemCityNorm.includes(ciudadNeedle)) {
        matchLevel = "city";
      }
    } else if (provNeedle) {
      if (
        (provEntry && item.idprovincia === provEntry.id) ||
        itemProvNorm.includes(provNeedle)
      ) {
        matchLevel = "province";
      }
    } else {
      matchLevel = "all";
    }

    if (!matchLevel) continue;

    // If --ciudad was combined with --cp or --provincia, enforce city match too
    if (ciudadNeedle && matchLevel !== "city" && !itemCityNorm.includes(ciudadNeedle)) {
      continue;
    }

    const isDelayed = String(item.tipo_disponibilidad ?? "0") === "1" || item.modalidad_ds === "S";
    const availabilityStatus = isDelayed ? "available_2_3_days" : "available_today";
    const availabilityLabel = isDelayed ? "Disponible en 2-3 días" : "Disponible hoy";

    matched.push({
      source: SOURCE_ID,
      bookshopId: item.bookshop_id,
      sinliId: item.clientesinli,
      name: cleanText(item.nombre) || "Librería sin nombre",
      address: cleanText(item.direccion) || null,
      postalCode: itemCp,
      city: itemCity,
      province: itemProv,
      provinceId: item.idprovincia ?? null,
      country: cleanText(item.pais) || null,
      phone: cleanText(item.telefono) || null,
      email: cleanText(item.email) || null,
      website: normalizeUrl(item.web_libros || item.url),
      schedule: cleanText(item.schedule) || null,
      latitude: parseCoordinate(item.latitud),
      longitude: parseCoordinate(item.longitud),
      quantity: item.cantidad ?? null,
      availabilityStatus,
      availabilityLabel,
      allowsReservation: item.permite_reservar === "S",
      supportsOnlineSale: item.b2c === "S",
      onVacation: item.vacaciones === "SI",
      matchLevel,
      bookUrl: context.bookUrl,
    });
  }

  matched.sort((a, b) => {
    const rankDiff = MATCH_RANK[a.matchLevel] - MATCH_RANK[b.matchLevel];
    if (rankDiff !== 0) return rankDiff;
    if (a.availabilityStatus !== b.availabilityStatus) {
      return a.availabilityStatus === "available_today" ? -1 : 1;
    }
    return a.name.localeCompare(b.name, "es");
  });

  const sliced = matched.slice(0, limit);

  return {
    source: SOURCE_ID,
    isbn: context.isbn,
    isbnFormatted: context.isbnFormatted,
    title: context.title,
    bookUrl: context.bookUrl,
    filters: {
      postalCode: cp,
      city: ciudad,
      province: provincia,
      strictPostalCode: strictCp,
    },
    totalBookshopsSpain: rawItems.length,
    matchedCount: matched.length,
    bookshops: sliced,
  };
}

export function parseBookstoresHtml(
  html: string,
  filters: {
    postalCode?: string | null;
    city?: string | null;
    province?: string | null;
    provinceId?: number | null;
    name?: string | null;
    limit?: number;
  } = {}
): Omit<BookstoreSearchResult, "fromCache"> {
  const $ = cheerio.load(html);
  const pageTitle = cleanText($(BOOKSTORE_SELECTORS.pageTitle).first().text()) || null;
  const ciudadNeedle = filters.city ? normalizeText(filters.city) : null;
  const limit = filters.limit ?? 30;

  const bookstores: Bookstore[] = [];

  $(BOOKSTORE_SELECTORS.card).each((_, el) => {
    if (bookstores.length >= limit) return false;
    const card = $(el);
    const nameLink = card.find(BOOKSTORE_SELECTORS.nameLink).first();
    const name = cleanText(nameLink.text());
    const url = normalizeUrl(nameLink.attr("href")) ?? "";
    if (!name || !url) return;

    const idMatch = url.match(/_(\d+)(?:\/?$)/);
    const id = idMatch?.[1] ?? null;

    // Extract address text after the <a> element
    const addrEl = card.find(BOOKSTORE_SELECTORS.address).first().clone();
    addrEl.find("a.name").remove();
    const fullAddress = cleanText(addrEl.text()) || null;

    let address: string | null = fullAddress;
    let city: string | null = null;
    let province: string | null = null;

    if (fullAddress) {
      const parts = fullAddress
        .split(",")
        .map((p) => cleanText(p))
        .filter(Boolean);
      if (parts.length >= 3) {
        province = parts[parts.length - 1] ?? null;
        city = parts[parts.length - 2] ?? null;
        address = parts.slice(0, -2).join(", ");
      } else if (parts.length === 2) {
        city = parts[0] ?? null;
        province = parts[1] ?? null;
      }
    }

    if (ciudadNeedle) {
      const cityNorm = normalizeText(city ?? "");
      const fullNorm = normalizeText(fullAddress ?? "");
      if (!cityNorm.includes(ciudadNeedle) && !fullNorm.includes(ciudadNeedle)) {
        return;
      }
    }

    bookstores.push({
      source: SOURCE_ID,
      id,
      name,
      address,
      city,
      province,
      fullAddress,
      url,
    });
  });

  return {
    source: SOURCE_ID,
    filters: {
      postalCode: filters.postalCode ?? null,
      city: filters.city ?? null,
      province: filters.province ?? null,
      provinceId: filters.provinceId ?? null,
      name: filters.name ?? null,
    },
    pageTitle,
    count: bookstores.length,
    bookstores,
  };
}

export function findSearchResultByIsbn(results: Book[], requestedIsbn: string): Book {
  const match = results.find((book) => book.isbn && isbnsEquivalent(requestedIsbn, book.isbn));
  if (!match) {
    throw new CliError("NOT_FOUND", `No book found with ISBN ${requestedIsbn}.`, {
      details: { isbn: requestedIsbn },
    });
  }
  return match;
}

function assertResolvedBookIsbn(requestedIsbn: string, resolvedIsbn: string): void {
  if (!resolvedIsbn || !isbnsEquivalent(requestedIsbn, resolvedIsbn)) {
    throw new CliError("NOT_FOUND", `No book found with ISBN ${requestedIsbn}.`, {
      details: { isbn: requestedIsbn, resolvedIsbn: resolvedIsbn || null },
    });
  }
}

export class TodosTusLibrosAdapter implements BookstoreAdapter {
  public readonly id = SOURCE_ID;
  public readonly name = "TodosTusLibros";
  public readonly homepage = BASE_URL;
  public readonly countries = ["ES"];
  public readonly capabilities = {
    search: true,
    isbn: true,
    stock: true,
    bookstores: true,
  };
  public readonly http: PoliteHttpClient;

  constructor(http?: PoliteHttpClient) {
    this.http = http ?? new PoliteHttpClient();
  }

  coversPostalCode(postalCode: string): boolean {
    return coversSpanishPostalCode(postalCode);
  }

  async search(query: string, options: SearchOptions = {}): Promise<SearchResult> {
    const trimmed = cleanText(query);
    if (!trimmed) {
      throw new CliError("INVALID_ARGUMENT", "Search query cannot be empty.");
    }
    const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
    const url = `${BASE_URL}/busquedas?keyword=${encodeURIComponent(trimmed)}`;
    const res = await this.http.fetchHtml(url, {
      noCache: options.noCache,
      ttlMs: DEFAULT_CACHE_HTML_MS,
    });

    // If TodosTusLibros redirected directly to a book detail page (e.g. exact ISBN search)
    if (res.finalUrl.includes("/libros/")) {
      const detail = parseBookDetailHtml(res.html, res.finalUrl);
      const book: Book = {
        source: SOURCE_ID,
        title: detail.title,
        authors: detail.authors,
        publisher: detail.publisher,
        isbn: detail.isbn,
        isbnFormatted: detail.isbnFormatted,
        price: detail.price,
        currency: detail.currency,
        priceText: detail.priceText,
        availability: detail.availability,
        coverUrl: detail.coverUrl,
        url: detail.url,
      };
      return {
        source: SOURCE_ID,
        query: trimmed,
        totalEstimate: 1,
        totalText: "1 result (direct redirect to book page)",
        count: 1,
        fromCache: res.fromCache,
        results: [book],
      };
    }

    const parsed = parseSearchHtml(res.html, trimmed, limit);
    if (parsed.results.length === 0 && !parsed.totalText) {
      throw new CliError("PARSE_ERROR", "Search page did not match expected TodosTusLibros selectors.", {
        details: { url, source: SOURCE_ID },
      });
    }
    return { ...parsed, fromCache: res.fromCache };
  }

  async getByIsbn(
    rawIsbn: string,
    options: IsbnLookupOptions & { requireSession?: boolean } = {}
  ): Promise<{ book: BookDetail; fromCache: boolean; cookies: string; csrfToken: string | null }> {
    const isbn = normalizeIsbn(rawIsbn);
    const searchUrl = `${BASE_URL}/busquedas?keyword=${encodeURIComponent(isbn)}`;
    const res = await this.http.fetchHtml(searchUrl, {
      noCache: options.noCache,
      ttlMs: DEFAULT_CACHE_HTML_MS,
      requireSession: options.requireSession,
    });

    if (res.finalUrl.includes("/libros/")) {
      const book = parseBookDetailHtml(res.html, res.finalUrl);
      assertResolvedBookIsbn(isbn, book.isbn);
      return {
        book,
        fromCache: res.fromCache,
        cookies: res.cookies,
        csrfToken: res.csrfToken,
      };
    }

    // Fallback: search page returned list instead of redirect — match the requested ISBN only
    const searchParsed = parseSearchHtml(res.html, isbn, 12);
    const match = findSearchResultByIsbn(searchParsed.results, isbn);

    const detailRes = await this.http.fetchHtml(match.url, {
      noCache: options.noCache,
      ttlMs: DEFAULT_CACHE_HTML_MS,
      requireSession: options.requireSession,
    });
    const book = parseBookDetailHtml(detailRes.html, detailRes.finalUrl);
    assertResolvedBookIsbn(isbn, book.isbn);
    return {
      book,
      fromCache: detailRes.fromCache,
      cookies: detailRes.cookies,
      csrfToken: detailRes.csrfToken,
    };
  }

  async getStock(rawIsbn: string, options: StockOptions = {}): Promise<StockResult> {
    const isbn = normalizeIsbn(rawIsbn);
    if (options.postalCode) {
      normalizePostalCode(options.postalCode);
    }

    // Fetch book metadata (cached when possible) so we have title, buyUrl, and hyphenated ISBN
    const bookLookup = await this.getByIsbn(isbn, { noCache: options.noCache });
    assertResolvedBookIsbn(isbn, bookLookup.book.isbn);
    const isbnFormatted = bookLookup.book.isbnFormatted || isbn;

    const stockRes = await this.http.postJsonCached<RawStockItem[]>(
      `${BASE_URL}/libro/disponibilidad/`,
      { isbn: isbnFormatted },
      {
        cacheKey: `STOCK:${isbnFormatted}`,
        noCache: options.noCache,
        ttlMs: DEFAULT_CACHE_STOCK_MS,
        getSession: async () => {
          if (bookLookup.cookies && bookLookup.csrfToken) {
            return {
              cookies: bookLookup.cookies,
              csrfToken: bookLookup.csrfToken,
              referer: bookLookup.book.url,
            };
          }
          const fresh = await this.http.fetchHtml(bookLookup.book.url, {
            requireSession: true,
          });
          return {
            cookies: fresh.cookies,
            csrfToken: fresh.csrfToken ?? "",
            referer: fresh.finalUrl,
          };
        },
      }
    );

    if (!Array.isArray(stockRes.data)) {
      throw new CliError("PARSE_ERROR", "Stock response is not a JSON list.");
    }

    const parsed = parseStockResponse(
      stockRes.data,
      {
        isbn,
        isbnFormatted,
        title: bookLookup.book.title,
        bookUrl: bookLookup.book.url,
      },
      options
    );

    return { ...parsed, fromCache: stockRes.fromCache };
  }

  async listBookstores(options: BookstoreListOptions = {}): Promise<BookstoreSearchResult> {
    let cp: string | null = null;
    let provinceId: number | null = null;
    let resolvedProvinceName: string | null = options.province ?? null;

    if (options.postalCode) {
      cp = normalizePostalCode(options.postalCode);
      const prov = findProvinceByPostalCode(cp);
      if (!prov) {
        throw new CliError(
          "INVALID_ARGUMENT",
          `No Spanish province matches postal code "${cp}".`,
          { details: { postalCode: cp } }
        );
      }
      provinceId = prov.id;
      resolvedProvinceName = prov.name;
    } else if (options.province) {
      const prov = findProvinceByName(options.province);
      if (!prov) {
        throw new CliError(
          "INVALID_ARGUMENT",
          `Province "${options.province}" was not found.`,
          { details: { province: options.province } }
        );
      }
      provinceId = prov.id;
      resolvedProvinceName = prov.name;
    }

    const params = new URLSearchParams();
    if (options.name) params.set("name", cleanText(options.name));
    if (provinceId !== null) params.set("province_id", String(provinceId));

    const qs = params.toString();
    const url = `${BASE_URL}/librerias${qs ? `?${qs}` : ""}`;

    const res = await this.http.fetchHtml(url, {
      noCache: options.noCache,
      ttlMs: DEFAULT_CACHE_HTML_MS,
    });

    const parsed = parseBookstoresHtml(res.html, {
      postalCode: cp,
      city: options.city ?? null,
      province: resolvedProvinceName,
      provinceId,
      name: options.name ?? null,
      limit: options.limit ?? 30,
    });

    if (parsed.bookstores.length === 0 && !parsed.pageTitle) {
      throw new CliError("PARSE_ERROR", "Bookstore directory page did not match expected selectors.", {
        details: { url, source: SOURCE_ID },
      });
    }

    return { ...parsed, fromCache: res.fromCache };
  }

  async doctor(): Promise<SourceDoctorReport> {
    const start = Date.now();
    let connOk = false;
    let status: number | null = null;
    let error: string | undefined;
    const checked: string[] = [];
    let selectorsOk = false;
    let selectorError: string | undefined;

    try {
      const res = await this.http.fetchHtml(`${BASE_URL}/`, { ttlMs: DEFAULT_CACHE_HTML_MS });
      status = res.status;
      connOk = res.status >= 200 && res.status < 400;
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
      if (err instanceof CliError && err.statusCode) status = err.statusCode;
    }

    const latencyMs = Date.now() - start;

    if (connOk) {
      try {
        const searchUrl = `${BASE_URL}/busquedas?keyword=${encodeURIComponent("don quijote")}`;
        const searchRes = await this.http.fetchHtml(searchUrl, { ttlMs: DEFAULT_CACHE_HTML_MS });
        const $search = cheerio.load(searchRes.html);
        checked.push(SEARCH_SELECTORS.bookItem, SEARCH_SELECTORS.resultCount);
        const hasSearchMarkup =
          $search(SEARCH_SELECTORS.bookItem).length > 0 ||
          Boolean(cleanText($search(SEARCH_SELECTORS.resultCount).first().text()));
        if (!hasSearchMarkup) {
          throw new CliError("PARSE_ERROR", "Search selectors did not match the live TodosTusLibros markup.");
        }

        const storesUrl = `${BASE_URL}/librerias?province_id=30`;
        const storesRes = await this.http.fetchHtml(storesUrl, { ttlMs: DEFAULT_CACHE_HTML_MS });
        const $stores = cheerio.load(storesRes.html);
        checked.push(BOOKSTORE_SELECTORS.card, BOOKSTORE_SELECTORS.pageTitle);
        const hasStoreMarkup =
          $stores(BOOKSTORE_SELECTORS.card).length > 0 ||
          Boolean(cleanText($stores(BOOKSTORE_SELECTORS.pageTitle).first().text()));
        if (!hasStoreMarkup) {
          throw new CliError("PARSE_ERROR", "Bookstore selectors did not match the live TodosTusLibros markup.");
        }
        selectorsOk = true;
      } catch (err) {
        selectorError = err instanceof Error ? err.message : String(err);
      }
    } else {
      selectorError = "Skipped selector checks because connectivity failed.";
    }

    return {
      source: SOURCE_ID,
      ok: connOk && selectorsOk,
      homepage: BASE_URL,
      connectivity: {
        ok: connOk,
        status,
        latencyMs,
        ...(error ? { error } : {}),
      },
      selectors: {
        ok: selectorsOk,
        checked,
        ...(selectorError ? { error: selectorError } : {}),
      },
    };
  }
}

export const todostuslibrosAdapter = new TodosTusLibrosAdapter();

