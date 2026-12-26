import { CliError } from "./types.js";

function isbn10CheckDigitValid(isbn: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = isbn[i]!;
    const value = ch === "X" ? 10 : Number(ch);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

function isbn13CheckDigitValid(isbn: string): boolean {
  if (!/^[0-9]{13}$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return sum % 10 === 0;
}

function isbn13CheckDigit(body12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function normalizeIsbn(raw: string): string {
  const cleaned = raw.replace(/[^0-9Xx]/g, "").toUpperCase();
  const validLength = cleaned.length === 10 || cleaned.length === 13;
  const validCheckDigit =
    cleaned.length === 10 ? isbn10CheckDigitValid(cleaned) : isbn13CheckDigitValid(cleaned);
  if (!validLength || !validCheckDigit) {
    throw new CliError(
      "INVALID_ISBN",
      `Invalid ISBN: "${raw}". Expected 10 or 13 digits (hyphens allowed) and a valid check digit.`,
      { details: { isbn: raw } }
    );
  }
  return cleaned;
}

/** Canonical ISBN-13 form used to compare ISBN-10 and ISBN-13 equivalents. */
export function toIsbn13(normalizedIsbn: string): string {
  if (normalizedIsbn.length === 13) return normalizedIsbn;
  const body = `978${normalizedIsbn.slice(0, 9)}`;
  return `${body}${isbn13CheckDigit(body)}`;
}

export function isbnsEquivalent(a: string, b: string): boolean {
  const left = a.replace(/[^0-9Xx]/g, "").toUpperCase();
  const right = b.replace(/[^0-9Xx]/g, "").toUpperCase();
  if ((left.length !== 10 && left.length !== 13) || (right.length !== 10 && right.length !== 13)) {
    return false;
  }
  return toIsbn13(left) === toIsbn13(right);
}
