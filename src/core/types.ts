export type ErrorCode =
  | "INVALID_ARGUMENT"
  | "INVALID_ISBN"
  | "NOT_FOUND"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "PARSE_ERROR"
  | "CSRF_ERROR"
  | "CACHE_ERROR";

export class CliError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode?: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { statusCode?: number; details?: Record<string, unknown>; cause?: unknown }
  ) {
    super(message, { cause: options?.cause });
    this.name = "CliError";
    this.code = code;
    this.statusCode = options?.statusCode;
    this.details = options?.details;
  }

  toJSON(): { error: { code: ErrorCode; message: string; statusCode?: number; details?: Record<string, unknown> } } {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.statusCode !== undefined ? { statusCode: this.statusCode } : {}),
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

export interface Book {
  title: string;
  authors: string[];
  publisher: string | null;
  isbn: string;
  isbnFormatted: string | null;
  price: number | null;
  currency: "EUR";
  priceText: string | null;
  availability: string | null;
  coverUrl: string | null;
  url: string;
}

export interface BookDetail extends Book {
  subtitle: string | null;
  ean: string | null;
  collection: string | null;
  publicationDate: string | null;
  pages: number | null;
  binding: string | null;
  dimensions: string | null;
  weight: string | null;
  language: string | null;
  originalLanguage: string | null;
  publicationCountry: string | null;
  categories: string[];
  subjects: string[];
  synopsis: string | null;
  availabilityLevel: "high" | "medium" | "low" | "unavailable" | "unknown";
  availableBookshopsCount: number | null;
  buyUrl: string;
}

export interface SearchResult {
  source: "todostuslibros";
  query: string;
  totalEstimate: number | null;
  totalText: string | null;
  count: number;
  fromCache: boolean;
  results: Book[];
}

export type StockMatchLevel = "exact_cp" | "same_area" | "same_province" | "city" | "province" | "all";

export interface BookstoreStock {
  bookshopId: number;
  sinliId: number;
  name: string;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  province: string | null;
  provinceId: number | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  schedule: string | null;
  latitude: number | null;
  longitude: number | null;
  quantity: number | null;
  availabilityStatus: "available_today" | "available_2_3_days";
  availabilityLabel: string;
  allowsReservation: boolean;
  supportsOnlineSale: boolean;
  onVacation: boolean;
  matchLevel: StockMatchLevel;
  bookUrl: string;
}

export interface StockResult {
  source: "todostuslibros";
  isbn: string;
  isbnFormatted: string;
  title: string | null;
  bookUrl: string;
  filters: {
    cp: string | null;
    ciudad: string | null;
    provincia: string | null;
    strictCp: boolean;
  };
  totalBookshopsSpain: number;
  matchedCount: number;
  fromCache: boolean;
  bookshops: BookstoreStock[];
}

export interface Bookstore {
  id: string | null;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  fullAddress: string | null;
  url: string;
}

export interface BookstoreSearchResult {
  source: "todostuslibros";
  filters: {
    cp: string | null;
    ciudad: string | null;
    provincia: string | null;
    provinceId: number | null;
    query: string | null;
  };
  pageTitle: string | null;
  count: number;
  fromCache: boolean;
  bookstores: Bookstore[];
}

export interface DoctorReport {
  ok: boolean;
  version: string;
  nodeVersion: string;
  source: "todostuslibros";
  baseUrl: string;
  connectivity: {
    ok: boolean;
    status: number | null;
    latencyMs: number;
    error?: string;
  };
  cache: {
    dir: string;
    writable: boolean;
    entries: number;
  };
  rateLimitMs: number;
}
