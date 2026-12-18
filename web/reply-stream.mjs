// The Worker sends one JSON object per line: parts of Claude's reply while it
// is being written, then the finished message or a problem.
const dropped = "The connection dropped. Try again.";
export async function readReply(res, onPart) {
  if (!res.headers.get("content-type")?.includes("ndjson")) return res.json();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read().catch((error) => {
      // Browsers only say "network error". Stopping on purpose stays as it is.
      throw error.name === "AbortError" ? error : Error(dropped);
    });
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const item = JSON.parse(line);
      if (typeof item.part === "string") onPart?.(item.part);
      else if (item.detail) throw Error(item.detail);
      else return item;
    }
  }
  throw Error(dropped);
}

// Read the picks and the reply so far out of unfinished show_results input.
// Nothing is returned until the picks are complete, so they can be checked
// before any words about them appear.
export function draftReply(json) {
  const start = /,\s*"reply"\s*:\s*"/.exec(json);
  if (!start) return;
  let picks;
  try {
    ({ picks } = JSON.parse(json.slice(0, start.index) + "}"));
  } catch {
    return;
  }
  if (!Array.isArray(picks)) return;
  const rest = json.slice(start.index + start[0].length);
  // Stop before the closing quote or an escape that hasn't fully arrived.
  const [text] = /^(?:[^"\\]|\\u[\da-fA-F]{4}|\\[^u])*/.exec(rest);
  try {
    return { picks, reply: JSON.parse('"' + text + '"').trimStart() };
  } catch {
    return;
  }
}
