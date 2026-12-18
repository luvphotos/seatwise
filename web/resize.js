import { save, stored } from "./settings.mjs";

// Drag the line beside the chat to make it wider or narrower. Arrow keys
// work too, and a double click goes back to the normal width.
export function sizeChat(shell, handle, changed) {
  const normal = 293,
    least = 270;
  const most = () => Math.max(least, Math.min(720, Math.round(innerWidth * 0.55)));
  let width = Number(stored("chatWidth", normal)) || normal;
  function apply() {
    const now = Math.round(Math.max(least, Math.min(most(), width)));
    shell.style.setProperty("--chat", now + "px");
    handle.setAttribute("aria-valuemin", least);
    handle.setAttribute("aria-valuemax", most());
    handle.setAttribute("aria-valuenow", now);
    return now;
  }
  function set(next) {
    width = next;
    width = apply();
    save("chatWidth", width);
    changed();
  }
  handle.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(e.pointerId);
    const from = apply() - e.clientX;
    document.body.classList.add("sizing");
    handle.onpointermove = (e) => {
      width = from + e.clientX;
      apply();
    };
    handle.onlostpointercapture = () => {
      handle.onpointermove = handle.onlostpointercapture = null;
      document.body.classList.remove("sizing");
      set(width);
    };
  };
  handle.ondblclick = () => set(normal);
  handle.onkeydown = (e) => {
    const step = e.shiftKey ? 64 : 16;
    const next = {
      ArrowLeft: apply() - step,
      ArrowRight: apply() + step,
      Home: least,
      End: most(),
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    set(next);
  };
  addEventListener("resize", apply);
  apply();
}
