import test from "node:test";
import assert from "node:assert/strict";
import { length, lengthText, setUnits, currentUnits } from "../web/units.mjs";

test("lengths use feet unless meters are chosen", () => {
  assert.equal(currentUnits(), "ft");
  assert.equal(lengthText([30.8, 23]), "101 × 75 ft");
  setUnits("m");
  assert.equal(lengthText([30.8, 23]), "30.8 × 23 m");
  assert.equal(lengthText([25.283]), "25.3 m");
  setUnits("anything else");
  assert.equal(length(9.5, 4), '<data data-meters="9.5 4">31 × 13 ft</data>');
});
