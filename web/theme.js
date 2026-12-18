// Set both attributes before loading CSS so a saved theme paints immediately.
try {
  const root = document.documentElement;
  root.dataset.theme = localStorage.getItem("theme") || "dark";
  root.dataset.palette = localStorage.getItem("palette") || "cobalt";
} catch {
  document.documentElement.dataset.theme = "dark";
}
