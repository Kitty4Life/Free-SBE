import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildingSideForCamera, chooseApproachShot, chooseFrontShot, frontPhotoUrl, headingDelta } from "./front-photo";

describe("front-facing street photos", () => {
  it("prefers the camera that is looking at the address", () => {
    const address = { lat: 30.25, lon: -97.75 };
    const chosen = chooseFrontShot(
      [
        { id: "away", lat: 30.2497, lon: -97.75, heading: 180, shotDate: null },
        { id: "front", lat: 30.2497, lon: -97.75, heading: 0, shotDate: "2019-01-01" },
      ],
      address.lat,
      address.lon,
    );
    assert.ok(chosen);
    assert.equal(chosen.shot.id, "front");
    assert.equal(chosen.facing, "front");
  });

  it("treats a small heading error as the same direction", () => {
    assert.equal(headingDelta(10, 350) < 25, true);
  });

  it("builds a same-origin photo path", () => {
    assert.equal(
      frontPhotoUrl({ source: "kartaview", photoId: "123", lat: 30.25, lon: -97.75 }),
      "/api/front-photo?id=123",
    );
  });

  it("crops the side of the street where the address sits", () => {
    assert.equal(buildingSideForCamera(30, "L", 210), "right");
    assert.equal(buildingSideForCamera(206, "R", 208), "right");
    assert.equal(buildingSideForCamera(206, "L", 208), "left");
  });

  it("picks a photo taken while approaching the address", () => {
    const chosen = chooseApproachShot(
      [
        { id: "beside", lat: 30.25002, lon: -97.75, heading: 0, shotDate: null },
        { id: "approach", lat: 30.2498, lon: -97.75, heading: 0, shotDate: null },
      ],
      30.25,
      -97.75,
      0,
    );
    assert.equal(chosen?.id, "approach");
  });
});
