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

export function initSettings() {
  const root = document.documentElement.dataset;
  const modes = [...byId("themeModes").children];
  function render(mode) {
    root.theme = mode;
    for (const button of modes)
      button.setAttribute("aria-pressed", button.dataset.mode === mode);
  }
  render(modes.some((b) => b.dataset.mode === root.theme) ? root.theme : "dark");
  for (const button of modes)
    button.onclick = () => {
      render(button.dataset.mode);
      try {
        localStorage.setItem("theme", root.theme);
      } catch {
        // In private browsing the choice may only last for this page.
      }
    };
  byId("settingsButton").onclick = () =>
    openUnder(byId("settingsButton"), byId("settingsBox"));
  byId("closeSettings").onclick = () => byId("settingsBox").close();
}
