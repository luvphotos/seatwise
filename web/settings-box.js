import { currentUnits, refreshLengths, setUnits } from "./units.mjs";

const byId = (id) => document.getElementById(id);

// Opens a small box under its button in the top bar. Clicking outside closes it.
export function openUnder(button, dialog) {
  dialog.showModal();
  const { right, bottom } = button.getBoundingClientRect();
  dialog.style.left =
    Math.max(12, Math.min(right, innerWidth - 12) - dialog.offsetWidth) + "px";
  dialog.style.top = bottom + 10 + "px";
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      dialog.close();
  };
}

function remember(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // In private browsing the choice may only last for this page.
  }
}
// Marks the chosen button in a row of them and reports new choices.
function choices(id, key, chosen, change) {
  const buttons = [...byId(id).children];
  const mark = (value) => {
    for (const b of buttons)
      b.setAttribute("aria-pressed", b.dataset[key] === value);
  };
  mark(chosen);
  for (const b of buttons)
    b.onclick = () => {
      mark(b.dataset[key]);
      change(b.dataset[key]);
    };
}

export function initSettings() {
  const root = document.documentElement.dataset;
  if (!["light", "dark", "system"].includes(root.theme)) root.theme = "dark";
  choices("themeModes", "mode", root.theme, (mode) => {
    root.theme = mode;
    remember("theme", mode);
  });
  try {
    setUnits(localStorage.getItem("units"));
  } catch {
    // Feet stay the default when storage is blocked.
  }
  choices("unitModes", "units", currentUnits(), (units) => {
    setUnits(units);
    refreshLengths(document);
    remember("units", units);
  });
  byId("settingsButton").onclick = () =>
    openUnder(byId("settingsButton"), byId("settingsBox"));
  byId("closeSettings").onclick = () => byId("settingsBox").close();
}
