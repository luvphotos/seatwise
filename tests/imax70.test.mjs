import test from "node:test";
import assert from "node:assert/strict";
import { nearestImax70 } from "../web/imax70.mjs";

test("the nearest IMAX 70mm theater is one you can drive to", () => {
  const near = (lat, lon) => nearestImax70([lat, lon]).place;
  assert.equal(near(40.75, -73.997), "New York, NY");
  // Grand Rapids is closer to Manitowoc, but it's across Lake Michigan.
  assert.equal(near(44.09, -87.68), "Woodridge, IL");
  assert.equal(near(42.96, -85.67), "Grand Rapids, MI");
  // Providence is closer to East Hampton, but it's across Long Island Sound.
  assert.equal(near(40.96, -72.18), "New York, NY");
  assert.equal(near(41.31, -72.92), "New York, NY");
  assert.equal(near(47.61, -122.33), "Sacramento, CA");
});
test("distance is measured from the ZIP code", () => {
  const { miles } = nearestImax70(["40.8", "-73.98"]);
  assert.ok(miles > 1 && miles < 3);
});
