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
const { AiBudget, assistant } = await import(
  "data:text/javascript;base64," +
    Buffer.from(module.outputFiles[0].contents).toString("base64")
);
test("limits apply across visitors and reset at UTC day and month boundaries", (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2026-12-01T00:00:00Z"),
  });
  const bucket = new AiBudget();
  for (let i = 0; i < 6; i++) assert.equal(bucket.reserve("a"), "ok");
  assert.equal(bucket.reserve("a"), "minute");
  for (let i = 0; i < 94; i++) assert.equal(bucket.reserve(String(i)), "ok");
  assert.equal(bucket.reserve("b"), "site");
  for (let day = 1; day <= 9; day++) {
    t.mock.timers.tick(86400000);
    for (let i = 0; i < 100; i++) assert.equal(bucket.reserve(String(i)), "ok");
  }
  t.mock.timers.tick(86400000);
  assert.equal(bucket.reserve("b"), "site");
  t.mock.timers.tick(21 * 86400000);
  assert.equal(bucket.reserve("b"), "ok");
});
test("only valid same-origin requests reach Claude and answer mode cannot edit filters", async (t) => {
  const env = {
    ANTHROPIC_API_KEY: "test-only",
    AI_BUDGET: { getByName: () => new AiBudget() },
  };
  const endpoint = "https://movieseats.app/api/assistant";
  const send = (text, origin = "https://movieseats.app") =>
    assistant(
      new Request(endpoint, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ text, context: { filters: { party: 2 } } }),
      }),
      env,
    );
  const mock = t.mock.method(globalThis, "fetch", async (url, params) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(params.redirect, "manual");
    const { model, system } = JSON.parse(params.body);
    assert.equal(model, "claude-sonnet-5-5");
    assert.ok(system.includes(model));
    assert.equal(JSON.parse(params.body).output_config.effort, "medium");
    return Response.json({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            action: "answer",
            reply: "Which day?",
            changes: [{ field: "party", value: "4" }],
          }),
        },
      ],
    });
  });
  assert.equal((await send("hello", "https://example.com")).status, 403);
  assert.equal((await send("x".repeat(601))).status, 400);
  assert.equal((await send("x".repeat(15000))).status, 400);
  assert.equal(mock.mock.callCount(), 0);
  assert.deepEqual(await (await send("Which option?")).json(), {
    action: "answer",
    reply: "Which day?",
    changes: [],
  });
  assert.equal(mock.mock.callCount(), 1);
});
test("the assistant can reference only valid shortlist positions", async (t) => {
  const env = {
    ANTHROPIC_API_KEY: "test-only",
    AI_BUDGET: { getByName: () => new AiBudget() },
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            action: "answer",
            reply: "The Empire showing has the most availability.",
            cards: [-1, "url", 0, 10, 2, 1],
            changes: [],
          }),
        },
      ],
    }),
  );
  const origin = "https://movieseats.app";
  const response = await assistant(
    new Request(origin + "/api/assistant", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Which one?",
        context: { filters: { party: 2 }, matches: [{}, {}] },
      }),
    }),
    env,
  );
  assert.deepEqual((await response.json()).cards, [2, 1]);
});

test("a full scan carries the requested chain through the assistant", async (t) => {
  const env = {
    ANTHROPIC_API_KEY: "test-only",
    AI_BUDGET: { getByName: () => new AiBudget() },
  };
  const expected = {
    action: "search_all",
    reply: "Checking every AMC showing.",
    changes: [{ field: "brands", value: "AMC" }],
  };
  t.mock.method(globalThis, "fetch", async (_, params) => {
    const schema = JSON.parse(params.body).output_config.format.schema;
    assert.ok(schema.properties.action.enum.includes("search_all"));
    return Response.json({
      content: [
        { type: "text", text: JSON.stringify({ ...expected, cards: [] }) },
      ],
    });
  });
  const origin = "https://movieseats.app";
  const response = await assistant(
    new Request(origin + "/api/assistant", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "AMC only check everything",
        context: { filters: { party: 2 } },
      }),
    }),
    env,
  );
  assert.deepEqual(await response.json(), expected);
});

test("conversation replies cannot attach results or change the search", async (t) => {
  const env = {
    ANTHROPIC_API_KEY: "test-only",
    AI_BUDGET: { getByName: () => new AiBudget() },
  };
  const reply = "Popular evening shows can fill up quickly.";
  t.mock.method(globalThis, "fetch", async (_, params) => {
    const schema = JSON.parse(params.body).output_config.format.schema;
    assert.ok(schema.properties.action.enum.includes("chat"));
    const data = {
      action: "chat",
      reply,
      cards: [1],
      changes: [{ field: "party", value: "5" }],
    };
    return Response.json({
      content: [{ type: "text", text: JSON.stringify(data) }],
    });
  });
  const origin = "https://movieseats.app";
  const response = await assistant(
    new Request(origin + "/api/assistant", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Why are Doomsday tickets so hard to find?",
        context: { agent: true, filters: { party: 2 } },
      }),
    }),
    env,
  );
  assert.deepEqual(await response.json(), {
    action: "chat",
    reply,
    changes: [],
  });
});
