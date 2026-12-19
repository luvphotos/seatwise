const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const number = (n) => n.toLocaleString("en-US");
const plural = (n, word) => number(n) + " " + word + (n === 1 ? "" : "s");
const date = (d, options = { month: "short", day: "numeric" }) => new Date(d + "T12:00:00").toLocaleDateString("en-US", options);
const money = (millionths) => {
  const n = millionths / 1e6;
  return n && n < 0.01 ? "under 1¢" : "$" + n.toFixed(2);
};
let days = 7, data, running = false;

const tile = (label, value, note = "") =>
  `<div class="tile"><span>${label}</span><b>${value}</b><small>${note}</small></div>`;
function chart(title, unit, rows) {
  const top = Math.max(...rows.map(([, n]) => n), 1);
  const bars = rows.map(([d, n]) =>
    `<i tabindex="0" data-tip="${date(d, { weekday: "short", month: "short", day: "numeric" })}: ${plural(n, unit)}" aria-label="${date(d)}: ${plural(n, unit)}"><u style="height:${(n / top) * 100}%"></u></i>`).join("");
  return `<section class="wide"><h2>${title}</h2><div class="plot"><span class="top">${number(top)}</span><div class="bars">${bars}</div></div>
    <div class="ends"><span>${date(rows[0][0])}</span><span>Today</span></div>
    <details><summary>Show as a table</summary><table>${rows.slice().reverse().map(([d, n]) => `<tr><td>${date(d)}</td><td>${number(n)}</td></tr>`).join("")}</table></details></section>`;
}
function list(title, rows = [], empty = "Nothing yet") {
  const top = Math.max(...rows.map(([, n]) => n), 1);
  return `<section><h2>${title}</h2>${rows.length
    ? "<ol>" + rows.map(([name, n]) => `<li style="--w:${(n / top) * 100}%"><span>${esc(name)}</span><b>${number(n)}</b></li>`).join("") + "</ol>"
    : `<p class="empty">${empty}</p>`}</section>`;
}
function draw() {
  const t = data.totals, ai = Object.fromEntries(t.ai ?? []);
  const here = new Map();
  for (const { page } of data.live) here.set(page, (here.get(page) ?? 0) + 1);
  const scores = Object.entries(data.scores);
  const open = new Set([...document.querySelectorAll("details[open]")].map((d) => d.closest("section").querySelector("h2").textContent));
  $("page").innerHTML = `
    <div class="tiles">
      ${tile("On now", number(data.live.length), [...here].map(([p, n]) => esc(p) + " " + n).join(" · ") || "Nobody right now")}
      ${tile("Today", number(data.today), number(data.yesterday) + " yesterday")}
      ${tile("This week", number(data.week), "since Monday")}
      ${tile("This month", number(data.month), data.since ? "counting since " + date(data.since) : "")}
    </div>
    ${data.summary ? `<section class="wide summary"><h2>${date(data.summaryDay, { weekday: "long", month: "short", day: "numeric" })}</h2><p>${esc(data.summary)}</p></section>` : ""}
    ${data.problems.length ? `<section class="wide problems"><h2>Needs a look</h2><ul>${data.problems.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></section>` : ""}
    ${chart("Visitors, last 30 days", "visitor", data.visitors)}
    <div class="range" role="group" aria-label="Dates for the lists below">${[[1, "Today"], [7, "7 days"], [30, "30 days"]].map(([n, label]) => `<button data-days="${n}" aria-pressed="${n === days}">${label}</button>`).join("")}</div>
    <div class="lists">
      ${list("Movies searched", t.movie)}
      ${list("Ticket clicks", t.ticket)}
      ${list("Theaters", t.theater)}
      ${list("Formats picked", t.format)}
      ${list("Pages opened", t.page)}
      ${list("New or returning", t.visitors)}
      ${list("Devices", t.device)}
      ${list("Where from", t.area)}
      ${list("What people ask the AI", t.topic)}
      ${list("Site errors", t.error, "No errors")}
    </div>
    <h2 class="part">AI search</h2>
    <div class="tiles">
      ${tile("Messages", number(ai.messages ?? 0), ai.errors ? plural(ai.errors, "error") : "no errors")}
      ${tile("Sonnet cost", money(ai.cost ?? 0), "estimate")}
      ${tile("Haiku cost", money(ai["helper cost"] ?? 0), "topics and summaries")}
      ${tile("Daily limit", Math.round((data.budget.day / data.budget.perDay) * 100) + "%", number(data.budget.day) + " of " + number(data.budget.perDay) + " AI steps today")}
    </div>
    ${chart("AI messages, last 30 days", "message", data.messages)}
    <section class="wide"><div class="head"><h2>Automations</h2><button id="run" ${running || data.running ? "disabled" : ""}>${running || data.running ? "Running…" : "Run now"}</button></div>
      <p class="empty">Runs by itself every night around 3 or 4 AM New York time.</p>
      ${data.runs.length ? `<ul class="runs">${data.runs.map((r) => `<li><b>${r.ok ? "✓" : "✕ Failed:"} ${esc(r.job)}</b><time>${new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${(r.ms / 1000).toFixed(1)}s</time><p>${esc(r.note)}</p></li>`).join("")}</ul>` : `<p class="empty">Hasn’t run yet.</p>`}</section>
    ${scores.length ? `<section class="wide"><h2>Critic scores from Wikipedia</h2><div class="scroll"><table><tr><th>Movie</th><th>Rotten Tomatoes</th><th>Metacritic</th><th>Checked</th></tr>${scores.map(([m, s]) => `<tr><td>${esc(m)}</td><td>${s.critics != null ? s.critics + "%" : "Not listed"}</td><td>${s.meta ?? "Not listed"}</td><td>${date(s.checked)}</td></tr>`).join("")}</table></div></section>` : ""}`;
  for (const d of document.querySelectorAll("details")) d.open = open.has(d.closest("section").querySelector("h2").textContent);
  for (const b of document.querySelectorAll("[data-days]"))
    b.onclick = () => {
      days = +b.dataset.days;
      load();
    };
  $("run").onclick = async () => {
    running = true;
    draw();
    try {
      const res = await fetch("/king/run", { method: "POST" });
      if (!res.ok) throw Error();
    } catch {
      $("fresh").textContent = "Couldn’t run it. Try again.";
    }
    running = false;
    load();
  };
}
async function load() {
  try {
    const res = await fetch("/king/data?days=" + days);
    if (res.status === 401) return location.reload();
    if (!res.ok) throw Error();
    data = await res.json();
    $("fresh").textContent = "Updated " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    // Don't redraw under someone reading a bar or pressing a button.
    if (!document.activeElement?.closest?.(".bars")) draw();
  } catch {
    $("fresh").textContent = "Couldn’t update. Trying again soon.";
  }
}
const tip = (e) => {
  const bar = e.target.closest?.("[data-tip]");
  $("tip").hidden = !bar;
  if (!bar) return;
  $("tip").textContent = bar.dataset.tip;
  const box = bar.getBoundingClientRect(), half = $("tip").offsetWidth / 2 + 8;
  $("tip").style.left = Math.max(half, Math.min(innerWidth - half, box.left + box.width / 2)) + "px";
  $("tip").style.top = box.top - 8 + "px";
};
for (const type of ["pointerover", "focusin", "focusout"]) document.addEventListener(type, tip);
addEventListener("scroll", () => ($("tip").hidden = true), { passive: true });
load();
setInterval(() => document.hidden || load(), 20000);
