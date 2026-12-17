export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const periods = ["Morning", "Afternoon", "Evening", "Late night"];

export function periodFor(time) {
  if (time < "05:00" || time >= "22:00") return "Late night";
  if (time < "12:00") return "Morning";
  if (time < "17:00") return "Afternoon";
  return "Evening";
}

// Fandango generally labels Manhattan addresses as New York, NY.
export function areaFor(address) {
  const parts = address.split(",").map((part) => part.trim());
  if (parts.length < 3) return "";
  const city = parts.at(-2);
  if (/^new york$/i.test(city) && /^NY\b/i.test(parts.at(-1)))
    return "Manhattan";
  return city;
}

export function preferredLabels(show, { days, times, place }) {
  const labels = [];
  const day = weekdays[new Date(show.date + "T12:00:00Z").getUTCDay()];
  const time = periodFor(show.time);
  if (days.includes(day)) labels.push(day);
  if (times.includes(time)) labels.push(time);
  const query = place.trim().toLowerCase();
  if (
    query &&
    [areaFor(show.address), show.address, show.name].some((field) =>
      field.toLowerCase().includes(query),
    )
  )
    labels.push(place.trim());
  return labels;
}
