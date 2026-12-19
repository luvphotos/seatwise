import { openEnd } from "./listings.mjs";
const $ = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll(".filterTabs button")];

export function showSection(id) {
  for (const tab of tabs) {
    const panel = tab.getAttribute("aria-controls");
    $(panel).hidden = panel !== id;
    tab.setAttribute("aria-pressed", panel === id);
  }
}

function dateRanges() {
  const now = new Date();
  const offset = (n) =>
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + n,
      12,
    ).toLocaleDateString("sv-SE");
  const sunday = (7 - now.getDay()) % 7;
  return {
    today: [offset(0), offset(0)],
    tomorrow: [offset(1), offset(1)],
    weekend: [offset(Math.max(0, sunday - 1)), offset(sunday)],
    all: [offset(0), openEnd],
  };
}

function displayDates(choice) {
  const start = $("start").value,
    end = $("end").value;
  const format = (d) =>
    d
      ? new Date(d + "T12:00:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })
      : "";
  $("chosenDates").textContent =
    start === end
      ? format(start)
      : end === openEnd
        ? "Every date listed"
        : format(start) + " – " + format(end);
  $("dates").hidden = choice !== "custom";
  const preferred = $("preferredDate");
  preferred.min = start === end ? $("start").min : start;
  preferred.max = start === end ? "" : end;
  if (preferred.value && (preferred.value < start || preferred.value > end))
    preferred.value = "";

  $("end").min = start;
  for (const b of $("dateOptions").children) {
    b.classList.toggle("active", b.value === choice);
    b.setAttribute("aria-pressed", b.value === choice);
  }
}

export function syncSchedule() {
  const match = (ranges, a, b) =>
    Object.keys(ranges).find(
      (k) => ranges[k][0] === $(a).value && ranges[k][1] === $(b).value,
    ) || "custom";
  displayDates(match(dateRanges(), "start", "end"));
}

export function markAdvanced() {
  const changed = [
    ...document.querySelectorAll("#advanced input, #advanced select"),
  ].some((el) => {
    if (el.type === "checkbox") return el.checked !== el.defaultChecked;
    if (el.tagName === "SELECT") return el.selectedIndex !== 0;
    return el.value !== el.defaultValue;
  });
  document
    .querySelector('[aria-controls="advanced"]')
    .classList.toggle("hasChoices", changed);
}
export function initFilters(customDates = false) {
  $("advanced").addEventListener("input", markAdvanced);
  tabs.forEach(
    (tab) =>
      (tab.onclick = () => showSection(tab.getAttribute("aria-controls"))),
  );
  $("filters").addEventListener(
    "invalid",
    (e) => {
      const page = e.target.closest(".filterPage");
      if (page) showSection(page.id);
      if (e.target.closest("#dates")) displayDates("custom");
      if (e.target.closest("#times")) $("times").hidden = false;
    },
    true,
  );
  $("dateOptions").onclick = (e) => {
    const choice = e.target.value;
    if (!choice) return;
    if (choice !== "custom") {
      [$("start").value, $("end").value] = dateRanges()[choice];
      $("start").dispatchEvent(new Event("change"));
    }
    else if ($("end").value === openEnd) {
      // Picking dates starts from one day, not from a date in 2099.
      $("end").value = $("start").value;
      $("start").dispatchEvent(new Event("change"));
    }
    displayDates(choice);
  };
  for (const k of ["start", "end"])
    $(k).addEventListener("change", () => displayDates("custom"));
  $("pickTheater").onclick = () => {
    $("venueQuery").value = "";
    $("venueQuery").oninput();
    $("locationDialog").showModal();
    $("venueQuery").focus();
  };
  $("venueQuery").oninput = () => {
    const query = $("venueQuery").value.trim().toLowerCase();
    for (const label of $("theaters").children)
      label.hidden =
        label.dataset.excluded === "true" ||
        !label.textContent.toLowerCase().includes(query);
  };
  $("doneTheaters").onclick = () => $("locationDialog").close();
  $("clearTheaters").onclick = () => {
    for (const input of $("theaters").querySelectorAll("input"))
      input.checked = false;
    $("theaters").dispatchEvent(new Event("change"));
  };
  if (customDates) displayDates("custom");
  else syncSchedule();
}
