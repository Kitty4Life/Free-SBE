import { requireIdentity } from "../../../cursor/identity.js";
import { formatAddress, parseAddress } from "../../../lib/address";
import { attachFrontPhoto } from "../../../lib/front-photo";
import { lookupPlace } from "../../../lib/lookup";
import { allowRequest } from "../../../lib/rate-limit";
import type { LookupRequest, ParsedAddress } from "../../../lib/types";

export const dynamic = "force-dynamic";

const MAX_BODY = 24_000;

function asString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function asParsed(value: unknown): ParsedAddress | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const line1 = asString(row.line1, 120);
  if (!line1) return null;
  return {
    line1,
    unit: asString(row.unit, 40),
    unitKind: (asString(row.unitKind, 20) as ParsedAddress["unitKind"]) ?? null,
    city: asString(row.city, 80),
    region: asString(row.region, 20),
    postal: asString(row.postal, 20),
    country: asString(row.country, 40),
    raw: asString(row.raw, 240) ?? line1,
  };
}

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  if (!allowRequest(identity.sub)) {
    return Response.json({ error: "Too many lookups. Wait a few minutes and try again." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) {
    return Response.json({ error: "That receipt text is too long to look up." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Send the address as JSON." }, { status: 400 });
  }

  const addressQuery = asString(body.addressQuery, 240) ?? "";
  const parsed = asParsed(body.parsed) ?? (addressQuery ? parseAddress(addressQuery) : null);
  if (!parsed) {
    return Response.json({ error: "No street address was found. Add the street number and street name." }, { status: 400 });
  }

  const peopleHints = Array.isArray(body.peopleHints)
    ? body.peopleHints.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 6)
    : [];

  const lookup: LookupRequest = {
    addressQuery: addressQuery || parsed.raw,
    parsed,
    merchantHint: asString(body.merchantHint, 80),
    phoneHint: asString(body.phoneHint, 32),
    peopleHints,
    ocrText: asString(body.ocrText, 8000) ?? "",
    chosenId: asString(body.chosenId, 120),
  };

  try {
    const result = await attachFrontPhoto(await lookupPlace(lookup), formatAddress(lookup.parsed));
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ error: "The place lookup failed. Try again in a moment." }, { status: 502 });
  }
}
