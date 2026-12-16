import { formatAddress, streetKey, unitsMatch } from "./address";
import { lookupGoogle } from "./google";
import { googleMapsSearchUrl, placeQuery } from "./maps-link";
import { geocodeCensus, nearbyWikiPlaces, publicMapsUrl, searchWikiByName } from "./public-lookup";
import {
  matchSamplePlaces,
  sampleById,
  sampleMapsUrl,
  sampleTenants,
  type SamplePlace,
} from "./sample-places";
import type { LookupRequest, LookupResponse, PlaceResult, Tenant } from "./types";

function sampleResult(place: SamplePlace, request: LookupRequest, chosen: boolean): LookupResponse {
  const ambiguous = !chosen && !request.parsed.unit && sampleTenants(place).length > 0;
  const tenants = sampleTenants(place, ambiguous);
  const people = request.peopleHints;
  const residence = place.kind === "residence" && !ambiguous;
  const unit = ambiguous ? null : request.parsed.unit ?? (chosen ? place.unit : null);
  const address = formatAddress({
    ...request.parsed,
    line1: place.line1,
    unit,
    city: place.city,
    region: place.region,
    postal: place.postal,
    country: place.country,
  });
  const needsChoice = ambiguous;

  const result: PlaceResult = {
    id: ambiguous ? `building:${place.line1}` : place.id,
    name: ambiguous ? place.buildingName ?? place.line1 : place.name,
    kind: ambiguous ? "building" : place.kind,
    summary: ambiguous
      ? `${place.buildingName ?? place.line1} has more than one suite or unit. Pick the one printed on the receipt.`
      : place.summary,
    formattedAddress: address,
    unit,
    unitLabel: unit,
    types: ambiguous ? ["building"] : place.types,
    phone: ambiguous ? null : place.phone,
    website: null,
    lat: place.lat,
    lon: place.lon,
    mapsUrl: sampleMapsUrl({ ...place, name: ambiguous ? place.buildingName ?? place.line1 : place.name, unit, kind: ambiguous ? "building" : place.kind }),
    streetViewUrl: null,
    photo: null,
    photoNote: null,
    confidence: ambiguous ? "low" : unitsMatch(place.unit, request.parsed.unit) || !place.unit ? "high" : "medium",
    matchReasons: [
      "Matched the sample place catalog used when live suite data is unavailable",
      request.parsed.unit
        ? `Unit on the receipt: ${request.parsed.unit}`
        : chosen && place.unit
          ? `Chosen suite or unit: ${place.unit}`
          : "No unit on the receipt",
      request.merchantHint
        ? `Receipt name: ${request.merchantHint}`
        : chosen
          ? "Chosen from the suites at this building"
          : "Matched by street address",
    ],
    household: residence
      ? {
          isMultiPersonHome: Boolean(place.multiPersonHome || people.length > 1 || unit),
          peopleOnReceipt: people,
          note:
            people.length > 1
              ? "More than one person is named on this receipt, so this is a shared household at this address or unit."
              : unit
                ? "This is one unit in a multi-person building. Neighboring units keep their own map pins."
                : "This is a residence. Names are taken from the receipt only.",
        }
      : null,
    building: {
      name: place.buildingName,
      tenants,
    },
  };

  return {
    source: "sample",
    sourceNote: "Sample place data. Add a Google Maps API key for live place records.",
    place: result,
    alternatives: tenants,
    needsChoice,
  };
}

function residenceResult(
  request: LookupRequest,
  extras: { lat: number | null; lon: number | null; matched: string | null; nearby: Tenant[]; sourceNote: string },
): LookupResponse {
  const people = request.peopleHints;
  const unit = request.parsed.unit;
  const address = formatAddress(request.parsed);
  const name = unit
    ? `Residence, ${unit}`
    : people.length > 1
      ? "Shared household"
      : "Residence";
  return {
    source: "public-records",
    sourceNote: extras.sourceNote,
    place: {
      id: `home:${streetKey(request.parsed.line1)}:${unit ?? "house"}`,
      name,
      kind: "residence",
      summary: unit
        ? `This is a home at ${address}. The unit stays on the Google Maps pin so it is not confused with another apartment in the same building.`
        : `This is a home at ${address}. If more than one person lives here, the place is the household at this address.`,
      formattedAddress: address,
      unit,
      unitLabel: unit,
      types: ["residence"],
      phone: request.phoneHint,
      website: null,
      lat: extras.lat,
      lon: extras.lon,
      mapsUrl: publicMapsUrl(unit ? `Residence ${unit}` : "Residence", request, extras.matched),
      streetViewUrl: null,
      photo: null,
      photoNote: null,
      confidence: extras.lat != null ? "medium" : "low",
      matchReasons: [
        extras.matched ? `Address confirmed: ${extras.matched}` : "Address read from the receipt",
        unit ? `Kept ${unit} on the map link` : "No unit on the receipt",
        people.length ? `Names printed on the receipt: ${people.join(", ")}` : "No household names printed on the receipt",
      ],
      household: {
        isMultiPersonHome: people.length > 1 || Boolean(unit),
        peopleOnReceipt: people,
        note:
          people.length > 1
            ? "More than one person is named on this receipt. The app treats the place as a shared household and does not look up residents in a directory."
            : unit
              ? "Apartment and condo units are kept separate, even when several people share one unit."
              : "A house can be home to more than one person. The map pin is the household address.",
      },
      building: extras.nearby.length ? { name: null, tenants: extras.nearby } : null,
    },
    alternatives: extras.nearby,
    needsChoice: false,
  };
}

export async function lookupPlace(request: LookupRequest): Promise<LookupResponse> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";

  if (request.chosenId) {
    const sample = sampleById(request.chosenId);
    if (sample) return sampleResult(sample, request, true);
  }

  if (apiKey) {
    try {
      const google = await lookupGoogle(request, apiKey);
      if (google) {
        return {
          source: "google",
          sourceNote: "Live Google Maps place data.",
          place: google.place,
          alternatives: google.alternatives,
          needsChoice: google.needsChoice,
        };
      }
    } catch {
      // Fall through to public records and sample data.
    }
  }

  const samples = matchSamplePlaces(request.parsed, request.merchantHint, request.phoneHint);
  if (samples.length) {
    const unitMatch = samples.find((place) => unitsMatch(place.unit, request.parsed.unit));
    const nameMatch = request.merchantHint
      ? samples.find((place) => place.name.toLowerCase().includes(request.merchantHint!.toLowerCase().slice(0, 8)))
      : undefined;
    const chosen =
      (request.chosenId && samples.find((place) => place.id === request.chosenId)) ||
      unitMatch ||
      nameMatch ||
      samples[0];
    return sampleResult(chosen, request, Boolean(request.chosenId || unitMatch || nameMatch));
  }

  let census = null;
  try {
    census = await geocodeCensus(request);
  } catch {
    census = null;
  }

  let wikiNearby: Tenant[] = [];
  let wikiName: string | null = null;
  if (census) {
    try {
      const nearby = await nearbyWikiPlaces(census.lat, census.lon);
      wikiNearby = nearby.slice(0, 6).map((place) => ({
        id: `wiki:${place.title}`,
        name: place.title,
        unit: request.parsed.unit,
        kind: place.kind,
        mapsUrl: googleMapsSearchUrl(placeQuery(place.title, formatAddress(request.parsed))),
        summary: `${Math.round(place.dist)} m from the geocoded address`,
      }));
    } catch {
      wikiNearby = [];
    }
  }

  if (request.merchantHint) {
    try {
      const hit = await searchWikiByName(request.merchantHint);
      wikiName = hit?.title ?? null;
    } catch {
      wikiName = null;
    }
  }

  const looksResidential =
    request.parsed.unitKind === "apt" ||
    request.parsed.unitKind === "unit" ||
    request.peopleHints.length > 0 ||
    /\b(apt|apartment|unit|resident|household|deliver to|ship to)\b/i.test(request.ocrText) ||
    (!request.merchantHint && wikiNearby.length === 0);

  if (looksResidential && !request.merchantHint) {
    return residenceResult(request, {
      lat: census?.lat ?? null,
      lon: census?.lon ?? null,
      matched: census?.matchedAddress ?? null,
      nearby: wikiNearby,
      sourceNote: census
        ? "US Census confirmed the street address. Google Maps opens the unit or household."
        : "Place identity is based on the receipt. Add a Google Maps API key for live business records.",
    });
  }

  const name = wikiName || request.merchantHint || wikiNearby[0]?.name || "Address";
  const address = formatAddress(request.parsed);
  return {
    source: "public-records",
    sourceNote: census
      ? "US Census confirmed the street address. Nearby public place names are listed when available."
      : "The map link uses the address from the receipt. Add a Google Maps API key for live place records.",
    place: {
      id: `public:${streetKey(request.parsed.line1)}:${request.parsed.unit ?? ""}`,
      name,
      kind: request.merchantHint || wikiName ? "business" : wikiNearby[0]?.kind ?? "unknown",
      summary: `${name} at ${address}.`,
      formattedAddress: address,
      unit: request.parsed.unit,
      unitLabel: request.parsed.unit,
      types: [],
      phone: request.phoneHint,
      website: null,
      lat: census?.lat ?? null,
      lon: census?.lon ?? null,
      mapsUrl: publicMapsUrl(name, request, census?.matchedAddress),
      streetViewUrl: null,
      photo: null,
      photoNote: null,
      confidence: census ? "medium" : "low",
      matchReasons: [
        census ? `Address confirmed: ${census.matchedAddress}` : "Used the address printed on the receipt",
        request.parsed.unit ? `Kept ${request.parsed.unit} so the pin is the suite, not just the building` : "No suite on the receipt",
        request.merchantHint ? `Receipt name: ${request.merchantHint}` : "No business name on the receipt",
      ],
      household: null,
      building: wikiNearby.length ? { name: wikiNearby[0]?.name ?? null, tenants: wikiNearby } : null,
    },
    alternatives: wikiNearby,
    needsChoice: !request.merchantHint && !wikiName && !request.parsed.unit && wikiNearby.length > 1,
  };
}
