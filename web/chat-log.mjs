// Past AI chats, kept only in this browser.
import { save, stored } from "./settings.mjs";
const key = "movieseats.chats";
const maxChats = 30;
export const maxTurns = 60;

// Saved data can be old or damaged, so keep only chats that can be shown.
export function pastChats() {
  const list = stored(key, []);
  return (Array.isArray(list) ? list : []).filter(
    (c) =>
      c &&
      typeof c.id === "string" &&
      Number.isFinite(c.at) &&
      Array.isArray(c.turns) &&
      c.turns.length &&
      c.turns.every(
        (t) => ["user", "assistant"].includes(t?.role) && typeof t.text === "string",
      ),
  );
}
export function keepChat(chat) {
  save(key, [chat, ...pastChats().filter((c) => c.id !== chat.id)].slice(0, maxChats));
}
export function forgetChat(id) {
  save(key, id ? pastChats().filter((c) => c.id !== id) : []);
}
// A saved search can start before today. One that is over can't run again.
export function currentSearch(brief, today) {
  if (!brief?.end || !brief.start || brief.end < today) return null;
  return { ...brief, start: brief.start < today ? today : brief.start };
}
