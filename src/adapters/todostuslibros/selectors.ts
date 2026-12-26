/**
 * Centralized CSS selectors for https://www.todostuslibros.com/
 * Update this single file if the site markup changes.
 */

export const SEARCH_SELECTORS = {
  resultCount: ".recuento-libros",
  bookItem: "li.book-col",
  titleLink: ".book-content p.title a",
  author: ".book-content p.author",
  isbnText: ".book-content .data_isbn .isbn-text",
  publisherLink: ".book-content p.data a",
  priceBox: ".book-price",
  priceStrong: ".book-price strong",
  coverImg: ".book-image img",
  availabilityBadge: ".book-location .availability, .availability",
} as const;

export const BOOK_SELECTORS = {
  csrfMeta: 'meta[name="csrf-token"]',
  ogImageMeta: 'meta[property="og:image"]',
  canonicalLink: 'link[rel="canonical"]',
  title: "h1.title",
  subtitle: "h2.subtitle",
  authors: "h2.author a, h2.author",
  finalPrice: ".js-main-book-price-final",
  originalPrice: ".js-main-book-price-original",
  synopsisFull: "#collapseSynopsis",
  synopsisShort: ".synopsis-short",
  availabilityBadge: "span.availability",
  availabilityContainer: ".availability-bookshops",
  techDataList: "dl.datos-tecnicos",
  coverImg: ".book-image img, .portada img",
} as const;

export const BOOKSTORE_SELECTORS = {
  pageTitle: "h1.page-title",
  card: ".bookshoplist .bookshop, .col-md-4.bookshop",
  address: "address.address",
  nameLink: "address.address a.name",
} as const;
