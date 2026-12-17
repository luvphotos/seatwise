const $ = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll(".filterTabs button")];

export function showSection(id) {
  for (const tab of tabs) {
    const panel = tab.getAttribute("aria-controls");
    $(panel).hidden = panel !== id;
    tab.setAttribute("aria-pressed", panel === id);
  }
}

const windows = {
  any: ["00:00", "23:59"],
  morning: ["05:00", "11:59"],
  afternoon: ["12:00", "16:59"],
  evening: ["17:00", "21:59"],
  late: ["22:00", "23:59"],
};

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
    start === end ? format(start) : format(start) + " – " + format(end);
  $("dates").hidden = choice !== "custom";
  $("end").min = start;
  if (start) {
    const max = new Date(start + "T12:00:00");
    max.setDate(max.getDate() + 13);
    $("end").max = max.toLocaleDateString("sv-SE");
  }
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
  $("timeOptions").value = match(windows, "earliest", "latest");
  $("times").hidden = $("timeOptions").value !== "custom";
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
export function initFilters() {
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
    displayDates(choice);
  };
  for (const k of ["start", "end"])
    $(k).addEventListener("change", () => displayDates("custom"));
  $("timeOptions").onchange = () => {
    const choice = $("timeOptions").value;
    $("times").hidden = choice !== "custom";
    if (windows[choice])
      [$("earliest").value, $("latest").value] = windows[choice];
  };
  $("pickTheater").onclick = () => {
    $("venueQuery").value = "";
    $("venueQuery").oninput();
    $("locationDialog").showModal();
    $("venueQuery").focus();
  };
  $("venueQuery").oninput = () => {
    const query = $("venueQuery").value.trim().toLowerCase();
    for (const label of $("theaters").children)
      label.hidden = !label.textContent.toLowerCase().includes(query);
  };
  $("doneTheaters").onclick = () => $("locationDialog").close();
  $("clearTheaters").onclick = () => {
    for (const input of $("theaters").querySelectorAll("input"))
      input.checked = false;
    $("theaters").dispatchEvent(new Event("change"));
  };
  syncSchedule();
}
