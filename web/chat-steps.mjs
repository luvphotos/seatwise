import { openEnd } from "./listings.mjs";
// Plain descriptions of what Claude is doing, taken from its real tool calls.
const date = (value, options) =>
  new Date(value + "T12:00:00").toLocaleDateString("en-US", options);
const short = { month: "short", day: "numeric" };

export function span(start, end, today) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start ?? "")) return "";
  if (!/^\d{4}-\d\d-\d\d$/.test(end ?? "") || end <= start) {
    if (start === today) return "today";
    return date(start, { weekday: "short", ...short });
  }
  if (end === openEnd)
    return start === today ? "all dates" : "from " + date(start, short);
  return (
    date(start, short) +
    "–" +
    (start.slice(0, 7) === end.slice(0, 7)
      ? date(end, { day: "numeric" })
      : date(end, short))
  );
}

const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

// `phase` is the headline, `doing` the step while it runs, and `done` turns
// the tool's result into what was found.
export function stepText(name, input = {}, today) {
  if (name === "check_seats") {
    const maps = plural(new Set(input.showtimes ?? []).size, "seat map");
    return {
      phase: "Checking seats…",
      doing: "Checking " + maps,
      done: (_, failed) => (failed ? "Couldn’t check those seats" : "Checked " + maps),
      after: "Comparing the seats…",
    };
  }
  const formats = (input.formats ?? []).join(" or ");
  const kind = (formats ? formats + " " : "") + "showtimes";
  const when = span(input.start, input.end, today);
  const about =
    (input.movie ? " for " + input.movie.replace(/ \(\d{4}\)$/, "") : "") +
    (when ? ", " + when : "");
  return {
    phase: "Looking up showtimes…",
    doing: "Looking up " + kind + about,
    done(output, failed) {
      if (failed) return "Couldn’t search " + kind + about;
      const found =
        /^Showtimes .* of (\d+)\./m.exec(output)?.[1] ??
        /^(\d+) showtimes fit\./m.exec(output)?.[1];
      if (!found || found === "0") return "No " + kind + about;
      return (
        "Found " +
        plural(+found, (formats ? formats + " " : "") + "showtime") +
        about
      );
    },
    after: "Reading the showtimes…",
  };
}
