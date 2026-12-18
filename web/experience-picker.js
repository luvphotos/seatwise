import { facets, toggleExperience } from "./experience.mjs?v=3";

const $ = (id) => document.getElementById(id);

// Keep alternatives together. Features with only one possible choice can
// share a row without changing the matching rules of their original sections.
function groups(sections) {
  const screens = [],
    features = [],
    others = [],
    shared = [];
  for (const { name, chips } of sections) {
    const options = chips.filter((c) => c.state !== "included");
    shared.push(
      ...chips.filter((c) => c.state === "included").map((c) => c.tag),
    );
    if (!options.length) continue;
    if (name === "Screen experience")
      screens.push({ label: "Screen type", options });
    else if (name === "More experiences")
      others.push({ label: "Special formats", options });
    else if (options.length === 1) features.push(...options);
    else others.push({ label: name, options });
  }
  const list = [...screens];
  if (features.length)
    list.push({ label: "Features", options: features, all: true });
  return { list: [...list, ...others], shared };
}

export function pickExperience(rows, initial, modal, icon, apply) {
  let draft = initial,
    exclude = false;
  modal(
    "Theater experience",
    `
    <div id="xpPicker">
      <div class="segments" id="xpMode" role="group" aria-label="Choose how to filter">
        <button type="button" id="xpInclude">${icon("check", 16)}Include</button>
        <button type="button" id="xpExclude">${icon("eye-off", 16)}Exclude</button>
      </div>
      <p class="xpHelp" id="xpHelp"></p>
      <div id="xpSections"></div>
      <div class="xpFooter">
        <button type="button" class="link" id="xpClear">Clear all</button>
        <button type="button" class="primary" id="xpApply" aria-live="polite"></button>
      </div>
    </div>`,
  );
  function paint() {
    const { sections, total } = facets(rows, draft.picks, draft.excluded);
    const { list, shared } = groups(sections);
    $("xpInclude").setAttribute("aria-pressed", !exclude);
    $("xpExclude").setAttribute("aria-pressed", exclude);
    $("xpHelp").textContent = exclude
      ? "Skip any showing with an excluded option."
      : "Choose screens you like and features you need.";
    const chip = ({ tag, state }) => {
      const skip = state === "excluded",
        selected = state === "required";
      const status = skip ? "Excluded" : selected ? "Included" : "";
      const mark = skip
        ? icon("eye-off", 15)
        : selected
          ? icon("check", 15)
          : "";
      return `<button type="button" data-tag="${tag}" class="${skip ? "excluded" : selected ? "required" : ""}" aria-pressed="${skip || selected}" aria-label="${tag}${status ? ", " + status : ""}">${mark}${tag}</button>`;
    };
    $("xpSections").innerHTML =
      list
        .map(
          ({ label, options, all }) => `
      <section><h3>${label}${!exclude && options.length > 1 ? `<small>${all ? "Match all" : "Match any"}</small>` : ""}</h3>
        <div class="chips">${options.map(chip).join("")}</div>
      </section>`,
        )
        .join("") +
      (shared.length
        ? `<p class="xpShared">${icon("check", 15)}<span>Included with every match · ${shared.join(", ")}</span></p>`
        : "") +
      (!list.length && !shared.length
        ? '<p class="xpHelp">No options for these dates and theaters.</p>'
        : "");
    $("xpClear").disabled = !draft.picks.length && !draft.excluded.length;
    $("xpApply").textContent =
      "Apply · " + total + (total === 1 ? " showtime" : " showtimes");
  }
  $("xpInclude").onclick = () => {
    exclude = false;
    paint();
  };
  $("xpExclude").onclick = () => {
    exclude = true;
    paint();
  };
  $("xpSections").onclick = (e) => {
    const tag = e.target.closest("[data-tag]")?.dataset.tag;
    if (!tag) return;
    draft = toggleExperience(draft, tag, exclude);
    paint();
    $("xpSections")
      .querySelector(`[data-tag="${tag}"]`)
      ?.focus({ preventScroll: true });
  };
  $("xpClear").onclick = () => {
    draft = { picks: [], excluded: [] };
    paint();
  };
  $("xpApply").onclick = () => {
    $("modal").close();
    apply(draft);
  };
  paint();
}
