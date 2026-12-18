// Shows text a few words at a time. It speeds up when more is waiting, so it
// never falls far behind what has arrived.
export const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");

export function createReveal(node) {
  let text = "",
    shown = 0,
    ended = false,
    timer,
    settle;
  const finished = new Promise((resolve) => (settle = resolve));
  function add(end) {
    if (end <= shown) return;
    const words = document.createElement("span");
    words.className = "words";
    words.textContent = text.slice(shown, end);
    node.append(words);
    shown = end;
  }
  function tick() {
    if (calm?.matches || document.hidden) {
      // Nobody is watching it move, so don't hold the results back.
      if (ended) add(text.length);
    } else {
      const aim = shown + Math.max(4, Math.ceil((text.length - shown) / 9));
      const space = text.slice(aim).search(/\s/);
      // The last word may still be arriving.
      if (space >= 0) add(aim + space + 1);
      else add(ended ? text.length : text.lastIndexOf(" ") + 1);
    }
    if (ended && shown >= text.length) {
      clearInterval(timer);
      timer = null;
      settle();
    }
  }
  return {
    set(next) {
      if (!next.startsWith(text.slice(0, shown))) {
        node.replaceChildren();
        shown = 0;
      }
      text = next;
      timer ??= setInterval(tick, 40);
    },
    end() {
      ended = true;
      timer ??= setInterval(tick, 40);
      return finished;
    },
    flush() {
      add(text.length);
    },
  };
}
