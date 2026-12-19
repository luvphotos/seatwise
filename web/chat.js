import { qualityBand } from "./maps.js?v=5";
import { shortcut } from "./chat-context.mjs";
import { groupLabel, placementName } from "./grouping.mjs";
import { stepText } from "./chat-steps.mjs";
import { calm, createReveal } from "./reveal.mjs";
import { createTray } from "./filter-tray.js";
import { editNote, same } from "./ai-filters.mjs";
import { currentSearch, forgetChat, keepChat, maxTurns, pastChats } from "./chat-log.mjs";
const $ = (id) => document.getElementById(id);
const history = [];
// The saved chat that new messages go into, once there is one.
let chatId;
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
  refine,
  restore,
  choices,
  brief,
  edited,
  canLoad,
  clearAgent,
  more,
  rest,
  top,
  inspect,
  resume,
  stop,
  today,
  working,
  showResults,
}) {
  const panel = document.createElement("section");
  panel.id = "quickChat";
  panel.setAttribute("aria-label", "AI search");
  panel.innerHTML = `<div class="chatHead">
   <div class="line"><span id="chatMovie"></span><button class="link" id="undoChat" title="Undo last chat search" hidden>Undo</button><button class="link" id="pastChats" aria-expanded="false" aria-controls="chatHistory">History</button><button class="link" id="clearChat">New chat</button></div>
   </div>
   <section id="chatHistory" aria-label="Chat history" hidden></section>
   <div id="conversation" role="log" aria-live="polite"></div>
   <div class="chatFoot">
   <div id="chatExamples"></div>
   <form id="composer"><textarea rows="2" maxlength="600" required id="prompt" aria-label="Ask about movie seats" placeholder="Ask about movies or find seats…"></textarea>
   <button class="primary" id="fill" aria-label="Send message" title="Send message">${icon("arrow-up", 20)}</button></form>
   <small>Sending a message shares recent chat, filters and sample results with Claude. Past chats are saved only on this device.</small>
   </div>`;
  $("panel").append(panel);
  const tray = createTray({
    icon,
    today,
    choices,
    run: (want) => rerun(want),
  });
  panel.querySelector(".chatHead").after(tray.node);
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
  // The search before a run of edits, so one Undo takes them all back.
  let base;
  const settleTray = () => tray.show(brief(), edited() ? "Edited by you" : "");
  // Search again with the edited filters. A newer edit replaces one that is
  // still loading.
  function rerun(want) {
    if (busy) {
      busy.replace(want);
      return;
    }
    base ??= { brief: brief() };
    if (same(brief(), want) && same(base.brief, want)) {
      base = undefined;
      return settleTray();
    }
    const text = editNote(base.brief, want, today);
    return submit(text || "Update filters", { want });
  }
  function caption() {
    $("undoChat").hidden = !undo;
    $("chatMovie").textContent = (currentMovie() || "Choose a movie").replace(
      / \(\d{4}\)$/,
      "",
    );
    $("chatMovie").title = $("chatMovie").textContent;
    clear.hidden = !history.length;
    $("pastChats").hidden = !pastChats().length;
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
    box.innerHTML = `<button type="button" class="workHead" aria-expanded="true"><span class="spark">${icon("sparkles", 15)}</span><span class="workText" aria-live="off"></span><span class="workMore">${icon("chevron-down", 14)}</span></button><div class="workBody" aria-live="off"><ul></ul></div>`;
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
    const notes = new Map();
    const endNotes = () => notes.forEach(({ reveal }) => reveal.end());
    return {
      say,
      // Claude's own words about what it is doing. These stay in the chat when
      // the steps under them fold away.
      note(key, text) {
        let item = notes.get(key);
        if (!text) {
          item?.node.remove();
          return;
        }
        if (!item) {
          const node = add(list, "li", "", "note");
          item = { node, reveal: createReveal(add(node, "div", "")) };
          notes.set(key, item);
        }
        item.reveal.set(text);
      },
      step(text) {
        const item = add(list, "li", "");
        item.innerHTML = `<div><span class="stepIcon">${icon("check", 13)}</span><span></span></div>`;
        const words = item.querySelector(".stepIcon + span");
        words.textContent = text;
        return (text, failed) => {
          words.textContent = text;
          item.className = failed ? "failed" : "done";
        };
      },
      finish() {
        endNotes();
        if (!list.childElementCount) return box.remove();
        const seconds = Math.max(
          1,
          Math.round((performance.now() - started) / 1000),
        );
        box.classList.add("finished");
        say("Worked for " + seconds + (seconds === 1 ? " second" : " seconds"));
        open(false);
      },
      remove() {
        endNotes();
        box.remove();
      },
    };
  }
  // After an answer, keep going through the showtimes its filters cover. The
  // chat stays free, and a new message takes over.
  let sweep, resweep;
  async function finish(box, buttons) {
    const own = (sweep = new AbortController());
    const note = document.createElement("div");
    note.className = "sweep";
    note.innerHTML = `<span role="status"></span><button type="button" class="link">Stop</button>`;
    buttons[0].before(note);
    const label = note.firstElementChild;
    for (const b of buttons) b.hidden = true;
    note.lastElementChild.onclick = () => own.abort();
    const tell = (done) => {
      const { checked, total, count, others } = progress();
      label.textContent =
        (done ? "Checked " + (checked < total ? checked + " of " : "all ") + total : "Checking the rest: " + checked + " of " + total) +
        " showtimes · " +
        count +
        (count === 1 ? " match" : " matches") +
        (others ? " · " + others + " with other seats" : "");
    };
    tell();
    // Read out the result, not every step.
    label.setAttribute("aria-live", "off");
    const timer = setInterval(tell, 400);
    try {
      const { stopped } = await rest(AbortSignal.any([signal, own.signal]));
      if (stopped) throw Error("Stopped");
      clearInterval(timer);
      label.removeAttribute("aria-live");
      tell(true);
      note.lastElementChild.remove();
      if (canLoad()) for (const b of buttons) b.hidden = false;
    } catch {
      note.remove();
      for (const b of buttons) b.hidden = false;
    } finally {
      clearInterval(timer);
      if (sweep === own) sweep = undefined;
    }
  }
  function results(search, matches, all) {
    displayed = matches.map((r) => r.id);
    const box = add(section, "div", "", "chatMatches");
    const films = new Set(matches.map((r) => r.movieTitle));
    const shown = 5;
    for (const [i, r] of matches.entries()) {
      const b = add(box, "button", "", "chatMatch");
      b.hidden = i >= shown;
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
    if (matches.length > shown) {
      const more = add(box, "button", "Show " + (matches.length - shown) + " more picks");
      more.onclick = () => {
        for (const b of box.querySelectorAll(".chatMatch")) b.hidden = false;
        more.remove();
      };
    }
    if (search && canLoad()) {
      const some = add(box, "button", "Check more showtimes"),
        every = add(box, "button", "Check all remaining");
      some.onclick = () => check();
      every.onclick = () => check(true);
      if (all) {
        resweep = () => finish(box, [some, every]);
        resweep();
      }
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
  // Leave the open chat, which is already saved, and show another or none.
  function open(saved) {
    sweep?.abort();
    tray.drop();
    clearAgent();
    history.length = 0;
    if (saved) history.push(...saved.turns);
    chatId = saved?.id;
    undo = proposal = undefined;
    displayed = [];
    base = undefined;
    prompt.value = "";
    listChats(false);
    init();
    settleTray();
    const want = currentSearch(saved?.brief, today);
    if (want) {
      const again = add(section, "button", "Show these results again", "chatSuggestion");
      again.onclick = () => {
        again.remove();
        submit("Show these results again", { reopen: want });
      };
      settle();
    }
  }
  clear.onclick = () => open();
  function listChats(visible) {
    const box = $("chatHistory");
    box.hidden = !visible;
    panel.toggleAttribute("data-history", visible);
    $("pastChats").setAttribute("aria-expanded", visible);
    $("pastChats").textContent = visible ? "Back to chat" : "History";
    box.replaceChildren();
    if (!visible) return;
    const chats = pastChats();
    for (const saved of chats) {
      const row = add(box, "div", "", "pastChat");
      const title = saved.turns.find((t) => t.role === "user")?.text ?? "Chat";
      const main = add(row, "button", "", "pastChatOpen");
      if (saved.id === chatId) main.setAttribute("aria-current", "true");
      add(main, "strong", title);
      add(
        main,
        "span",
        (saved.movie ? saved.movie + " · " : "") +
          new Date(saved.at).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }),
      );
      main.onclick = () => (saved.id === chatId ? listChats(false) : open(saved));
      const remove = add(row, "button", "", "pastChatDelete");
      remove.innerHTML = icon("x", 15);
      remove.title = "Delete chat";
      remove.setAttribute("aria-label", "Delete chat: " + title);
      remove.onclick = () => forget(saved.id);
    }
    if (chats.length > 1) {
      const all = add(box, "button", "Delete all chats", "link");
      all.onclick = () => {
        if (all.dataset.sure) return forget();
        all.dataset.sure = "true";
        all.textContent = "Tap again to delete all " + chats.length + " chats";
      };
    }
  }
  function forget(id) {
    forgetChat(id);
    if (!id || id === chatId) open();
    listChats(pastChats().length > 0);
    caption();
  }
  $("pastChats").onclick = () => listChats($("chatHistory").hidden);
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
    // Finish an edit that is still waiting, so Claude sees it.
    if (tray.waiting) await tray.flush();
    submit(prompt.value.trim());
  };
  // While Claude works, the send button stops it instead.
  function occupy(controller) {
    busy = controller;
    panel.toggleAttribute("data-busy", !!busy);
    clear.disabled = $("undoChat").disabled = $("pastChats").disabled = !!busy;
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
    // A question leaves the results alone, so pick the check up again after it.
    const unfinished = sweep && resweep;
    sweep?.abort();
    const command =
      direct ?? shortcut(text, { suggestion: proposal, undo, more: canLoad() });
    const own = new AbortController();
    const live = AbortSignal.any([signal, own.signal]);
    let newer;
    occupy({
      replace(want) {
        newer = want;
        own.abort();
      },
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
    line("user" + (command?.want ? " edit" : ""), text);
    const work = activity(
      command ? "Checking showtimes and seat maps…" : "Thinking…",
    );
    if (command) tray.searching(true);
    else tray.work(true, false);
    settle(true);
    const save = (role, text) => {
      history.push({ role, text });
      if (history.length > maxTurns) history.shift();
      if (role === "user") return;
      chatId ??= crypto.randomUUID();
      keepChat({
        id: chatId,
        at: Date.now(),
        // A plain question has no search, so no movie either.
        movie: ((brief() && currentMovie()) || "").replace(/ \(\d{4}\)$/, ""),
        turns: history,
        brief: brief(),
      });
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
          : command.undo
            ? await restore(undo, live)
            : command.reopen
              ? await restore({ brief: command.reopen }, live).catch((err) => {
                  throw /^No showtimes fit/.test(err.message)
                    ? Error("Those showtimes aren’t listed anymore. Ask for something new.")
                    : err;
                })
            : command.want
              ? await refine(command.want, live)
              : await apply(command.changes, live, exhaustive);
        if (signal.aborted) return;
        live.throwIfAborted();
        if (command.undo) undo = null;
        else if (command.want) undo = base;
        else if (report.previous) undo = report.previous;
        base = undefined;
        proposal = null;
        if (report.matches === false) search = false;
        else matches = top();
        // The filters above already say what was searched.
        const counts = report.text.slice(report.text.lastIndexOf("\n") + 1);
        answer = command.undo && search ? "Restored your last search. " + counts : counts;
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
            tray.work(true);
            work.say(phase);
            const finish = work.step(doing);
            return (output, failed) => {
              finish(done(output, failed), failed);
              work.say(after);
            };
          },
          onReply: say,
          onNote: (key, text) => work.note(key, text),
          onBrief: (want) => tray.show(want),
        });
        if (signal.aborted) return;
        tray.work(false);
        settleTray();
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
      if (search || matches.length)
        results(search, matches, !command || !!command.want || !!command.reopen);
      else if (unfinished && canLoad()) unfinished();
    } catch (err) {
      if (signal.aborted) return;
      if (newer) return section.remove();
      // Show whatever was found before it stopped.
      resume();
      response?.remove();
      work.remove();
      if (base && !same(base.brief, brief())) undo = base;
      base = undefined;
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
        tray.work(false);
        tray.searching(false);
        if (newer) {
          chat.querySelector(".turn:last-child") ?? begin();
          section = chat.querySelector(".turn:last-child");
          rerun(newer);
        } else if (!tray.waiting) settleTray();
      }
    }
  }
  init();
  settleTray();
  let place = 0;
  return {
    check,
    // Keep an idle chat as it is while the manual filters are open.
    hide() {
      if (busy) return false;
      sweep?.abort();
      settleTray();
      place = chat.scrollTop;
      panel.hidden = true;
      return true;
    },
    show() {
      panel.hidden = false;
      chat.scrollTop = place;
      prompt.focus({ preventScroll: true });
    },
    close() {
      controller.abort();
      tray.drop();
      panel.remove();
    },
  };
}
