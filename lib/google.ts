import { addressWithoutUnit, formatAddress, textHasUnit } from "./address";
import { googleMapsSearchUrl, placeQuery } from "./maps-link";
import type { LookupRequest, PlaceKind, PlaceResult, Tenant } from "./types";

type GoogleGeocode = {
  status: string;
  results?: Array<{
    formatted_address: string;
    place_id: string;
    types: string[];
    geometry: { location: { lat: number; lng: number } };
    address_components: Array<{ long_name: string; short_name: string; types: string[] }>;
  }>;
  error_message?: string;
};

type GooglePlace = {
  place_id: string;
  name: string;
  formatted_address?: string;
  vicinity?: string;
  types?: string[];
  formatted_phone_number?: string;
  website?: string;
  geometry?: { location: { lat: number; lng: number } };
  business_status?: string;
};

type GoogleSearch = {
  status: string;
  results?: GooglePlace[];
  error_message?: string;
};

type GoogleDetails = {
  status: string;
  result?: GooglePlace;
};

const FETCH_MS = 8000;

async function googleGet<T>(url: URL): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) });
  if (!response.ok) {
    throw new Error(`Google request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

function kindFromTypes(types: string[] | undefined): PlaceKind {
  const set = new Set(types ?? []);
  if (set.has("premise") || set.has("subpremise") || set.has("street_address")) {
    if (![...set].some((type) => !["premise", "subpremise", "street_address", "political", "geocode"].includes(type))) {
      return "residence";
    }
  }
  if (set.has("lodging") || set.has("point_of_interest") || set.has("establishment") || set.has("store") || set.has("restaurant")) {
    return "business";
  }
  if (set.has("premise") || set.has("subpremise")) return "building";
  return "unknown";
}

function scorePlace(place: GooglePlace, request: LookupRequest): number {
  let score = 0;
  const hay = `${place.name} ${place.formatted_address ?? ""} ${place.vicinity ?? ""}`.toLowerCase();
  if (request.parsed.line1 && hay.includes(request.parsed.line1.split(" ")[0])) score += 10;
  if (request.merchantHint && place.name.toLowerCase().includes(request.merchantHint.toLowerCase().slice(0, 10))) score += 35;
  if (request.merchantHint && request.merchantHint.toLowerCase().includes(place.name.toLowerCase().slice(0, 10))) score += 20;
  if (request.phoneHint && place.formatted_phone_number) {
    const a = request.phoneHint.replace(/\D/g, "").slice(-10);
    const b = place.formatted_phone_number.replace(/\D/g, "").slice(-10);
    if (a && a === b) score += 30;
  }
  if (request.parsed.unit && textHasUnit(hay, request.parsed.unit)) score += 40;
  else if (request.parsed.unit && /\b(suite|ste|unit|apt|#)\b/i.test(hay) && !textHasUnit(hay, request.parsed.unit)) score -= 15;
  if (place.business_status === "OPERATIONAL") score += 4;
  return score;
}

export async function lookupGoogle(request: LookupRequest, apiKey: string): Promise<{
  place: PlaceResult;
  alternatives: Tenant[];
  needsChoice: boolean;
} | null> {
  const fullAddress = formatAddress(request.parsed);
  const geocodeUrl = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  geocodeUrl.searchParams.set("address", fullAddress);
  geocodeUrl.searchParams.set("key", apiKey);

  const geocode = await googleGet<GoogleGeocode>(geocodeUrl);
  if (geocode.status === "REQUEST_DENIED" || geocode.status === "OVER_QUERY_LIMIT") {
    throw new Error(geocode.error_message || geocode.status);
  }

  const geo = geocode.results?.[0];
  const lat = geo?.geometry.location.lat ?? null;
  const lon = geo?.geometry.location.lng ?? null;

  const queries = [
    [request.merchantHint, fullAddress].filter(Boolean).join(", "),
    fullAddress,
    request.phoneHint ? `${request.phoneHint} ${addressWithoutUnit(request.parsed)}` : "",
  ].filter(Boolean);

  const found = new Map<string, GooglePlace>();
  for (const query of queries) {
    const searchUrl = new URL("https://maps.googleapis.com/maps/api/place/textsearch/json");
    searchUrl.searchParams.set("query", query);
    searchUrl.searchParams.set("key", apiKey);
    const search = await googleGet<GoogleSearch>(searchUrl);
    for (const result of search.results ?? []) found.set(result.place_id, result);
  }

  if (lat != null && lon != null) {
    const nearbyUrl = new URL("https://maps.googleapis.com/maps/api/place/nearbysearch/json");
    nearbyUrl.searchParams.set("location", `${lat},${lon}`);
    nearbyUrl.searchParams.set("radius", "70");
    nearbyUrl.searchParams.set("key", apiKey);
    const nearby = await googleGet<GoogleSearch>(nearbyUrl);
    for (const result of nearby.results ?? []) found.set(result.place_id, result);
  }

  const ranked = [...found.values()]
    .map((place) => ({ place, score: scorePlace(place, request) }))
    .sort((a, b) => b.score - a.score);

  if (request.chosenId) {
    const chosen = ranked.find((row) => row.place.place_id === request.chosenId);
    if (chosen) ranked.unshift(chosen);
  }

  const best = ranked[0]?.place;
  const details = best ? await placeDetails(best.place_id, apiKey) : null;
  const resolved = details ?? best;

  const formatted = resolved?.formatted_address || geo?.formatted_address || fullAddress;
  const withUnit = request.parsed.unit && !textHasUnit(formatted, request.parsed.unit)
    ? `${formatted.replace(/,?\s*$/, "")}, ${request.parsed.unit}`
    : formatted;

  const kind = resolved ? kindFromTypes(resolved.types) : kindFromTypes(geo?.types);
  const name = resolved?.name || request.merchantHint || (kind === "residence" ? "Residence" : "Address");
  const mapsUrl = googleMapsSearchUrl(placeQuery(name, withUnit), resolved?.place_id ?? geo?.place_id);

  const alternatives: Tenant[] = ranked.slice(1, 6).map((row) => ({
    id: row.place.place_id,
    name: row.place.name,
    unit: request.parsed.unit,
    kind: kindFromTypes(row.place.types),
    mapsUrl: googleMapsSearchUrl(placeQuery(row.place.name, row.place.formatted_address || withUnit), row.place.place_id),
    summary: row.place.formatted_address || row.place.vicinity || row.place.name,
  }));

  const unitMatched = Boolean(request.parsed.unit && resolved && textHasUnit(`${resolved.name} ${resolved.formatted_address ?? ""}`, request.parsed.unit));
  const needsChoice = Boolean(
    !request.chosenId &&
      request.parsed.unit == null &&
      alternatives.length > 0 &&
      (ranked[0]?.score ?? 0) - (ranked[1]?.score ?? 0) < 15,
  );

  const reasons = ["Matched with Google Maps place data"];
  if (unitMatched) reasons.push(`Suite or unit ${request.parsed.unit} is on the place record`);
  else if (request.parsed.unit) reasons.push(`Kept ${request.parsed.unit} on the map pin for this building`);
  if (request.merchantHint) reasons.push(`Receipt name: ${request.merchantHint}`);

  const residence = kind === "residence" || (!resolved && Boolean(geo));
  const people = request.peopleHints;

  return {
    place: {
      id: resolved?.place_id || geo?.place_id || "google-address",
      name: residence && !resolved ? "Residence" : name,
      kind: residence && kind !== "business" ? "residence" : kind,
      summary: residence
        ? "This address geocodes as a home or residential unit. The map link keeps the unit so neighboring apartments stay distinct."
        : `${name} at ${withUnit}.`,
      formattedAddress: withUnit,
      unit: request.parsed.unit,
      unitLabel: request.parsed.unit,
      types: resolved?.types ?? geo?.types ?? [],
      phone: resolved?.formatted_phone_number ?? request.phoneHint,
      website: resolved?.website ?? null,
      lat: resolved?.geometry?.location.lat ?? lat,
      lon: resolved?.geometry?.location.lng ?? lon,
      mapsUrl,
      streetViewUrl: null,
      photo: null,
      photoNote: null,
      confidence: unitMatched || (ranked[0]?.score ?? 0) >= 40 ? "high" : geo ? "medium" : "low",
      matchReasons: reasons,
      household: residence
        ? {
            isMultiPersonHome: people.length > 1 || Boolean(request.parsed.unit),
            peopleOnReceipt: people,
            note:
              people.length > 1
                ? "More than one person is named on this receipt, so this is treated as a shared household at this address."
                : request.parsed.unit
                  ? "This is a residential unit. The unit number stays on the map pin."
                  : "This looks like a home. Names on the receipt are shown only as printed, and are not looked up from a directory.",
          }
        : null,
      building: alternatives.length
        ? {
            name: null,
            tenants: alternatives,
          }
        : null,
    },
    alternatives,
    needsChoice,
  };
}

async function placeDetails(placeId: string, apiKey: string): Promise<GooglePlace | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set("fields", "name,formatted_address,formatted_phone_number,website,types,geometry,place_id,business_status");
  url.searchParams.set("key", apiKey);
  const details = await googleGet<GoogleDetails>(url);
  return details.result ?? null;
}
