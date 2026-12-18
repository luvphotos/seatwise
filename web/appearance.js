const palettes = [
  "Cobalt", "Graphite", "Glacier", "Lagoon",
  "Evergreen", "Olive", "Honey", "Ember",
  "Cherry", "Rose", "Orchid", "Indigo",
];
const icons = { light: "sun", dark: "moon", system: "monitor" };

export function initAppearance(icon) {
  const root = document.documentElement.dataset;
  const byId = (id) => document.getElementById(id);
  const dialog = byId("appearance");
  const picker = byId("themePicker");
  const gallery = byId("palettes");
  const modes = byId("themeModes").children;
  for (const name of palettes) {
    const tile = document.createElement("button");
    tile.dataset.palette = name.toLowerCase();
    tile.innerHTML = `<span class="themeSample" aria-hidden="true">
      <span></span><span></span><span></span>
    </span><span class="themeName">${name}${icon("check", 15)}</span>`;
    gallery.append(tile);
  }

  function render(mode, palette) {
    root.theme = mode;
    root.palette = palette;
    for (const button of modes)
      button.setAttribute("aria-pressed", button.dataset.mode === mode);
    for (const tile of gallery.children)
      tile.setAttribute("aria-pressed", tile.dataset.palette === palette);
    byId("themeIcon").innerHTML = icon(icons[mode]);
    picker.title = "Appearance · " + palette + " · " + mode;
  }

  function choose(mode, palette) {
    render(mode, palette);
    try {
      localStorage.setItem("theme", mode);
      localStorage.setItem("palette", palette);
    } catch {
      // In private browsing the selection may only last for this page.
    }
  }

  render(
    Object.hasOwn(icons, root.theme) ? root.theme : "dark",
    palettes.some((name) => name.toLowerCase() === root.palette)
      ? root.palette : "cobalt",
  );
  for (const button of modes)
    button.onclick = () => choose(button.dataset.mode, root.palette);
  for (const tile of gallery.children)
    tile.onclick = () => choose(root.theme, tile.dataset.palette);
  picker.onclick = () => dialog.showModal();
  byId("resetAppearance").onclick = () => choose("dark", "cobalt");
  byId("doneAppearance").onclick = byId("closeAppearance").onclick =
    () => dialog.close();
}
