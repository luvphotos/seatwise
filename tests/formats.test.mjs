import test from "node:test";
import assert from "node:assert/strict";
import { matchesFormats, formatGroups } from "../web/formats.mjs";
const shows = [
  ["Infinity Vision", "Dolby Cinema"],
  ["Infinity Vision", "RPX"],
  ["RPX"],
  ["Standard"],
  ["IMAX 70mm"],
  ["IMAX with Laser"],
].map((formats, id) => ({ id, formats }));
const results = (...tags) =>
  shows.filter((s) => matchesFormats(s, tags)).map((s) => s.id);
test("additional choices form a union, including the overlap only once", () => {
  assert.deepEqual(results("Infinity Vision"), [0, 1]);
  assert.deepEqual(results("RPX"), [1, 2]);
  assert.deepEqual(results("Infinity Vision", "RPX"), [0, 1, 2]);
  assert.deepEqual(results("Infinity Vision", "RPX", "Standard"), [0, 1, 2, 3]);
  assert.equal(results().length, shows.length);
});
test("a family includes all variants but its specific chips stay precise", () => {
  assert.deepEqual(results("IMAX"), [4, 5]);
  assert.deepEqual(results("70mm"), [4]);
  assert.deepEqual(results("IMAX with Laser"), [5]);
  assert.deepEqual(formatGroups(shows)[0][1], [
    "Infinity Vision",
    "IMAX",
    "Dolby Cinema",
  ]);
});
test("Dolby alone includes dual-certified shows but not Infinity alone or Atmos", () => {
  const catalog = [
    ["Infinity Vision", "Dolby Cinema"],
    ["Infinity Vision"],
    ["Dolby Cinema"],
    ["Dolby Atmos"],
  ];
  assert.deepEqual(
    catalog.map((formats) => matchesFormats({ formats }, ["Dolby Cinema"])),
    [true, false, true, false],
  );
});
