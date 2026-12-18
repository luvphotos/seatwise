const fields = "select,input[type=date],input[type=time]";
const pad = (n) => String(n).padStart(2, "0");
const timeLabel = (value) => {
  if (!value) return "Any time";
  const [h, m] = value.split(":");
  return (h % 12 || 12) + ":" + m + (h >= 12 ? " PM" : " AM");
};
const dateLabel = (value) =>
  value
    ? new Date(value + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Any date";

function button(text, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.onclick = action;
  return b;
}
function selected(b, on) {
  b.setAttribute("aria-pressed", on);
  return b;
}
function calendar(menu, field, choose, icon) {
  const initial = field.value || field.min;
  const month = new Date(initial + "T12:00");
  month.setDate(1);
  const key = (d) => d.toLocaleDateString("sv-SE");
  function render() {
    const year = month.getFullYear(),
      m = month.getMonth();
    const at = (day) => new Date(year, m, day, 12);
    const head = document.createElement("div");
    head.className = "pickHead";
    head.textContent = month.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    for (const step of [-1, 1]) {
      const nav = button("", () => {
        month.setMonth(m + step);
        render();
        menu
          .querySelector(
            step < 0
              ? ".pickHead button:first-child"
              : ".pickHead button:last-child",
          )
          ?.focus();
      });
      nav.innerHTML = icon(step < 0 ? "chevron-left" : "chevron-right");
      nav.setAttribute(
        "aria-label",
        step < 0 ? "Previous month" : "Next month",
      );
      nav.disabled =
        step < 0
          ? key(at(0)) < field.min
          : !!field.max && key(new Date(year, m + 1, 1)) > field.max;
      step < 0 ? head.prepend(nav) : head.append(nav);
    }
    const days = document.createElement("div");
    days.className = "pickDays";
    for (const name of ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]) {
      const day = document.createElement("span");
      day.textContent = name;
      days.append(day);
    }
    const count = new Date(year, m + 1, 0).getDate();
    for (let n = 1; n <= count; n++) {
      const date = key(at(n));
      const b = selected(
        button(n, () => choose(date)),
        date === field.value,
      );
      b.disabled = date < field.min || (!!field.max && date > field.max);
      b.setAttribute("aria-label", date);
      if (n === 1) b.style.gridColumnStart = month.getDay() + 1;
      days.append(b);
    }
    menu.replaceChildren(head, days);
    if (!field.required) menu.append(button("Any date", () => choose("")));
  }
  render();
}
function clock(menu, field, choose) {
  const [h, m] = (field.value || (/latest$/i.test(field.id) ? "23:59" : "12:00"))
    .split(":")
    .map(Number);
  const parts = [h % 12 || 12, m, h >= 12 ? "PM" : "AM"];
  const columns = document.createElement("div");
  columns.className = "pickClock";
  const apply = button("", () => choose(value()));
  apply.className = "primary";
  const value = () =>
    pad((parts[0] % 12) + (parts[2] === "PM" ? 12 : 0)) + ":" + pad(parts[1]);
  const update = () => (apply.textContent = "Set " + timeLabel(value()));
  update();
  const numbers = (n, base) => Array.from({ length: n }, (_, i) => i + base);
  [numbers(12, 1), numbers(60, 0), ["AM", "PM"]].forEach((items, i) => {
    const col = document.createElement("div");
    col.setAttribute("role", "group");
    col.setAttribute("aria-label", ["Hour", "Minute", "AM or PM"][i]);
    for (const part of items) {
      const b = button(i === 1 ? pad(part) : part, () => {
        parts[i] = part;
        for (const other of col.children) selected(other, other === b);
        update();
      });
      col.append(selected(b, part === parts[i]));
    }
    columns.append(col);
  });
  const footer = document.createElement("div");
  footer.className = "pickHead";
  footer.append(
    button("Any time", () => choose("")),
    apply,
  );
  menu.append(columns, footer);
}
function options(menu, field, choose, icon) {
  menu.classList.add("pickList");
  if (field.id === "movie" && field.options.length > 7) {
    const search = document.createElement("input");
    search.placeholder = "Search movies";
    search.setAttribute("aria-label", search.placeholder);
    search.oninput = () => {
      for (const b of menu.querySelectorAll("button"))
        b.hidden = !b.textContent
          .toLowerCase()
          .includes(search.value.trim().toLowerCase());
      empty.hidden = !!menu.querySelector("button:not([hidden])");
    };
    const empty = document.createElement("p");
    empty.textContent = "No matching movies";
    empty.hidden = true;
    menu.append(search, empty);
  }
  for (const o of field.options) {
    if (o.hidden) continue;
    const b = selected(
      button(o.label, () => choose(o.value)),
      o.selected,
    );
    b.disabled = o.disabled;
    if (o.selected) b.insertAdjacentHTML("beforeend", icon("check", 16));
    menu.append(b);
  }
}

function openPicker(field, trigger, label, icon) {
  const menu = document.createElement("div");
  menu.popover = "auto";
  menu.className = "pickMenu";
  menu.id = "activePicker";
  menu.setAttribute("role", "dialog");
  menu.setAttribute("aria-label", label);
  function choose(value) {
    menu.hidePopover();
    trigger.focus({ preventScroll: true });
    field.value = value;
    for (const type of ["input", "change"])
      field.dispatchEvent(new Event(type, { bubbles: true }));
    syncPickers();
  }
  if (field.type === "date") calendar(menu, field, choose, icon);
  else if (field.type === "time") clock(menu, field, choose);
  else options(menu, field, choose, icon);
  const parent = field.closest("dialog") || document.body;
  parent.append(menu);
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-controls", menu.id);
  // Position in the top layer so sidebar overflow never clips the choices.
  function place() {
    const r = trigger.getBoundingClientRect();
    const width = window.innerWidth,
      height = window.innerHeight;
    const above = r.top - 14,
      below = height - r.bottom - 14;
    menu.style.minWidth = Math.min(width - 16, Math.max(176, r.width)) + "px";
    menu.style.maxHeight =
      Math.max(120, Math.min(360, Math.max(above, below))) + "px";
    menu.style.left =
      Math.max(8, Math.min(r.left, width - menu.offsetWidth - 8)) + "px";
    menu.style.top =
      (menu.offsetHeight > below && above > below
        ? r.top - menu.offsetHeight - 6
        : r.bottom + 6) + "px";
  }
  // Results can change the height of the movie header without resizing the button.
  let frame, lastTop, lastLeft;
  function follow() {
    const { top, left } = trigger.getBoundingClientRect();
    if (top !== lastTop || left !== lastLeft) place();
    lastTop = top;
    lastLeft = left;
    frame = requestAnimationFrame(follow);
  }
  const track = new ResizeObserver(place);
  const stop = new AbortController();
  menu.addEventListener("beforetoggle", (e) => {
    if (e.newState !== "closed") return;
    stop.abort();
    cancelAnimationFrame(frame);
    track.disconnect();
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-controls");
    queueMicrotask(() => menu.remove());
  });
  menu.onkeydown = (e) => {
    const directions = {
      ArrowDown: 1,
      ArrowUp: -1,
      ArrowRight: 1,
      ArrowLeft: -1,
    };
    if (
      !directions[e.key] ||
      (e.target.tagName === "INPUT" &&
        ["ArrowLeft", "ArrowRight"].includes(e.key))
    )
      return;
    e.preventDefault();
    const items = [
      ...menu.querySelectorAll("button:not(:disabled):not([hidden])"),
    ];
    const step =
      e.target.closest(".pickDays") && ["ArrowUp", "ArrowDown"].includes(e.key)
        ? 7
        : 1;
    items[items.indexOf(e.target) + directions[e.key] * step]?.focus();
  };
  menu.showPopover({ source: trigger });
  place();
  follow();
  track.observe(menu);
  track.observe(trigger);
  window.addEventListener("resize", place, { signal: stop.signal });
  window.addEventListener(
    "scroll",
    (e) => {
      if (!menu.contains(e.target)) menu.hidePopover();
    },
    { capture: true, signal: stop.signal },
  );
  for (const b of menu.querySelectorAll("[aria-pressed=true]"))
    b.scrollIntoView({ block: "nearest" });
  menu
    .querySelector("input, [aria-pressed=true]")
    ?.focus({ preventScroll: true });
  if (!menu.contains(document.activeElement))
    menu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
}

export function syncPickers() {
  for (const field of document.querySelectorAll(fields)) {
    const trigger = document.getElementById(field.id + "Picker");
    if (!trigger) continue;
    const value =
      field.type === "date"
        ? dateLabel(field.value)
        : field.type === "time"
          ? timeLabel(field.value)
          : field.selectedOptions[0]?.label || "Choose";
    trigger.firstChild.textContent = value;
    trigger.title = value;
    trigger.setAttribute("aria-label", trigger.dataset.label + ", " + value);
    trigger.disabled = field.disabled;
  }
}
export function initPickers(icon, root = document) {
  for (const field of root.querySelectorAll(fields)) {
    if (field.hidden) continue;
    const label =
      field.getAttribute("aria-label") ||
      field.labels[0].firstChild.textContent.trim();
    let toggling = false;
    const trigger = button("", (e) => {
      if (trigger.getAttribute("aria-expanded") === "true") {
        document.getElementById("activePicker")?.hidePopover();
      } else if (!toggling || !e.detail)
        openPicker(field, trigger, label, icon);
      toggling = false;
    });
    trigger.onpointerdown = () => {
      toggling = trigger.getAttribute("aria-expanded") === "true";
    };
    trigger.dataset.label = label;
    trigger.id = field.id + "Picker";
    trigger.className = "pickTrigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    const glyph =
      field.type === "date"
        ? "calendar-days"
        : field.type === "time"
          ? "clock-3"
          : "chevron-down";
    trigger.innerHTML = "<span></span>" + icon(glyph, 16);
    field.hidden = true;
    field.after(trigger);
    if (field.labels[0]) field.labels[0].htmlFor = trigger.id;
    field.addEventListener("invalid", (e) => {
      e.preventDefault();
      trigger.focus();
      trigger.setAttribute("aria-invalid", "true");
      trigger.title = field.validationMessage;
    });
    field.addEventListener("input", () =>
      trigger.removeAttribute("aria-invalid"),
    );
  }
  syncPickers();
}
