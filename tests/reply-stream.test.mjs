import test from "node:test";
import assert from "node:assert/strict";
import { draftReply, readReply } from "../web/reply-stream.mjs";
import { span, stepText } from "../web/chat-steps.mjs";
import { runTurn } from "../web/claude-agent.mjs";

const stream = (...chunks) =>
  new Response(
    new ReadableStream({
      start(c) {
        for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
        c.close();
      },
    }),
    { headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } },
  );

test("lines split across chunks still arrive whole", async () => {
  const parts = [];
  const message = await readReply(
    stream('{"part":"a"}\n{"pa', 'rt":"b"}\n', '{"content":[],"stop_reason":"end_turn"}\n'),
    (part) => parts.push(part),
  );
  assert.deepEqual(parts, ["a", "b"]);
  assert.equal(message.stop_reason, "end_turn");
  await assert.rejects(readReply(stream('{"detail":"Busy.","code":"busy"}\n')), /Busy\./);
  await assert.rejects(readReply(stream('{"part":"a"}\n')), /connection dropped/);
  const broken = (error) =>
    new Response(new ReadableStream({ start: (c) => c.error(error) }), {
      headers: { "Content-Type": "application/x-ndjson" },
    });
  await assert.rejects(readReply(broken(TypeError("network error"))), /connection dropped/);
  await assert.rejects(readReply(broken(new DOMException("Stopped", "AbortError"))), { name: "AbortError" });
  // A Worker from before streaming answers with plain JSON.
  assert.deepEqual(await readReply(Response.json({ content: [1] })), { content: [1] });
});

test("an unfinished reply reads cleanly at every cut", () => {
  const input = { picks: ["s1: E7, E6"], reply: 'The “best” \\ "bet"\nis 7 PM \u2014 go 🎬.' };
  const escaped = JSON.stringify(input).replace("—", "\\u2014");
  for (const json of [JSON.stringify(input), escaped]) {
    let last = "";
    for (let i = 0; i <= json.length; i++) {
      const draft = draftReply(json.slice(0, i));
      if (!draft) continue;
      assert.deepEqual(draft.picks, input.picks);
      assert.ok(input.reply.startsWith(draft.reply.replace(/[\ud800-\udbff]$/, "")), draft.reply);
      assert.ok(draft.reply.length >= last.length);
      last = draft.reply;
    }
    assert.equal(last, input.reply);
  }
  assert.equal(draftReply('{"reply":"Before the picks'), undefined);
});

test("a reply is shown early only when its picks hold up", async () => {
  const replies = [
    { picks: ["bad"], reply: "Wrong seats." },
    { picks: ["good"], reply: "Right seats." },
  ];
  const shown = [];
  const turn = await runTurn({
    opening: "go",
    tools: {},
    onReply: (text) => shown.push(text),
    verify(picks) {
      if (picks[0] === "bad") throw Error("Taken.");
    },
    async request(body, signal, onPart) {
      const input = replies.shift();
      for (const part of JSON.stringify(input).match(/.{1,9}/gs)) onPart(part);
      return { content: [{ type: "tool_use", id: "t" + replies.length, name: "show_results", input }] };
    },
  });
  assert.equal(turn.reply, "Right seats.");
  assert.equal(shown.at(-1), "Right seats.");
  assert.ok(shown.length > 1);
  assert.ok(shown.every((text) => "Right seats.".startsWith(text)));
});

test("steps describe the real lookups in plain words", () => {
  const today = "2026-12-18";
  assert.equal(span(today, today, today), "today");
  assert.equal(span("2026-12-19", "2026-12-19", today), "Sat, Dec 19");
  assert.equal(span("2026-12-19", "2026-12-20", today), "Dec 19–20");
  assert.equal(span("2026-12-30", "2027-01-02", today), "Dec 30–Jan 2");
  const find = stepText(
    "find_showtimes",
    { movie: "Dune: Part Three (2026)", formats: ["Dolby Cinema"], start: "2026-12-19", end: "2026-12-20" },
    today,
  );
  assert.equal(find.doing, "Looking up Dolby Cinema showtimes for Dune: Part Three, Dec 19–20");
  assert.equal(find.done("x\nShowtimes 1–24 of 24.\n"), "Found 24 Dolby Cinema showtimes for Dune: Part Three, Dec 19–20");
  assert.equal(find.done("x\nNone of the 90 showtimes fit every requirement."), "No Dolby Cinema showtimes for Dune: Part Three, Dec 19–20");
  assert.match(find.done("Bad ZIP", true), /^Couldn’t search/);
  const check = stepText("check_seats", { showtimes: ["s1", "s2", "s2"] }, today);
  assert.equal(check.doing, "Checking 2 seat maps");
  assert.equal(check.done(""), "Checked 2 seat maps");
});
