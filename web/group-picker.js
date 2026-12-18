import { arrangements, flexibility, flexible } from "./grouping.mjs";
const $ = (id) => document.getElementById(id);
const modes = Object.keys(arrangements);

export function groupSummary(f, party) {
  if (party === 1) return "Single seat";
  if (!flexible(f, party)) return "Side by side only";
  return [
    "Side by side",
    ...modes.filter((k) => f[k]).map((k) => arrangements[k]),
  ].join(" · ");
}

function diagram(key, party, f) {
  if (key === "separate") {
    const lines = [0, 1, 2].map(
      (i) =>
        "<span>" +
        Array.from({ length: party }, (_, j) =>
          j % 3 === i ? "<i></i>" : "<em></em>",
        ).join("") +
        "</span>",
    );
    return (
      '<span class="groupSketch" aria-hidden="true" style="--pitch:' +
      Math.min(10, Math.floor(92 / party)) +
      'px">' +
      lines.slice(0, party).join("") +
      "</span>"
    );
  }
  const a = Math.ceil(party / 2),
    b = party - a;
  const top = key === "together" ? party : a;
  const stacked = key === "aligned" || key === "diagonal";
  const space = key === "gap" ? f.spaces : 1;
  const cols = stacked ? a + 1 : key === "together" ? party : party + space;
  const pixels = Math.min(11, Math.floor(98 / cols));
  const seats = (n) => "<i></i>".repeat(n);
  const gap =
    key === "aisle" ? "<em></em>" : '<i class="spare"></i>'.repeat(space);
  return `<span class="groupSketch" aria-hidden="true" style="--pitch:${pixels}px"><span>${seats(top)}${stacked || key === "together" ? "" : gap + seats(b)}</span>${stacked ? `<span>${key === "diagonal" ? "<em></em>" : ""}${seats(b)}</span>` : ""}</span>`;
}

export function pickGroups(count, initial, modal, icon, apply) {
  let party = count,
    draft = flexibility(initial);
  modal(
    "Group seating",
    `<div id="groupForm">
 <div class="line"><b>Group size</b><div class="step"><button id="fewer" aria-label="Fewer seats">−</button><output id="draftCount"></output><button id="moreSeats" aria-label="More seats">+</button></div></div>
 <p id="groupIntro"></p>
 <div id="arrangements"></div>
 <details id="tolerance"><summary>Advanced limits</summary>
 ${[
   ["rows", "Max. rows apart"],
   ["spaces", "Max. seats in between"],
   ["minBlock", "Min. people per block"],
 ]
   .map(
     ([k, name]) =>
       `<div class="line" id="limit-${k}"><span>${name}</span><div role="group" aria-label="${name}" class="segments">${[1, 2, 3].map((n) => `<button data-field="${k}" value="${n}">${n}</button>`).join("")}</div></div>`,
   )
   .join("")}
 <p>Nearby matches use two blocks. Row alignment and aisle widths are estimated from the seat map.</p></details>
 <div class="line groupFooter"><button class="link" id="strictGroup">Side by side only</button><button class="primary" id="saveGroup">Apply</button></div></div>`,
  );
  function paint() {
    $("draftCount").value = party;
    $("fewer").disabled = party === 1;
    $("moreSeats").disabled = party === 12;
    $("groupIntro").textContent =
      party === 1
        ? "Add another person to see seating options."
        : "Side by side comes first. Which other layouts would work?";
    const active = modes.filter((k) => draft[k]);
    $("arrangements").innerHTML =
      party === 1
        ? ""
        : Object.entries({ together: "Side by side", ...arrangements })
            .map(([key, name]) => {
              const fixed = key === "together",
                on = fixed || draft[key];
              return `<button data-shape="${key}" aria-pressed="${on}" ${fixed ? "disabled" : ""}>${diagram(key, party, draft)}<span>${name}${fixed ? "<small>Always checked first</small>" : key === "separate" ? "<small>Any distance in your zone</small>" : ""}</span><span class="groupCheck">${on ? icon("check", 14) : ""}</span></button>`;
            })
            .join("");
    $("tolerance").hidden = !active.length || party === 1 || draft.separate;
    $("limit-rows").hidden = !(draft.aligned || draft.diagonal);
    $("limit-spaces").hidden = !draft.gap;
    $("limit-minBlock").hidden = party < 4;
    for (const btn of $("tolerance").querySelectorAll("button")) {
      const on = draft[btn.dataset.field] === +btn.value;
      btn.setAttribute("aria-pressed", on);
      btn.classList.toggle("active", on);
      btn.disabled = btn.dataset.field === "minBlock" && +btn.value * 2 > party;
    }
    $("strictGroup").disabled = !active.length;
  }
  function change(n) {
    party += n;
    draft.minBlock = Math.min(
      draft.minBlock,
      Math.max(1, Math.floor(party / 2)),
    );
    paint();
  }
  $("fewer").onclick = () => change(-1);
  $("moreSeats").onclick = () => change(1);
  $("arrangements").onclick = (e) => {
    const key = e.target.closest("button")?.dataset.shape;
    if (!modes.includes(key)) return;
    const toggle = !draft[key];
    if (key === "separate" || draft.separate) draft = flexibility();
    draft[key] = toggle;
    paint();
    $("arrangements")
      .querySelector('[data-shape="' + key + '"]')
      .focus({ preventScroll: true });
  };
  $("tolerance").onclick = (e) => {
    const key = e.target.dataset.field;
    if (key) {
      draft[key] = +e.target.value;
      paint();
    }
  };
  $("strictGroup").onclick = () => {
    draft = flexibility();
    paint();
  };
  $("saveGroup").onclick = () => {
    $("modal").close();
    apply(party, draft);
  };
  paint();
}
