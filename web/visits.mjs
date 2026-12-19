// Anonymous visit counts for the owner's page. The browser remembers the day it
// last came by and says only "first visit today", so nothing identifies anyone.
const day = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
const week = (d) => {
  const date = new Date(d);
  return new Date(+date - ((date.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
};
export function firsts(last, today) {
  const known = /^\d{4}-\d\d-\d\d$/.test(last ?? "");
  return {
    ever: !known,
    day: last !== today,
    week: !known || week(last) !== week(today),
    month: !known || last.slice(0, 7) !== today.slice(0, 7),
  };
}
let events = [], send;
const told = new Set();
// Each movie, theater or format counts once per visit. Ticket clicks always do.
export function track(kind, name) {
  if (!send || !name) return;
  if (kind !== "ticket" && told.has(kind + name)) return;
  told.add(kind + name);
  if (events.length < 10) events.push([kind, name.slice(0, 80)]);
  send();
}
export function startVisits(page) {
  // Reloading keeps the same ID, and closing the tab forgets it.
  let tab = crypto.randomUUID();
  try {
    tab = sessionStorage.getItem("movieseats.tab") || tab;
    sessionStorage.setItem("movieseats.tab", tab);
  } catch {
    // Without storage, a reload may look like a second person for two minutes.
  }
  let shown, timer;
  const post = (view) => {
    clearTimeout(timer);
    timer = null;
    let first = {};
    const today = day();
    try {
      first = firsts(localStorage.getItem("movieseats.visit"), today);
      localStorage.setItem("movieseats.visit", today);
    } catch {
      // Without storage every page would look like a new person, so skip it.
    }
    fetch("/api/ping", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tab, page: shown, view, first, phone: matchMedia("(max-width: 760px)").matches, events: events.splice(0) }),
    }).catch(() => {});
  };
  const look = () => {
    if (document.hidden || page() === shown) return;
    shown = page();
    post(true);
  };
  send = () => (timer ??= setTimeout(post, 1500, false));
  look();
  setInterval(look, 2000);
  setInterval(() => document.hidden || post(false), 60000);
  // Leaving for Fandango shouldn't lose the click that did it.
  addEventListener("pagehide", () => events.length && post(false));
}
