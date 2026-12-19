import { calm } from "./reveal.mjs";
import { change, chips, same } from "./ai-filters.mjs";
import { areaNames } from "./areas.mjs";
import { initPickers } from "./pickers.js";
import { openEnd } from "./listings.mjs";

const ease = "cubic-bezier(0.2, 0.8, 0.2, 1)";
// Long enough to make two or three changes before the search runs again.
const pause = 800;
const kinds = {
  movie: "Movie",
  dates: "Dates",
  place: "Location",
  time: "Start time",
  format: "Format",
  theater: "Theater",
  avoid: "Leave out a theater",
  without: "Leave out a format",
  party: "Seats",
  zone: "Where to sit",
  more: "More",
};

// The filters Claude set, shown as chips the person can remove or edit.
// `run(next)` searches again with their version.
export function createTray({ icon, today, choices, run }) {
  const tray = document.createElement("section");
  tray.id = "aiFilters";
  tray.hidden = true;
  tray.setAttribute("aria-label", "Filters Claude set");
  tray.innerHTML = `<button type="button" class="trayHead" aria-expanded="true" aria-controls="trayBody"><span class="spark">${icon("sparkles", 15)}</span><b></b><span class="trayNote"></span>${icon("chevron-down", 15)}</button>
   <div id="trayBody"><div class="aiChips" role="group" aria-label="Filters"></div><div class="aiEditor" role="group" hidden></div></div>`;
  const head = tray.querySelector(".trayHead"),
    body = tray.querySelector("#trayBody"),
    list = tray.querySelector(".aiChips"),
    editor = tray.querySelector(".aiEditor"),
    nodes = new Map();
  let filters, editing, timer, locked, dirty;

  const move = (node, frames, options) =>
    calm?.matches || !node.animate ? null : node.animate(frames, { easing: ease, ...options });
  // Change something inside the tray and let its height follow smoothly.
  function grow(update) {
    const from = tray.hidden ? 0 : body.offsetHeight;
    update();
    const to = tray.hidden ? 0 : body.offsetHeight;
    if (from === to) return;
    body.classList.add("moving");
    const run = move(body, [{ height: from + "px" }, { height: to + "px" }], {
      duration: 320,
    });
    const done = () => body.classList.remove("moving");
    run ? run.finished.then(done, done) : done();
  }
  function label(title, note = "") {
    tray.querySelector("b").textContent = title;
    tray.querySelector(".trayNote").textContent = note;
  }

  function chipNode(key) {
    const node = document.createElement("div");
    node.className = "aiChip";
    node.dataset.key = key;
    node.innerHTML = '<button type="button" class="aiEdit"></button>';
    return node;
  }
  function fill(node, chip) {
    const main = node.firstElementChild;
    main.innerHTML = (chip.icon ? icon(chip.icon, 14) : "<i></i>") + "<span></span>";
    main.lastElementChild.textContent = chip.label;
    main.setAttribute("aria-label", "Edit " + kinds[chip.edit].toLowerCase() + ": " + chip.label);
    main.onclick = () => toggle(chip.edit, chip.key);
    if (chip.format) node.dataset.format = chip.format;
    node.classList.toggle("open", editing?.key === chip.key);
    main.setAttribute("aria-expanded", editing?.key === chip.key);
    node.querySelector(".aiCut")?.remove();
    if (!chip.cut) return;
    const cut = document.createElement("button");
    cut.type = "button";
    cut.className = "aiCut";
    cut.innerHTML = icon("x", 13);
    cut.setAttribute("aria-label", "Remove " + chip.label);
    cut.onclick = () => {
      const next = node.nextElementSibling ?? node.previousElementSibling;
      edit(chip.cut);
      (next?.querySelector("button") ?? adder).focus({ preventScroll: true });
    };
    node.append(cut);
  }
  // Match chips by key so each one keeps its place, slides to a new one, or
  // leaves, instead of the whole list being drawn again.
  function paint() {
    const wanted = chips(filters, today);
    const before = new Map([...nodes].map(([k, n]) => [k, n.getBoundingClientRect()]));
    const frame = list.getBoundingClientRect();
    const keep = new Set(wanted.map((c) => c.key));
    for (const [key, node] of nodes) {
      if (keep.has(key)) continue;
      nodes.delete(key);
      const r = before.get(key);
      const leaving = move(
        node,
        [{ opacity: 1 }, { opacity: 0, transform: "scale(0.82)", filter: "blur(3px)" }],
        { duration: 200, fill: "forwards" },
      );
      if (!leaving || !r.width) {
        node.remove();
        continue;
      }
      node.inert = true;
      Object.assign(node.style, {
        position: "absolute",
        left: r.left - frame.left + list.scrollLeft + "px",
        top: r.top - frame.top + list.scrollTop + "px",
        width: r.width + "px",
      });
      const drop = () => node.remove();
      leaving.finished.then(drop, drop);
    }
    let fresh = 0;
    for (const chip of wanted) {
      const old = nodes.get(chip.key);
      const node = old ?? chipNode(chip.key);
      const changed = old && old.textContent !== chip.label;
      fill(node, chip);
      nodes.set(chip.key, node);
      list.insertBefore(node, adder);
      if (!old)
        move(
          node,
          [
            { opacity: 0, transform: "translateY(7px) scale(0.9)", filter: "blur(4px)" },
            { opacity: 1, transform: "none", filter: "none" },
          ],
          { duration: 420, delay: 55 * fresh++, fill: "backwards" },
        );
      else if (changed) {
        node.classList.remove("changed");
        void node.offsetWidth;
        node.classList.add("changed");
      }
    }
    for (const [key, node] of nodes) {
      const a = before.get(key);
      if (!a?.width) continue;
      const b = node.getBoundingClientRect();
      if (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) > 1)
        move(
          node,
          [
            { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` },
            { transform: "none" },
          ],
          { duration: 340 },
        );
    }
  }
  const adder = document.createElement("button");
  adder.type = "button";
  adder.className = "aiAdd";
  adder.textContent = "+ Add";
  adder.setAttribute("aria-label", "Add a filter");
  adder.setAttribute("aria-expanded", "false");
  adder.onclick = () => toggle("add", "add");
  list.append(adder);

  // Editors. Each control changes the filters at once, and the search
  // follows after a short pause.
  function pills(parent, items, isOn, pick, title) {
    const box = document.createElement("div");
    box.className = "aiPills";
    box.setAttribute("role", "group");
    if (title) {
      box.setAttribute("aria-label", title);
      const name = document.createElement("p");
      name.textContent = title;
      parent.append(name);
    }
    for (const [value, text] of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.setAttribute("aria-pressed", isOn(value));
      b.onclick = () => {
        pick(value);
        for (const [i, other] of [...box.children].entries())
          other.setAttribute("aria-pressed", isOn(items[i][0]));
      };
      box.append(b);
    }
    parent.append(box);
    return box;
  }
  const flip = (field, value) =>
    edit({
      [field]: filters[field]?.includes(value)
        ? filters[field].filter((v) => v !== value)
        : [...(filters[field] ?? []), value],
    });
  function many(parent, field, values, title) {
    const all = [...new Set([...(filters[field] ?? []), ...values])];
    const box = document.createElement("div");
    if (all.length > 14) {
      const find = document.createElement("input");
      find.placeholder = "Search";
      find.setAttribute("aria-label", "Search " + title.toLowerCase());
      find.oninput = () => {
        const text = find.value.trim().toLowerCase();
        for (const b of group.children) b.hidden = !b.textContent.toLowerCase().includes(text);
      };
      parent.append(find);
    }
    parent.append(box);
    const group = pills(
      box,
      all.map((v) => [v, v.replace(/ \(\d{4}\)$/, "")]),
      (v) => !!filters[field]?.includes(v),
      (v) => flip(field, v),
    );
    group.setAttribute("aria-label", title);
    return group;
  }
  function stepper(parent, title, field, least, most) {
    const row = document.createElement("div");
    row.className = "aiRow";
    row.innerHTML = `<span></span><div class="step"><button type="button">−</button><output></output><button type="button">+</button></div>`;
    row.firstElementChild.textContent = title;
    const [less, more] = row.querySelectorAll("button"),
      out = row.querySelector("output");
    less.setAttribute("aria-label", "Fewer " + title.toLowerCase());
    more.setAttribute("aria-label", "More " + title.toLowerCase());
    const show = () => {
      out.textContent = filters[field];
      less.disabled = filters[field] <= least;
      more.disabled = filters[field] >= most;
    };
    const by = (n) => () => {
      edit({ [field]: Math.max(least, Math.min(most, filters[field] + n)) });
      show();
    };
    less.onclick = by(-1);
    more.onclick = by(1);
    show();
    parent.append(row);
  }
  function inputs(parent, type, fields) {
    const row = document.createElement("div");
    row.className = "aiFields";
    for (const [field, title] of fields) {
      const box = document.createElement("label");
      box.textContent = title;
      const input = document.createElement("input");
      input.type = type;
      input.id = "ai" + field[0].toUpperCase() + field.slice(1);
      if (type === "date") {
        input.required = true;
        input.min = today;
      }
      input.value = filters[field];
      input.onchange = () => {
        edit({ [field]: input.value });
        build();
      };
      box.append(input);
      row.append(box);
    }
    parent.append(row);
    initPickers(icon, row);
  }
  const editors = {
    movie: (at) => many(at, "movies", choices().movies, "Movies"),
    theater: (at) => many(at, "theaters", choices().theaters, "Theaters"),
    avoid: (at) => many(at, "avoid", choices().theaters, "Theaters to leave out"),
    without: (at) => many(at, "without", choices().formats, "Formats to leave out"),
    format: (at) => many(at, "formats", choices().formats, "Formats"),
    dates(at) {
      const all = filters.end === openEnd;
      inputs(at, "date", all ? [["start", "From"]] : [["start", "From"], ["end", "To"]]);
      pills(at, [["all", "Every date listed"]], () => filters.end === openEnd, () => {
        edit({ end: filters.end === openEnd ? filters.start : openEnd });
        build();
      });
    },
    time: (at) => inputs(at, "time", [["earliest", "Earliest"], ["latest", "Latest"]]),
    place(at) {
      const row = document.createElement("div");
      row.className = "aiFields";
      row.innerHTML = `<label>ZIP code<input id="aiZip" inputmode="numeric" maxlength="5" autocomplete="postal-code"></label>`;
      const zip = row.querySelector("input");
      zip.value = filters.zip;
      zip.oninput = () => {
        const ready = /^\d{5}$/.test(zip.value);
        zip.setAttribute("aria-invalid", !ready);
        if (ready) edit({ zip: zip.value, areas: [] });
      };
      at.append(row);
      pills(
        at,
        ["2", "5", "10", "15", "25", "50", "100"].map((r) => [r, r + " mi"]),
        (r) => !filters.areas.length && String(filters.radius) === r,
        (radius) => {
          edit({ radius, areas: [] });
          build();
        },
        "Distance",
      );
      pills(
        at,
        areaNames.map((a) => [a, a]),
        (a) => filters.areas.includes(a),
        (a) => {
          flip("areas", a);
          build();
        },
        "Or New York areas",
      );
    },
    party(at) {
      stepper(at, "People", "party", 1, 12);
      pills(
        at,
        [
          ["", "Together"],
          ["aligned", "One behind the other"],
          ["diagonal", "Diagonal"],
          ["aisle", "Across an aisle"],
          ["gap", "Gap between"],
          ["separate", "Apart"],
        ],
        (v) => (v ? filters.layouts.includes(v) : !filters.layouts.length),
        (v) => {
          if (!v) edit({ layouts: [] });
          else if (v === "separate") edit({ layouts: filters.layouts.includes(v) ? [] : [v] });
          else {
            const rest = filters.layouts.filter((k) => k !== "separate");
            edit({ layouts: rest.includes(v) ? rest.filter((k) => k !== v) : [...rest, v] });
          }
        },
        "How to sit",
      );
    },
    zone: (at) =>
      pills(
        at,
        [
          ["anywhere", "Anywhere"],
          ["center", "Center"],
          ["nearby", "Near center"],
          ["back", "Back rows"],
          ["aisle", "Aisle"],
          ...(choices().painted ? [["custom", "My painted area"]] : []),
        ],
        (v) => !filters.blocks && filters.zone === v,
        (zone) => edit({ zone }),
      ),
    more(at) {
      stepper(at, "Front rows to skip", "skip", 0, 20);
      pills(
        at,
        [
          ["sides", "Beside us"],
          ["front", "In front"],
          ["behind", "Behind"],
        ],
        (v) => filters.open.includes(v),
        (v) => flip("open", v),
        "Keep empty",
      );
      pills(
        at,
        [
          ["hide", "Hide"],
          ["include", "Include"],
          ["only", "Only these"],
        ],
        (v) => filters.captions === v,
        (captions) => edit({ captions }),
        "Open captions",
      );
      pills(
        at,
        [
          [true, "Leave out"],
          [false, "Allow"],
        ],
        (v) => filters.access === v,
        (access) => edit({ access }),
        "Wheelchair and companion seats",
      );
    },
    add: (at) =>
      pills(
        at,
        Object.entries(kinds).filter(([k]) => !["dates", "place", "party"].includes(k)),
        () => false,
        (kind) => toggle(kind, "add"),
      ),
  };
  function build() {
    const top = document.createElement("div");
    top.className = "line";
    top.innerHTML = '<strong></strong><button type="button" class="link">Done</button>';
    const name = editing.kind === "add" ? "Add a filter" : kinds[editing.kind];
    top.firstElementChild.textContent = name;
    top.lastElementChild.onclick = close;
    editor.setAttribute("aria-label", name);
    const inner = document.createElement("div");
    const { activeElement } = document;
    const at = editor.contains(activeElement) ? activeElement.textContent : "";
    editor.replaceChildren(top, inner);
    editors[editing.kind](inner);
    // Choosing an area redraws the editor. Keep the keyboard where it was.
    if (at)
      [...inner.querySelectorAll("button")]
        .find((b) => b.textContent === at)
        ?.focus({ preventScroll: true });
  }
  function mark() {
    for (const node of [...nodes.values(), adder]) {
      const on = !!editing && (node === adder ? "add" : node.dataset.key) === editing.key;
      node.classList.toggle("open", on);
      (node === adder ? node : node.firstElementChild).setAttribute("aria-expanded", on);
    }
  }
  function toggle(kind, key) {
    if (editing?.kind === kind && editing.key === key) return close();
    const inside = editor.contains(document.activeElement);
    grow(() => {
      editing = { kind, key };
      editor.hidden = false;
      build();
      mark();
    });
    body.scrollTo({ top: editor.offsetTop, behavior: calm?.matches ? "instant" : "smooth" });
    move(editor, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], {
      duration: 260,
    });
    if (inside)
      editor.querySelector("button:not(.link), input:not([hidden])")?.focus({ preventScroll: true });
  }
  function close() {
    if (!editing) return;
    const { key } = editing;
    const inside = editor.contains(document.activeElement);
    grow(() => {
      editing = null;
      editor.hidden = true;
      editor.replaceChildren();
      mark();
    });
    if (inside)
      (nodes.get(key)?.firstElementChild ?? adder).focus({ preventScroll: true });
  }
  function edit(patch) {
    if (locked) return;
    const next = change(filters, patch);
    if (same(next, filters)) return;
    filters = next;
    dirty = true;
    grow(paint);
    mark();
    label("Claude’s filters", "Updating…");
    clearTimeout(timer);
    timer = setTimeout(flush, pause);
  }
  // Run a waiting edit now.
  function flush() {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    return run(filters);
  }
  editor.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.getElementById("activePicker")) return;
    // Only the editor closes, not the phone sheet around it.
    e.preventDefault();
    e.stopPropagation();
    close();
  });
  head.onclick = () => {
    const open = head.getAttribute("aria-expanded") !== "true";
    if (!open) close();
    head.setAttribute("aria-expanded", open);
    grow(() => tray.classList.toggle("folded", !open));
  };

  return {
    node: tray,
    flush,
    get waiting() {
      return dirty;
    },
    // Show a search. `note` says who set it last.
    show(next, note = "") {
      clearTimeout(timer);
      dirty = false;
      const old = filters;
      grow(() => {
        filters = next ?? undefined;
        if (!next) {
          editing = null;
          editor.hidden = true;
        }
        tray.hidden = !next;
        paint();
        if (editing && !same(old, next)) build();
        mark();
      });
      if (!locked) label("Claude’s filters", note);
    },
    // Claude is working on them, so they can't be edited for now.
    // Hold the filters while Claude reads a message. Say they are being set
    // only once it starts a search, since many messages are just questions.
    work(on, setting = on) {
      locked = on;
      if (on) close();
      if (setting) label("Setting filters…");
      body.inert = on;
      tray.classList.toggle("working", setting);
    },
    drop: () => clearTimeout(timer),
    searching: (on) => tray.classList.toggle("searching", on),
  };
}
