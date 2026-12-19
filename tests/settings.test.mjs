import test from "node:test";
import assert from "node:assert/strict";
import {
  movieSettings,
  savedZone,
  schedule,
  stored,
  save,
} from "../web/settings.mjs";

const today = "2026-12-17";
const window = {
  start: "2026-12-18",
  end: "2026-12-22",
  preferredDate: "2026-12-19",
  earliest: "12:30",
  latest: "19:45",
  strictTime: true,
};

test("reload preserves search dates, preferred day and strict time window", () => {
  assert.deepEqual(schedule(window, today), window);
  assert.deepEqual(schedule({ ...window, start: "2026-12-14" }, today), {
    ...window,
    start: today,
  });
  assert.deepEqual(schedule(window, "2026-12-23"), {
    ...window,
    start: "2026-12-23",
    end: "2026-12-23",
    preferredDate: "",
  });
});
test("a search can run as far ahead as presales go", () => {
  for (const end of ["2027-06-09", "2099-12-31"])
    assert.equal(schedule({ ...window, end }, today).end, end);
});
test("invalid saved dates or times cannot block a fresh search", () => {
  for (const end of ["2026-12-15", "not a date", "2027-02-30"]) {
    const saved = schedule({ ...window, end }, today);
    assert.deepEqual(
      [saved.start, saved.end, saved.preferredDate],
      [today, today, ""],
    );
  }
  const times = schedule({ ...window, earliest: "23:30" }, today);
  assert.deepEqual(
    [times.earliest, times.latest, times.strictTime],
    ["", "", false],
  );
});
test("restore exact painted seats and keep the drawing while a preset is active", () => {
  const cells = Array(192).fill(0);
  cells.splice(90, 3, 1, 2, 3);
  for (const zone of ["custom", "back", "center", "aisle", "anywhere"]) {
    const saved = { zone, cells };
    assert.deepEqual(savedZone(JSON.parse(JSON.stringify(saved))), saved);
  }
  for (const bad of [
    null,
    [],
    [1, 2],
    Array(192).fill(4),
    Array(192).fill(0),
  ]) {
    assert.equal(savedZone({ zone: "custom", cells: bad }).zone, "anywhere");
  }
});
test("theater choices and format selections only restore for the matching movie", () => {
  const selection = {
    movie: "A",
    brands: ["AMC"],
    theaters: ["AMC 34th Street 14"],
    picks: ["Dolby Cinema", "Recliners"],
  };
  assert.deepEqual(movieSettings(selection, "A"), selection);
  assert.deepEqual(movieSettings(selection, "B"), {
    movie: "B",
    brands: [],
    theaters: [],
    picks: [],
  });
  assert.deepEqual(
    movieSettings({ movie: "A", brands: 1, picks: [null, "IMAX", "IMAX"] }, "A")
      .picks,
    ["IMAX"],
  );
});
test("storage failures do not prevent a search", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem() {
          return "broken";
        },
        setItem() {
          throw Error("storage full");
        },
      },
    });
    assert.equal(stored("test", 12), 12);
    assert.doesNotThrow(() => save("test", 13));
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
