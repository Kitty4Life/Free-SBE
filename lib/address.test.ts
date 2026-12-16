import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findAddressCandidates, formatAddress, parseAddress, textHasUnit, unitsMatch } from "./address";
import { parseReceipt } from "./parse-receipt";

describe("parseAddress", () => {
  it("keeps a suite on a building address", () => {
    const parsed = parseAddress("88 King Street West, Suite 1200, Toronto, ON M5H 1K1");
    assert.ok(parsed);
    assert.equal(parsed.line1.toLowerCase(), "88 king street west");
    assert.equal(parsed.unit, "Suite 1200");
    assert.equal(parsed.city, "Toronto");
    assert.equal(parsed.region, "ON");
    assert.equal(parsed.postal, "M5H 1K1");
  });

  it("keeps an apartment unit", () => {
    const parsed = parseAddress("2000 South First Street Unit 14B Austin, TX 78704");
    assert.ok(parsed);
    assert.equal(parsed.unit, "Unit 14B");
    assert.equal(parsed.city, "Austin");
    assert.equal(parsed.region, "TX");
    assert.equal(parsed.line1.toLowerCase(), "2000 south first street");
  });

  it("reads a hash unit", () => {
    const parsed = parseAddress("15 Oak Avenue #4A, Springfield, IL 62704");
    assert.ok(parsed);
    assert.equal(parsed.unit, "Unit 4A");
  });
});

describe("units", () => {
  it("treats suite aliases as the same unit", () => {
    assert.equal(unitsMatch("Suite 1200", "Ste 1200"), true);
    assert.equal(unitsMatch("Unit 14B", "Apt 14A"), false);
    assert.equal(textHasUnit("Harbor & Pine, 88 King St W Suite 1200", "Suite 1200"), true);
  });
});

describe("receipt OCR text", () => {
  it("finds the suite cafe receipt", () => {
    const text = [
      "HARBOR & PINE CAFE",
      "88 King Street West",
      "Suite 1200",
      "Toronto, ON M5H 1K1",
      "416-555-0148",
    ].join("\n");
    const parsed = parseReceipt(text);
    assert.equal(parsed.merchantHint, "HARBOR & PINE CAFE");
    assert.ok(parsed.address);
    assert.equal(parsed.address.unit, "Suite 1200");
    assert.match(parsed.addressQuery, /Suite 1200/);
  });

  it("reads two people on a shared home receipt", () => {
    const text = [
      "BLANCO HOME SERVICES",
      "Service for:",
      "Jordan Hale and Sam Hale",
      "908 Blanco Street",
      "Austin, TX 78703",
    ].join("\n");
    const parsed = parseReceipt(text);
    assert.deepEqual(parsed.peopleHints, ["Jordan Hale", "Sam Hale"]);
    assert.ok(parsed.address);
    assert.equal(parsed.address.line1.toLowerCase(), "908 blanco street");
  });

  it("joins a street line with the city line", () => {
    const found = findAddressCandidates("2000 South First Street\nUnit 14B\nAustin, TX 78704");
    assert.ok(found[0]);
    assert.equal(found[0].unit, "Unit 14B");
    assert.equal(formatAddress(found[0]).includes("Unit 14B"), true);
  });
});
