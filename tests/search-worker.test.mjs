import test from "node:test";
import assert from "node:assert/strict";
globalThis.self = {};
await import("../web/search-worker.mjs");
const run = (reply, end) => {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    return reply(url, asked.filter((u) => u === url).length);
  };
  return new Promise((resolve) => {
    self.postMessage = (m) => m.progress || resolve({ ...m, asked });
    self.onmessage({ data: "zip=10001&radius=5&start=2026-12-19&end=" + end });
  });
};
const place = { "place name": "New York City", "state abbreviation": "NY", latitude: "40.75", longitude: "-74" };
const theater = { id: "AAQCR", geo: { latitude: 40.75, longitude: -74 } };
const answer = (url) =>
  Response.json(
    url.includes("place?") ? { places: [place] }
    : url.includes("calendar?") ? { showtimeDates: ["2026-12-20", "2027-06-09"] }
    : { theaters: [theater] },
  );

test("a search of every date loads two weeks, then only the dates theaters list", async () => {
  const out = await run(answer, "2099-12-31");
  const days = out.asked.filter((u) => u.includes("day?"));
  assert.equal(out.error, undefined);
  assert.equal(days.length, 15);
  assert.match(days.at(-1), /date=2027-06-09/);
});
test("a listing that is cut off gets one more try, then a plain message", async () => {
  const cut = () => new Response('{"theaters":[{"name":"AM');
  const once = await run((url, n) => (url.includes("day?") && n === 1 ? cut() : answer(url)), "2026-12-19");
  assert.equal(once.error, undefined);
  const never = await run((url) => (url.includes("day?") ? cut() : answer(url)), "2026-12-19");
  assert.equal(never.error, "Listings are unavailable right now. Try again shortly.");
});
