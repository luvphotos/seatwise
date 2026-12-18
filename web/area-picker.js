import { areaNames, boroughs, longIsland, officialNames } from "./areas.mjs";

const groups = [
  ["New York City", boroughs],
  ["Long Island", longIsland],
  [
    "Other New York areas",
    areaNames.filter((n) => !boroughs.includes(n) && !longIsland.includes(n)),
  ],
];
const $ = (id) => document.getElementById(id);
export function pickAreas(initial, modal, icon, apply) {
  const draft = new Set(initial);
  modal(
    "New York areas",
    `
    <div id="areaPicker">
      <p>Choose one or more areas. Only theaters in those areas will appear.</p>
      <input id="findArea" type="search" placeholder="Search New York areas" aria-label="Search New York areas" autocomplete="off">
      <div id="areaList">
        ${groups
          .map(
            ([label, names]) => `<section aria-label="${label}">
          <div class="line"><h3>${label}</h3>${names === boroughs ? '<button type="button" class="link" id="allBoroughs">All 5 boroughs</button>' : ""}</div>
          <div class="areaOptions">${names.map((n) => `<button type="button" data-area="${n}"><span>${n}</span>${icon("check", 16)}</button>`).join("")}</div>
        </section>`,
          )
          .join("")}
        <p id="noAreas" hidden>No matching areas.</p>
      </div>
      <div class="line areaActions">
        <button type="button" class="link" id="clearAreas">Clear all</button>
        <button type="button" class="primary" id="applyAreas"></button>
      </div>
    </div>`,
  );
  const buttons = [...$("areaList").querySelectorAll("[data-area]")];
  const allNYC = () => boroughs.every((n) => draft.has(n));
  function update() {
    for (const b of buttons)
      b.setAttribute("aria-pressed", draft.has(b.dataset.area));
    $("allBoroughs").textContent = allNYC()
      ? "Clear boroughs"
      : "All 5 boroughs";
    $("applyAreas").disabled = $("clearAreas").disabled = !draft.size;
    $("applyAreas").textContent = draft.size
      ? "Apply " + draft.size + (draft.size === 1 ? " area" : " areas")
      : "Apply";
  }
  $("findArea").oninput = () => {
    const query = $("findArea")
      .value.trim()
      .toLowerCase()
      .replace(/\s+county$/, "");
    for (const b of buttons) {
      const n = b.dataset.area;
      const terms = [
        n,
        officialNames.get(n),
        boroughs.includes(n)
          ? "nyc new york city"
          : longIsland.includes(n)
            ? "long island"
            : "",
      ];
      b.hidden = !terms.some((s) => s?.toLowerCase().includes(query));
    }
    for (const section of $("areaList").querySelectorAll("section"))
      section.hidden = !section.querySelector("[data-area]:not([hidden])");
    $("noAreas").hidden = buttons.some((b) => !b.hidden);
    $("allBoroughs").hidden = buttons.some(
      (b) => b.hidden && boroughs.includes(b.dataset.area),
    );
    $("areaList").scrollTop = 0;
  };
  for (const b of buttons)
    b.onclick = () => {
      const name = b.dataset.area;
      if (draft.has(name)) draft.delete(name);
      else draft.add(name);
      update();
    };
  $("allBoroughs").onclick = () => {
    const clear = allNYC();
    for (const name of boroughs)
      if (clear) draft.delete(name);
      else draft.add(name);
    update();
  };
  $("clearAreas").onclick = () => {
    draft.clear();
    update();
  };
  $("applyAreas").onclick = () => {
    $("modal").close();
    apply([...draft]);
  };
  update();
}
