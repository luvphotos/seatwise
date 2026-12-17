export const popular = [
  "Infinity Vision",
  "IMAX",
  "Dolby Cinema",
  "4DX",
  "ScreenX",
];

export function formatOptions(show) {
  const tags = new Set(show.formats ?? [show.format]);
  for (const label of tags) {
    if (/^IMAX\b/i.test(label)) tags.add("IMAX");
    if (/\b70mm\b/i.test(label)) tags.add("70mm");
    if (/\b3D\b/i.test(label)) tags.add("3D");
    if (/\bLaser\b/i.test(label)) tags.add("Laser projection");
  }
  return [...tags];
}

export function matchesFormats(show, selected) {
  return (
    !selected.length ||
    formatOptions(show).some((tag) => selected.includes(tag))
  );
}

export function formatGroups(shows) {
  const labels = new Set(shows.flatMap(formatOptions));
  return [
    ["Popular", popular.filter((tag) => labels.has(tag))],
    [
      "Other formats",
      [...labels].filter((tag) => !popular.includes(tag)).sort(),
    ],
  ].filter(([, tags]) => tags.length);
}
