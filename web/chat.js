import { qualityBand } from "./maps.js?v=5";
import { shortcut } from "./chat-context.mjs";
import { groupLabel, placementName } from "./grouping.mjs";
import { stepText } from "./chat-steps.mjs";
import { calm, createReveal } from "./reveal.mjs";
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
  resume,
  stop,
  today,
  working,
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
    displayed = [],
    busy,
    section;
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
  // Each message and its answer share a section at least as tall as the
  // chat. The message can then stay at the top while the answer grows below.
  function begin() {
    section = add(chat, "section", "", "turn");
    return section;
  }
  function settle(smooth) {
    chat.scrollTo({
      top: section.offsetTop - 8,
      behavior: smooth && !calm.matches ? "smooth" : "instant",
    });
  }
  function line(role, text) {
    return add(section, "div", text, "bubble " + role);
  }
  // What Claude is doing now, with each finished step listed underneath.
  function activity(text) {
    const box = add(section, "div", "", "work");
    box.innerHTML = `<button type="button" class="workHead" aria-expanded="true"><span class="spark">${icon("sparkles", 15)}</span><span class="workText" aria-live="off"></span><span class="workMore">${icon("chevron-down", 14)}</span></button><div class="workBody"><ul></ul></div>`;
    const head = box.querySelector("button"),
      label = box.querySelector(".workText"),
      list = box.querySelector("ul");
    const started = performance.now();
    const open = (value) => head.setAttribute("aria-expanded", value);
    head.onclick = () => open(head.getAttribute("aria-expanded") !== "true");
    function say(next, fade = true) {
      if (label.textContent === next) return;
      label.textContent = next;
      if (fade && !calm.matches)
        label.animate([{ opacity: 0.2 }, { opacity: 1 }], 260);
    }
    say(text, false);
    return {
      say,
      step(text) {
        const item = add(list, "li", "");
        item.innerHTML = `<span class="stepIcon">${icon("check", 13)}</span><span></span>`;
        const words = item.lastElementChild;
        words.textContent = text;
        return (text, failed) => {
          words.textContent = text;
          item.className = failed ? "failed" : "done";
        };
      },
      finish() {
        if (!list.childElementCount) return box.remove();
        const seconds = Math.max(
          1,
          Math.round((performance.now() - started) / 1000),
        );
        box.classList.add("finished");
        say("Worked for " + seconds + (seconds === 1 ? " second" : " seconds"));
        open(false);
      },
      remove: () => box.remove(),
    };
  }
  function results(search, matches) {
    displayed = matches.map((r) => r.id);
    const box = add(section, "div", "", "chatMatches");
    const films = new Set(matches.map((r) => r.movieTitle));
    for (const r of matches) {
      const b = add(box, "button", "", "chatMatch");
      add(b, "strong", r.name);
      add(b, "b", Math.round(r.score) + "%").dataset.grade =
        qualityBand(Math.round(r.score))?.name || "";
      if (films.size > 1) add(b, "span", r.movieTitle.replace(/ \(\d{4}\)$/, ""));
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
      if (formats.length) {
        const tags = add(b, "span", "", "formatBadges");
        for (const label of formats)
          add(tags, "span", label, "badge").dataset.format = label;
      }
      b.onclick = () => {
        if (!inspect(r)) {
          b.textContent = "This showing has changed. Check the latest results.";
          b.disabled = true;
        }
      };
    }
    if (search && canLoad()) {
      add(box, "button", "Check more showtimes").onclick = () => check();
      add(box, "button", "Check all remaining").onclick = () => check(true);
    }
    add(
      box,
      "button",
      matches.length ? "View all results" : "View search details",
      "link",
    ).onclick = showResults;
    [...box.children].forEach((node, i) => node.style.setProperty("--i", i));
  }
  const check = (all) =>
    all
      ? submit("Check all remaining", { all: true, changes: [] })
      : submit("Check more showtimes", { more: true });
  function init() {
    chat.replaceChildren();
    begin();
    caption();
    if (!history.length)
      line(
        "assistant",
        "Ask me about a movie, compare formats, or tell me where you’d like to sit.",
      );
    for (const [i, turn] of history.entries()) {
      if (i && turn.role === "user") begin();
      line(turn.role, turn.text);
    }
    settle();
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
      if (!busy) form.requestSubmit();
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    submit(prompt.value.trim());
  };
  // While Claude works, the send button stops it instead.
  function occupy(controller) {
    busy = controller;
    panel.toggleAttribute("data-busy", !!busy);
    clear.disabled = $("undoChat").disabled = !!busy;
    const label = busy ? "Stop" : "Send message";
    send.innerHTML = busy
      ? '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><rect width="14" height="14" rx="3" fill="currentColor"/></svg>'
      : icon("arrow-up", 20);
    send.title = label;
    send.setAttribute("aria-label", label);
  }
  send.onclick = (e) => {
    if (!busy) return;
    e.preventDefault();
    busy.cancel();
  };
  async function submit(text, direct) {
    if (!text || busy) return;
    const command =
      direct ?? shortcut(text, { suggestion: proposal, undo, more: canLoad() });
    const own = new AbortController();
    const live = AbortSignal.any([signal, own.signal]);
    occupy({
      // Keep the results of a plain map check. Anything else just stops.
      cancel: () => (command && stop()) || own.abort(),
    });
    if (!direct) {
      prompt.value = "";
      prompt.style.height = "";
    }
    $("chatExamples").hidden = true;
    const oldMatches = chat.querySelector(".chatMatches");
    const oldProposal = chat.querySelector(".chatSuggestion");
    begin();
    line("user", text);
    const work = activity(
      command ? "Checking showtimes and seat maps…" : "Thinking…",
    );
    settle(true);
    const save = (role, text) => {
      history.push({ role, text });
      if (history.length > 8) history.shift();
    };
    let timer, response, reveal;
    const watch = () => {
      timer ??= setInterval(() => {
        if (signal.aborted) return;
        const { busy, checked, total, count } = progress();
        if (busy && total)
          work.say(
            "Checked " +
              checked +
              " of " +
              total +
              " showtimes · " +
              count +
              (count === 1 ? " match" : " matches"),
            false,
          );
      }, 250);
    };
    const say = (text) => {
      if (!response) {
        clearInterval(timer);
        work.finish();
        response = line("assistant", "");
        reveal = createReveal(response);
        chat.setAttribute("aria-busy", "true");
        live.addEventListener("abort", reveal.flush, { once: true });
      }
      reveal.set(text);
    };
    try {
      let answer,
        matches = [],
        search = false;
      if (command) {
        // Quick commands repeat or undo a search without a model call.
        const exhaustive = !!command.all;
        search = true;
        watch();
        const report = command.more
          ? await more(live)
          : await apply(
              command.changes,
              live,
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
          // Checking more keeps the same search, which is already on screen.
          (command.more || command.all
            ? report.text.slice(report.text.lastIndexOf("\n") + 1)
            : report.text);
      } else {
        // Claude looks up showtimes, checks seat maps and picks the results.
        const turn = await converse({
          text,
          displayed,
          api,
          signal: live,
          history: history
            .slice(-4)
            .map((t) => ({ ...t, text: t.text.slice(0, 500) })),
          onStep(name, input) {
            const { phase, doing, done, after } = stepText(name, input, today);
            working(true);
            work.say(phase);
            const finish = work.step(doing);
            return (output, failed) => {
              finish(done(output, failed), failed);
              work.say(after);
            };
          },
          onReply: say,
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
      working(false);
      save("user", text);
      save("assistant", answer);
      say(answer);
      await reveal.end();
      if (signal.aborted) return;
      if (search || matches.length) {
        // Only the newest cards stay live. Hold this answer still while the
        // old ones above it go.
        const place = chat.scrollTop - section.offsetTop;
        oldMatches?.remove();
        chat.scrollTop = section.offsetTop + place;
      }
      oldProposal?.remove();
      if (proposal) {
        const btn = add(section, "button", proposal.text, "chatSuggestion");
        btn.onclick = () => submit(proposal.text, proposal);
      }
      if (search || matches.length) results(search, matches);
    } catch (err) {
      if (signal.aborted) return;
      // Show whatever was found before it stopped.
      resume();
      response?.remove();
      work.remove();
      line("status", own.signal.aborted ? "Stopped." : err.message);
      if (err.name === "SearchError") {
        save("user", text);
        save("assistant", err.message);
        proposal = null;
        oldProposal?.remove();
      } else if (!direct && !prompt.value) prompt.value = text;
    } finally {
      clearInterval(timer);
      working(false);
      if (!signal.aborted) {
        chat.removeAttribute("aria-busy");
        occupy(null);
        caption();
      }
    }
  }
  init();
  return {
    check,
    close() {
      controller.abort();
      panel.remove();
    },
  };
}
