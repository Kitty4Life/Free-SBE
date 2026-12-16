import { findAddressCandidates, formatAddress } from "./address";
import type { ParsedAddress } from "./types";

export type ReceiptParse = {
  ocrText: string;
  address: ParsedAddress | null;
  addressQuery: string;
  merchantHint: string | null;
  phoneHint: string | null;
  peopleHints: string[];
};

const PHONE_RE = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
const DATE_RE = /\b(?:\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})\b/;
const MONEY_RE = /\$?\d+\.\d{2}\b/;
const SKIP_LINE =
  /^(receipt|invoice|order|thank you|thanks|welcome|visit|www\.|http|tel|phone|fax|date|time|cashier|server|table|qty|item|subtotal|tax|total|change|visa|mastercard|amex|debit|credit|approved|auth)\b/i;

const PERSON_LABEL =
  /^(?:customer|guest|bill to|sold to|ship to|deliver to|delivery to|resident|household|name|patient|client)\s*[:\-]\s*(.+)$/i;

export function extractPhone(text: string): string | null {
  const match = text.match(PHONE_RE);
  return match ? match[0] : null;
}

export function extractPeople(text: string): string[] {
  const people: string[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const labeled = line.match(PERSON_LABEL);
    if (labeled?.[1]) {
      people.push(...splitPeople(labeled[1]));
      continue;
    }
    if (/^(?:customer|guest|bill to|sold to|ship to|deliver to|delivery to|resident|household|name|patient|client|service for)\s*[:\-]?\s*$/i.test(line) && lines[i + 1]) {
      people.push(...splitPeople(lines[i + 1]));
      continue;
    }
    if (/\b(?:household|residents?|tenants?)\b/i.test(line) && /[A-Za-z]/.test(line)) {
      const after = line.replace(/^.*?\b(?:household|residents?|tenants?)\b[:\s]*/i, "");
      if (after && after !== line) people.push(...splitPeople(after));
    }
  }

  const unique: string[] = [];
  for (const person of people) {
    const clean = person.replace(/\s+/g, " ").trim();
    if (clean.length < 3 || clean.length > 60) continue;
    if (!/[A-Za-z]/.test(clean)) continue;
    if (!unique.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      unique.push(clean);
    }
  }
  return unique.slice(0, 6);
}

function splitPeople(value: string): string[] {
  return value
    .split(/\s*(?:,|&|\/|\band\b)\s*/i)
    .map((part) => part.replace(/[^A-Za-z .'\-]/g, "").trim())
    .filter((part) => /^[A-Za-z][A-Za-z .'\-]{1,40}$/.test(part) && part.split(" ").length <= 4);
}

export function extractMerchant(text: string, address: ParsedAddress | null): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 8)) {
    if (SKIP_LINE.test(line)) continue;
    if (PHONE_RE.test(line) || DATE_RE.test(line) || MONEY_RE.test(line)) continue;
    if (address && (line.includes(address.line1) || (address.postal && line.includes(address.postal)))) continue;
    if (/^\d/.test(line)) continue;
    if (line.length < 3 || line.length > 48) continue;
    if (/^[A-Z0-9 &'’.\-]{3,48}$/.test(line) || /^[A-Za-z][A-Za-z0-9 &'’.\-]{2,47}$/.test(line)) {
      return line.replace(/\s+/g, " ");
    }
  }
  return null;
}

export function parseReceipt(ocrText: string): ReceiptParse {
  const address = findAddressCandidates(ocrText)[0] ?? null;
  return {
    ocrText,
    address,
    addressQuery: address ? formatAddress(address) : "",
    merchantHint: extractMerchant(ocrText, address),
    phoneHint: extractPhone(ocrText),
    peopleHints: extractPeople(ocrText),
  };
}
