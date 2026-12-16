export type UnitKind = "suite" | "unit" | "apt" | "floor" | "room" | "building" | null;

export type ParsedAddress = {
  line1: string;
  unit: string | null;
  unitKind: UnitKind;
  city: string | null;
  region: string | null;
  postal: string | null;
  country: string | null;
  raw: string;
};

export type PlaceKind = "business" | "residence" | "building" | "unknown";

export type LookupSource = "google" | "public-records" | "sample";

export type Tenant = {
  id: string;
  name: string;
  unit: string | null;
  kind: PlaceKind;
  mapsUrl: string;
  summary: string;
};

export type HouseholdInfo = {
  isMultiPersonHome: boolean;
  peopleOnReceipt: string[];
  note: string;
};

export type FrontPhoto = {
  imageUrl: string;
  caption: string;
  credit: string;
  facing: "front" | "nearby";
  crop: "left" | "right" | null;
};

export type PlaceResult = {
  id: string;
  name: string;
  kind: PlaceKind;
  summary: string;
  formattedAddress: string;
  unit: string | null;
  unitLabel: string | null;
  types: string[];
  phone: string | null;
  website: string | null;
  lat: number | null;
  lon: number | null;
  mapsUrl: string;
  streetViewUrl: string | null;
  photo: FrontPhoto | null;
  photoNote: string | null;
  confidence: "high" | "medium" | "low";
  matchReasons: string[];
  household: HouseholdInfo | null;
  building: {
    name: string | null;
    tenants: Tenant[];
  } | null;
};

export type LookupResponse = {
  source: LookupSource;
  sourceNote: string;
  place: PlaceResult;
  alternatives: Tenant[];
  needsChoice: boolean;
};

export type LookupRequest = {
  addressQuery: string;
  parsed: ParsedAddress;
  merchantHint: string | null;
  phoneHint: string | null;
  peopleHints: string[];
  ocrText: string;
  chosenId?: string | null;
};
