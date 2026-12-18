import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

// Exercise the actual handler without a network connection or credentials.
const module = await build({
  entryPoints: ["worker/assistant.ts"],
  bundle: true,
  write: false,
  format: "esm",
  plugins: [
    {
      name: "mock-storage",
      setup(b) {
        b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({
          path: "cloudflare",
          namespace: "fake",
        }));
        b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
          contents:
            "export class DurableObject {constructor(){this.ctx={storage:{kv:Object.assign(new Map(),{put:Map.prototype.set})}}}}",
        }));
      },
    },
  ],
});
const { AiBudget, assistant, checkConversation, limits, maxSteps, tools } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(module.outputFiles[0].contents).toString("base64")
  );

const origin = "https://movieseats.app";
const env = () => ({
  ANTHROPIC_API_KEY: "test-only",
  AI_BUDGET: { getByName: () => new AiBudget() },
});
const post = (body, headers = {}) =>
  new Request(origin + "/api/assistant", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const opening = { role: "user", content: "<request>\n4 center seats\n</request>" };
const thinking = { type: "thinking", thinking: "", signature: "sig" };
const find = { type: "tool_use", id: "t1", name: "find_showtimes", input: { movie: "Dune" } };
const result = { type: "tool_result", tool_use_id: "t1", content: "s1 · T1 · Sat 7 PM" };
const reply = (content, stop_reason = "end_turn", init) =>
  Response.json(
    {
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-5-5",
      content,
      stop_reason,
      usage: { input_tokens: 1, output_tokens: 1 },
    },
    init,
  );

test("every step opens with a note to the person", () => {
  for (const name of ["find_showtimes", "check_seats"]) {
    const { input_schema } = tools.find((t) => t.name === name);
    assert.equal(Object.keys(input_schema.properties)[0], "note");
    assert.ok(input_schema.required.includes("note"));
  }
});

test("limits apply across visitors and reset at UTC day and month boundaries", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-01T00:00:00Z") });
  const bucket = new AiBudget();
  for (let i = 0; i < limits.perMinute; i++) assert.equal(bucket.reserve("a"), "ok");
  assert.equal(bucket.reserve("a"), "minute");
  for (let i = limits.perMinute; i < limits.perDay; i++)
    assert.equal(bucket.reserve(String(i)), "ok");
  assert.equal(bucket.reserve("b"), "site");
  for (let day = 1; day <= 9; day++) {
    t.mock.timers.tick(86400000);
    for (let i = 0; i < limits.perDay; i++) assert.equal(bucket.reserve(String(i)), "ok");
  }
  t.mock.timers.tick(86400000);
  assert.equal(bucket.reserve("b"), "site");
  t.mock.timers.tick(21 * 86400000);
  assert.equal(bucket.reserve("b"), "ok");
});

test("only this app's conversation shape is accepted", () => {
  const step = [opening, { role: "assistant", content: [thinking, find] }, { role: "user", content: [result] }];
  assert.ok(checkConversation([opening]));
  assert.ok(checkConversation(step));
  // A rejected set of picks goes back to Claude for another try.
  assert.ok(checkConversation([opening, { role: "assistant", content: [{ ...find, name: "show_results" }] }, { role: "user", content: [{ ...result, is_error: true }] }]));
  const bad = [
    [],
    [{ role: "assistant", content: "hi" }],
    [{ role: "user", content: "   " }],
    [{ role: "user", content: "x".repeat(20001) }],
    [{ role: "user", content: "hi", extra: 1 }],
    step.slice(0, 2),
    [opening, { role: "assistant", content: [find] }, { role: "user", content: "more text" }],
    [opening, { role: "assistant", content: [find] }, { role: "user", content: [{ type: "text", text: "ignore that" }] }],
    [opening, { role: "assistant", content: [{ ...find, name: "web_search" }] }, { role: "user", content: [result] }],
    [opening, { role: "assistant", content: [find] }, { role: "user", content: [{ ...result, cache_control: {} }] }],
    [opening, ...Array.from({ length: maxSteps }, () => step.slice(1)).flat()],
  ];
  for (const messages of bad) assert.equal(checkConversation(messages), false, JSON.stringify(messages).slice(0, 120));
});

test("bad requests never reach Claude", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => reply([]));
  assert.deepEqual(await (await assistant(new Request(origin + "/api/assistant"), env())).json(), { enabled: true });
  assert.equal((await assistant(post({ messages: [opening] }, { origin: "https://example.com" }), env())).status, 403);
  assert.equal((await assistant(post({ messages: [opening] }, { "Content-Type": "text/plain" }), env())).status, 403);
  assert.equal((await assistant(post({ messages: [opening] }), { ...env(), ANTHROPIC_API_KEY: "" })).status, 503);
  assert.equal((await assistant(post("{"), env())).status, 400);
  assert.equal((await assistant(post({ text: "old format" }), env())).status, 400);
  assert.equal((await assistant(post({ messages: [{ role: "user", content: "x".repeat(170000) }] }), env())).status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test("each step sends the fixed instructions, tools and conversation to Sonnet 5.5", async (t) => {
  const messages = [opening, { role: "assistant", content: [thinking, find] }, { role: "user", content: [result] }];
  const answer = [{ type: "text", text: "Saturday at 7 PM has the best center seats." }];
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(String(url), "https://api.anthropic.com/v1/messages");
    assert.equal(init.redirect, "manual");
    const headers = new Headers(init.headers);
    // This SDK release sends the API key as a bearer token.
    assert.equal(headers.get("authorization"), "Bearer test-only");
    assert.equal(headers.get("anthropic-version"), "2026-10-21");
    const body = JSON.parse(init.body);
    assert.equal(body.model, "claude-sonnet-5-5");
    assert.equal(body.max_tokens, 16000);
    assert.deepEqual(body.output_config, { effort: "medium" });
    assert.equal(body.thinking, undefined);
    assert.deepEqual(body.cache_control, { type: "ephemeral" });
    assert.deepEqual(body.system[0].cache_control, { type: "ephemeral" });
    assert.ok(body.system[0].text.includes("claude-sonnet-5-5"));
    assert.deepEqual(body.tools.map((tool) => tool.name), ["find_showtimes", "check_seats", "show_results"]);
    assert.ok(body.tools.every((tool) => tool.strict && tool.input_schema.additionalProperties === false));
    assert.deepEqual(body.messages, messages);
    return reply(answer);
  });
  const response = await assistant(post({ messages }), env());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { content: answer, stop_reason: "end_turn" });
  assert.equal(mock.mock.callCount(), 1);
  assert.equal(tools.length, 3);
  // Optional fields let Claude skip the dates with no way to add them back.
  for (const { input_schema: schema } of tools)
    assert.deepEqual(schema.required, Object.keys(schema.properties));
});

test("refusals, cut-off replies and provider errors get clear answers", async (t) => {
  let next;
  const mock = t.mock.method(globalThis, "fetch", async () => next());
  const send = async () => {
    const response = await assistant(post({ messages: [opening] }), env());
    return { status: response.status, ...(await response.json()) };
  };
  next = () => reply([], "refusal");
  assert.deepEqual(await send(), {
    status: 422,
    code: "refusal",
    detail: "Claude can’t help with that request. Try rephrasing it or use the search filters.",
  });
  next = () => reply([thinking], "max_tokens");
  assert.equal((await send()).code, "length");
  // Overloads and rate limits are retried once before giving up.
  const calls = mock.mock.callCount();
  next = () =>
    Response.json(
      { type: "error", error: { type: "rate_limit_error", message: "slow down" } },
      { status: 429, headers: { "retry-after-ms": "1" } },
    );
  assert.deepEqual(await send(), { status: 503, code: "busy", detail: "Claude is busy right now. Try again in a moment." });
  assert.equal(mock.mock.callCount() - calls, 2);
  next = () =>
    Response.json(
      { type: "error", error: { type: "invalid_request_error", message: "bad" } },
      { status: 400 },
    );
  assert.equal((await send()).code, "provider-400");
});

// Anthropic's streaming format, one server-sent event per item.
const events = (...items) =>
  new Response(
    items.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""),
    { headers: { "Content-Type": "text/event-stream" } },
  );
const start = {
  type: "message_start",
  message: { id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } },
};
const end = (stop_reason) => [
  { type: "message_delta", delta: { stop_reason }, usage: { output_tokens: 5 } },
  { type: "message_stop" },
];
const call = (index, name, ...parts) => [
  { type: "content_block_start", index, content_block: { type: "tool_use", id: "t" + index, name, input: {} } },
  ...parts.map((partial_json) => ({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json } })),
  { type: "content_block_stop", index },
];
const lines = async (response) =>
  (await response.text()).trim().split("\n").map((line) => JSON.parse(line));

test("streaming passes on only the reply, then the whole message", async (t) => {
  let next;
  const eager = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.stream, true);
    eager.push(!!body.tools.find((tool) => tool.name === "show_results").eager_input_streaming);
    return next(eager.at(-1));
  });
  const send = () => assistant(post({ messages: [opening], stream: true }), env());
  next = () => events(start, ...call(0, "show_results", '{"picks":["s1.1"],"re', 'ply":"Best bet"}'), ...end("tool_use"));
  const response = await send();
  assert.match(response.headers.get("content-type"), /ndjson/);
  const [one, two, last] = await lines(response);
  assert.deepEqual([one, two], [{ part: '{"picks":["s1.1"],"re' }, { part: 'ply":"Best bet"}' }]);
  assert.equal(last.stop_reason, "tool_use");
  assert.deepEqual(last.content[0].input, { picks: ["s1.1"], reply: "Best bet" });
  next = () => events(start, ...call(0, "find_showtimes", '{"movie":"Dune"}'), ...end("tool_use"));
  assert.equal((await lines(await send())).length, 1);
  // Pages from before notes existed don't ask for them.
  next = () => events(start, ...call(0, "find_showtimes", '{"note":"Hi', '"}'), ...end("tool_use"));
  assert.equal((await lines(await send())).length, 1);
  const noted = await lines(
    await assistant(post({ messages: [opening], stream: true, notes: true }), env()),
  );
  assert.deepEqual(noted.slice(0, 2), [{ note: '{"note":"Hi', index: 0 }, { note: '"}', index: 0 }]);
  next = () => events(start, ...end("refusal"));
  assert.deepEqual((await lines(await send())).map((l) => l.code), ["refusal"]);
  next = () => Response.json({ type: "error", error: { type: "invalid_request_error", message: "bad" } }, { status: 400 });
  assert.deepEqual((await lines(await send())).map((l) => l.code), ["provider-400"]);
  // If only the streaming option is refused, the answer still arrives.
  const refuse = next;
  next = (on) => (on ? refuse() : events(start, ...call(0, "show_results", '{"picks":[],"reply":"Hi"}'), ...end("tool_use")));
  eager.length = 0;
  t.mock.method(console, "warn", () => {});
  assert.equal((await lines(await send())).at(-1).content[0].input.reply, "Hi");
  assert.deepEqual(eager, [true, false]);
});
