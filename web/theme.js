// Set the theme before the CSS loads so a saved one paints immediately.
try {
  document.documentElement.dataset.theme = localStorage.getItem("theme") || "dark";
} catch {
  document.documentElement.dataset.theme = "dark";
}
