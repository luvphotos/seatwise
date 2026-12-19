import "./build-preview.mjs";
import { build } from "esbuild";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";

// Keep the Python app's sources intact. Ship only browser assets, including a
// self-contained search worker so large listings never block the filters.
const dir = "dist";
await mkdir(dir, { recursive: true });
const targets = {
  bundle: true,
  external: ["hall-sky.webp"],
  format: "esm",
  minify: true,
  target: "es2022",
  logLevel: "warning",
};
await Promise.all([
  build({
    ...targets,
    entryPoints: ["web/main.js", "web/theme.js", "web/style.css", "web/home.css", "web/theaters.css", "web/king.js", "web/king.css"],
    outdir: dir,
  }),
  build({
    ...targets,
    entryPoints: ["web/search-worker.mjs"],
    outfile: dir + "/search-worker.mjs",
  }),
  ...[
    "king.html",
    "ny-areas.geojson",
    "icons.svg",
    "dune-standoff.webp",
    "hall-sky.webp",
    "apple-touch-icon.png",
    "movieseats-share.jpg",
  ].map((file) => copyFile("web/" + file, dir + "/" + file)),
]);
const html = await readFile("web/index.html", "utf8");
const entry = html.match(/src="(main\.js[^"]*)"/)?.[1];
if (!entry) throw Error("Missing browser entry point");
await writeFile(
  dir + "/index.html",
  html
    .replace('<html lang="en">', '<html lang="en" data-hosted="true">')
    .replace(
      '<script src="theme.js">',
      '<link rel="modulepreload" href="' +
        entry +
        '" />\n    <script src="theme.js">',
    ),
);
