import test from "node:test";
import assert from "node:assert/strict";
const saved = new Map();
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
};
const { currentSearch, forgetChat, keepChat, pastChats } = await import("../web/chat-log.mjs");
const chat = (id, text = "hi") => ({ id, at: 1, turns: [{ role: "user", text }], brief: null });

test("chats stay newest first, update in place and stop at 30", () => {
  for (let i = 0; i < 35; i++) keepChat(chat("c" + i));
  assert.equal(pastChats().length, 30);
  keepChat(chat("c20", "again"));
  assert.equal(pastChats().length, 30);
  assert.equal(pastChats()[0].turns[0].text, "again");
  forgetChat("c20");
  assert.equal(pastChats().some((c) => c.id === "c20"), false);
  forgetChat();
  assert.deepEqual(pastChats(), []);
});
test("damaged saved chats are skipped", () => {
  for (const bad of ["{", "{}", '[null,{"id":"a"},{"id":"b","at":1,"turns":[{"role":"system","text":"x"}]}]']) {
    saved.set("movieseats.chats", bad);
    assert.deepEqual(pastChats(), []);
  }
});
test("a saved search moves up to today, and one that is over can't run", () => {
  const brief = { start: "2026-12-19", end: "2026-12-27" };
  assert.deepEqual(currentSearch(brief, "2026-12-22"), { start: "2026-12-22", end: "2026-12-27" });
  assert.equal(currentSearch(brief, "2026-12-28"), null);
  assert.equal(currentSearch(null, "2026-12-22"), null);
});
