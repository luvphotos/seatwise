import { shortcut } from "./chat-context.mjs";
import { groupLabel, placementName } from "./grouping.mjs";
const $ = (id) => document.getElementById(id);
const history = [];
const examples = [
  "4 center seats, no 3D",
  "Two in the center, three anywhere",
  "Compare my best options",
];
function add(parent, tag, text, style) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (style) node.className = style;
  parent.append(node);
  return node;
}
export function openChat({
  icon,
  api,
  converse,
  currentMovie,
  progress,
  apply,
  canLoad,
  clearAgent,
  more,
  top,
  inspect,
  showResults,
  back,
}) {
  const panel = document.createElement("section");
  panel.id = "quickChat";
  panel.innerHTML = `<div class="chatHead">
   <div class="line"><h2>Quick search</h2><button class="link" id="chatBack">${icon("sliders-horizontal", 15)} Filters</button>
    <button class="icon mobile" aria-label="Close chat" id="chatClose">${icon("x", 20)}</button></div>
   <div class="line"><span id="chatMovie"></span><button class="link" id="undoChat" title="Undo last chat search" hidden>Undo</button><button class="link" id="clearChat">Clear chat</button></div>
   </div>
   <div id="conversation" role="log" aria-live="polite"></div>
   <div class="chatFoot">
   <div id="chatExamples"></div>
   <form id="composer"><textarea rows="2" maxlength="600" required id="prompt" aria-label="Ask about movie seats" placeholder="Ask about movies or find seats…"></textarea>
   <button class="primary" id="fill" aria-label="Send message" title="Send message">${icon("arrow-up", 20)}</button></form>
   <small>Sending a message shares recent chat, filters and sample results with Claude. Your manual search stays separate.</small>
   </div>`;
  $("panel").append(panel);
  const chat = $("conversation"),
    prompt = $("prompt"),
    send = $("fill"),
    clear = $("clearChat"),
    form = $("composer");
  let undo,
    proposal,
    displayed = [];
  const controller = new AbortController(),
    signal = controller.signal;
  $("chatBack").onclick = back;
  $("chatClose").onclick = showResults;
  function caption() {
    $("undoChat").hidden = !undo;
    $("chatMovie").textContent = (currentMovie() || "Choose a movie").replace(
      / \(\d{4}\)$/,
      "",
    );
    $("chatMovie").title = $("chatMovie").textContent;
    clear.hidden = !history.length;
    $("chatExamples").hidden = history.length > 0;
  }
  function line(role, text) {
    const entry = add(chat, "div", text, "bubble " + role);
    chat.scrollTop = chat.scrollHeight;
    return entry;
  }
  function results(search, matches) {
    displayed = matches.map((r) => r.id);
    const box = add(chat, "div", "", "chatMatches");
    for (const r of matches) {
      const b = add(box, "button", "", "chatMatch");
      add(b, "strong", r.name);
      add(b, "b", Math.round(r.score) + "%");
      add(
        b,
        "span",
        new Date(r.date + "T12:00:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }) +
          " · " +
          r.displayTime +
          " · " +
          Math.round(r.busy) +
          "% unavailable",
      );
      add(b, "span", groupLabel(r) + (r.split ? " · " + placementName(r) : ""));
      const formats = (r.formats || [r.format]).filter(Boolean);
      if (formats.length) add(b, "span", formats.join(" · "), "chatFormat");
      b.onclick = () => {
        if (!inspect(r)) {
          b.textContent = "This showing has changed. Check the latest results.";
          b.disabled = true;
        }
      };
    }
    if (search && canLoad()) {
      add(box, "button", "Check more showtimes").onclick = () =>
        submit("Check more showtimes", { more: true });
      add(box, "button", "Check all remaining").onclick = () =>
        submit("Check all remaining", { all: true, changes: [] });
    }
    add(
      box,
      "button",
      matches.length ? "View all results" : "View search details",
      "link",
    ).onclick = showResults;
    chat.scrollTop = chat.scrollHeight;
  }
  function init() {
    chat.replaceChildren();
    caption();
    if (!history.length)
      line(
        "assistant",
        "Ask me about a movie, compare formats, or tell me where you’d like to sit.",
      );
    for (const turn of history) line(turn.role, turn.text);
    prompt.focus({ preventScroll: true });
  }
  $("undoChat").onclick = () => submit("Undo last change", { undo: true });
  clear.onclick = () => {
    clearAgent();
    history.length = 0;
    undo = proposal = undefined;
    displayed = [];
    prompt.value = "";
    init();
  };
  for (const example of examples)
    add($("chatExamples"), "button", example).onclick = () => {
      prompt.value = example;
      prompt.focus();
    };
  prompt.oninput = () => {
    prompt.style.height = "auto";
    prompt.style.height = Math.min(prompt.scrollHeight + 4, 144) + "px";
  };
  prompt.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!send.disabled) form.requestSubmit();
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    submit(prompt.value.trim());
  };
  async function submit(text, direct) {
    if (!text || send.disabled) return;
    const command =
      direct ?? shortcut(text, { suggestion: proposal, undo, more: canLoad() });
    send.disabled = clear.disabled = $("undoChat").disabled = true;
    if (!direct) {
      prompt.value = "";
      prompt.style.height = "";
    }
    $("chatExamples").hidden = true;
    const oldMatches = chat.querySelector(".chatMatches");
    const oldProposal = chat.querySelector(".chatSuggestion");
    line("user", text);
    const status = line(
      "status",
      command ? "Checking seat maps…" : "Reading your request…",
    );
    const save = (role, text) => {
      history.push({ role, text });
      if (history.length > 8) history.shift();
    };
    let timer, response;
    const watch = () => {
      timer ??= setInterval(() => {
        if (signal.aborted) return;
        const { busy, checked, total, count } = progress();
        if (busy && total)
          status.textContent =
            "Checked " +
            checked +
            " of " +
            total +
            " showtimes · " +
            count +
            (count === 1 ? " match" : " matches");
      }, 250);
    };
    try {
      let answer,
        matches = [],
        search = false;
      if (command) {
        // Quick commands repeat or undo a search without a model call.
        const exhaustive = !!command.all;
        search = true;
        status.textContent = "Checking showtimes and seat maps…";
        watch();
        const report = command.more
          ? await more(signal)
          : await apply(
              command.changes,
              signal,
              command.undo ? undo : null,
              exhaustive,
            );
        if (signal.aborted) return;
        if (command.undo) undo = null;
        else if (report.previous) undo = report.previous;
        proposal = null;
        matches = top();
        answer =
          (command.undo ? "Restored your previous chat search.\n" : "") +
          report.text;
      } else {
        // Claude looks up showtimes, checks seat maps and picks the results.
        const turn = await converse({
          text,
          displayed,
          api,
          signal,
          history: history
            .slice(-4)
            .map((t) => ({ ...t, text: t.text.slice(0, 500) })),
          onStep(name, input) {
            if (name === "find_showtimes")
              status.textContent = "Looking up showtimes…";
            if (name === "check_seats") {
              const n = input.showtimes?.length ?? 0;
              status.textContent =
                "Checking " + n + (n === 1 ? " seat map…" : " seat maps…");
              watch();
            }
          },
        });
        if (signal.aborted) return;
        search = turn.searched;
        if (turn.previous) undo = turn.previous;
        proposal = null;
        matches = turn.matches;
        if (turn.exhausted && search && !matches.length) matches = top();
        answer =
          turn.reply ||
          (search
            ? turn.report + "\nHere are the best checked options so far."
            : "I couldn’t work that out. Try rephrasing, or use the filters.");
      }
      const conversation = !search && !matches.length;
      status.remove();
      if (!conversation) oldMatches?.remove();
      oldProposal?.remove();
      save("user", text);
      save("assistant", answer);
      response = line("assistant", answer);
      if (proposal) {
        const btn = add(chat, "button", proposal.text, "chatSuggestion");
        btn.onclick = () => submit(proposal.text, proposal);
      }
      if (search || matches.length) results(search, matches);
    } catch (err) {
      if (signal.aborted) return;
      status.textContent = err.message;
      if (err.name === "SearchError") {
        save("user", text);
        save("assistant", err.message);
        proposal = null;
        oldProposal?.remove();
      } else if (!direct && !prompt.value) prompt.value = text;
      chat.scrollTop = chat.scrollHeight;
    } finally {
      clearInterval(timer);
      if (!signal.aborted) {
        send.disabled = clear.disabled = $("undoChat").disabled = false;
        caption();
        // Measure after the controls and cards are visible. Show the full reply
        // when possible and keep its first line visible for a long comparison.
        chat.scrollTop = response
          ? chat.scrollTop +
            response.getBoundingClientRect().top -
            chat.getBoundingClientRect().top -
            12
          : chat.scrollHeight;
      }
    }
  }
  init();
  return () => {
    controller.abort();
    panel.remove();
  };
}
