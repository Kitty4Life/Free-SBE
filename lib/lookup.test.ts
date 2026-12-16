import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAddress } from "./address";
import { lookupPlace } from "./lookup";
import { parseReceipt } from "./parse-receipt";

function requestFrom(text: string) {
  const receipt = parseReceipt(text);
  assert.ok(receipt.address);
  return {
    addressQuery: receipt.addressQuery,
    parsed: receipt.address,
    merchantHint: receipt.merchantHint,
    phoneHint: receipt.phoneHint,
    peopleHints: receipt.peopleHints,
    ocrText: text,
  };
}

describe("lookupPlace sample catalog", () => {
  it("picks the suite business, not another tenant in the tower", async () => {
    const result = await lookupPlace(
      requestFrom(
        ["HARBOR & PINE CAFE", "88 King Street West", "Suite 1200", "Toronto, ON M5H 1K1", "416-555-0148"].join("\n"),
      ),
    );
    assert.equal(result.place.name, "Harbor & Pine Cafe");
    assert.equal(result.place.unit, "Suite 1200");
    assert.match(result.place.mapsUrl, /^https:\/\/www\.google\.com\/maps\/search\//);
    assert.equal(result.place.building?.tenants.some((tenant) => tenant.unit === "Suite 800"), true);
  });

  it("keeps apartment 14B distinct from 14A", async () => {
    const result = await lookupPlace(
      requestFrom(
        [
          "SOUTH FIRST MARKET DELIVERY",
          "Deliver to:",
          "Maya Chen and Luis Ortega",
          "2000 South First Street",
          "Unit 14B",
          "Austin, TX 78704",
        ].join("\n"),
      ),
    );
    assert.equal(result.place.kind, "residence");
    assert.equal(result.place.unit, "Unit 14B");
    assert.equal(result.place.household?.isMultiPersonHome, true);
    assert.deepEqual(result.place.household?.peopleOnReceipt, ["Maya Chen", "Luis Ortega"]);
    assert.equal(result.place.building?.tenants.some((tenant) => tenant.unit === "Unit 14A"), true);
    assert.match(result.place.mapsUrl, /14B/);
  });

  it("treats a named pair at one house as a shared household", async () => {
    const result = await lookupPlace(
      requestFrom(
        ["BLANCO HOME SERVICES", "Service for:", "Jordan Hale and Sam Hale", "908 Blanco Street", "Austin, TX 78703"].join(
          "\n",
        ),
      ),
    );
    assert.equal(result.place.kind, "residence");
    assert.equal(result.place.household?.isMultiPersonHome, true);
    assert.deepEqual(result.place.household?.peopleOnReceipt, ["Jordan Hale", "Sam Hale"]);
    assert.match(result.place.mapsUrl, /^https:\/\/www\.google\.com\/maps\/search\//);
  });

  it("asks for a suite when the tower address has no unit", async () => {
    const parsed = parseAddress("88 King Street West, Toronto, ON M5H 1K1");
    assert.ok(parsed);
    const result = await lookupPlace({
      addressQuery: "88 King Street West, Toronto, ON M5H 1K1",
      parsed,
      merchantHint: null,
      phoneHint: null,
      peopleHints: [],
      ocrText: "88 King Street West, Toronto, ON M5H 1K1",
    });
    assert.equal(result.needsChoice, true);
    assert.equal(result.place.kind, "building");
    assert.equal(result.place.unit, null);
    assert.equal(result.place.name, "King West Tower");
    assert.equal(result.alternatives.some((tenant) => tenant.id === "harbor-pine"), true);
    assert.ok(result.alternatives.length >= 3);
    assert.doesNotMatch(result.place.mapsUrl, /Suite\+1200/);
  });
});
