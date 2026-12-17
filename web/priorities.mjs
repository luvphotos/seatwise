import { formatOptions } from "./formats.mjs";

export function inWindow(time, start, end) {
  return (!start || time >= start) && (!end || time <= end);
}

export function preferredLabels(show, { date, start, end, formats }) {
  const labels = [];
  if (date && show.date === date) {
    labels.push(
      new Date(date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    );
  }
  if ((start || end) && inWindow(show.time, start, end))
    labels.push("Preferred time");
  // All preferred formats together get one vote, even on a multi-label show.
  const format = formatOptions(show).find((tag) => formats.includes(tag));
  if (format) labels.push(format);
  return labels;
}
