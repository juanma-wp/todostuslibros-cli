export type ErrorCode =
  | "INVALID_ARGUMENT"
  | "INVALID_ISBN"
  | "NOT_FOUND"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "PARSE_ERROR"
  | "CSRF_ERROR"
  | "CACHE_ERROR"
  | "UNKNOWN_SOURCE";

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

export interface SourceError {
  source: string;
  error: {
    code: ErrorCode;
    message: string;
    statusCode?: number;
    details?: Record<string, unknown>;
  };
}

export interface Book {
  source: string;
  title: string;
  authors: string[];
  publisher: string | null;
  isbn: string;
  isbnFormatted: string | null;
  price: number | null;
  currency: string;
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
  source: string;
  query: string;
  totalEstimate: number | null;
  totalText: string | null;
  count: number;
  fromCache: boolean;
  results: Book[];
  errors?: SourceError[];
}

export type StockMatchLevel = "exact_cp" | "same_area" | "same_province" | "city" | "province" | "all";

export interface BookstoreStock {
  source: string;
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
  source: string;
  isbn: string;
  isbnFormatted: string;
  title: string | null;
  bookUrl: string;
  filters: {
    postalCode: string | null;
    city: string | null;
    province: string | null;
    strictPostalCode: boolean;
  };
  totalBookshopsSpain: number;
  matchedCount: number;
  fromCache: boolean;
  bookshops: BookstoreStock[];
  errors?: SourceError[];
}

export interface Bookstore {
  source: string;
  id: string | null;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  fullAddress: string | null;
  url: string;
}

export interface BookstoreSearchResult {
  source: string;
  filters: {
    postalCode: string | null;
    city: string | null;
    province: string | null;
    provinceId: number | null;
    name: string | null;
  };
  pageTitle: string | null;
  count: number;
  fromCache: boolean;
  bookstores: Bookstore[];
  errors?: SourceError[];
}

export interface IsbnLookupResult {
  source: string;
  fromCache: boolean;
  book: BookDetail;
  books?: BookDetail[];
  errors?: SourceError[];
}

export interface SourceInfo {
  id: string;
  name: string;
  countries: string[];
  homepage: string;
  capabilities: {
    search: boolean;
    isbn: boolean;
    stock: boolean;
    bookstores: boolean;
  };
}

export interface SourcesResult {
  count: number;
  sources: SourceInfo[];
}

export interface SourceDoctorReport {
  source: string;
  ok: boolean;
  homepage: string;
  connectivity: {
    ok: boolean;
    status: number | null;
    latencyMs: number;
    error?: string;
  };
  selectors: {
    ok: boolean;
    checked: string[];
    error?: string;
  };
}

export interface DoctorReport {
  ok: boolean;
  version: string;
  nodeVersion: string;
  source: string;
  cache: {
    dir: string;
    writable: boolean;
    entries: number;
  };
  rateLimitMs: number;
  sources: SourceDoctorReport[];
  errors?: SourceError[];
}
