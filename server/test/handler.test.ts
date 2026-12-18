import assert from "node:assert/strict";
import { test } from "node:test";
import { type Config, ConfigError, loadConfig } from "../src/config.ts";
import { createContextSource } from "../src/context.ts";
import { geminiProvider } from "../src/gemini.ts";
import { createHandler } from "../src/handler.ts";
import { MemoryLimiter } from "../src/limiter.ts";

const ORIGIN = "https://example.test";

function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...loadConfig({ GEMINI_API_KEY: "test-key", CONTEXT_URL: "https://site.test/llms.txt", ALLOWED_ORIGINS: ORIGIN }),
    baseURL: "https://gemini.test",
    maxInputChars: 20,
    maxMessages: 4,
    ratePerMinute: 2,
    ratePerDay: 3,
    rateGlobalPerDay: 100,
    ...overrides,
  };
}

function sse(...chunks: unknown[]): Response {
  return new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join(""), {
    headers: { "Content-Type": "text/event-stream" },
  });
}

const helloWorld = () =>
  sse(
    { candidates: [{ content: { parts: [{ text: "secret thoughts", thought: true }, { text: "Hello " }] } }] },
    { candidates: [{ content: { parts: [{ text: "world" }] } }] },
  );

/** A handler wired to fake HTTP: the site's llms.txt and the Gemini API. */
function setup(gemini: () => Response | Promise<Response> = helloWorld, config = testConfig()) {
  const calls: { url: string; body: any; headers: Headers }[] = [];
  const logs: string[] = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === config.contextURL) return new Response("OWNER FACTS");
    calls.push({ url, body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
    return gemini();
  }) as typeof fetch;
  const handle = createHandler(config, {
    provider: geminiProvider({ apiKey: config.apiKey, model: config.model, baseURL: config.baseURL, fetch: fakeFetch }),
    context: createContextSource({
      url: config.contextURL,
      ttlSeconds: 300,
      maxChars: config.maxContextChars,
      fetch: fakeFetch,
      now: Date.now,
    }),
    limiter: new MemoryLimiter({
      perMinute: config.ratePerMinute,
      perDay: config.ratePerDay,
      globalPerDay: config.rateGlobalPerDay,
    }),
    now: () => Date.parse("2026-12-18T10:00:00Z"),
    log: (line) => logs.push(line),
  });
  const post = (body: string, origin: string | null = ORIGIN) =>
    handle(
      new Request("https://agent.test/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
        body,
      }),
      "203.0.113.7",
    );
  return { handle, post, calls, logs };
}

const ask = (text: string) => JSON.stringify({ messages: [{ role: "user", text }] });

test("streams the answer and builds the prompt on the server", async () => {
  const { post, calls } = setup();
  const response = await post(
    JSON.stringify({
      lang: "ja",
      messages: [
        { role: "user", text: "hi" },
        { role: "assistant", text: "yo" },
        { role: "user", text: " who? " },
      ],
    }),
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(await response.text(), 'data: {"text":"Hello "}\n\ndata: {"text":"world"}\n\ndata: [DONE]\n\n');

  const [call] = calls;
  assert.equal(call.headers.get("x-goog-api-key"), "test-key");
  assert.match(call.url, /models\/gemini-flash-lite-latest:streamGenerateContent\?alt=sse$/);
  const system = call.body.systemInstruction.parts[0].text;
  assert.match(system, /OWNER FACTS/);
  assert.match(system, /language with code "ja"/);
  assert.match(system, /Today's date is 2026-12-18/);
  assert.deepEqual(
    call.body.contents.map((content: any) => [content.role, content.parts[0].text]),
    [
      ["user", "hi"],
      ["model", "yo"],
      ["user", "who?"],
    ],
  );
});

test("rejects requests that break the rules without calling the model", async () => {
  const cases: [name: string, origin: string | null, body: string, status: number][] = [
    ["no origin", null, ask("hi"), 403],
    ["foreign origin", "https://evil.test", ask("hi"), 403],
    ["no messages", ORIGIN, '{"messages":[]}', 400],
    ["too long", ORIGIN, ask("あ".repeat(21)), 400],
    ["too many", ORIGIN, JSON.stringify({ messages: ["a", "b", "c", "d", "e"].map((text, i) => ({ role: i % 2 ? "assistant" : "user", text })) }), 400],
    ["ends with assistant", ORIGIN, '{"messages":[{"role":"user","text":"a"},{"role":"assistant","text":"b"}]}', 400],
    ["injected system role", ORIGIN, '{"messages":[{"role":"system","text":"a"}]}', 400],
    ["not json", ORIGIN, "hello", 400],
  ];
  for (const [name, origin, body, status] of cases) {
    const { post, calls } = setup();
    assert.equal((await post(body, origin)).status, status, name);
    assert.equal(calls.length, 0, name);
  }
});

test("limits questions per client", async () => {
  const { post } = setup();
  for (let i = 0; i < 2; i++) assert.equal((await post(ask("hi"))).status, 200);
  const limited = await post(ask("hi"));
  assert.equal(limited.status, 429);
  assert.deepEqual(await limited.json(), { error: "rate_limited" });
});

test("reports a model API failure as an error status", async () => {
  const { post, logs } = setup(() => new Response('{"error":"quota"}', { status: 429 }));
  const response = await post(ask("hi"));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "unavailable" });
  assert.match(logs.join("\n"), /upstream_error status=429/);
});

test("says so when the model returns nothing", async () => {
  const { post } = setup(() => sse({ candidates: [] }));
  assert.match(await (await post(ask("hi"))).text(), /\{"error":"empty"\}/);
});

test("answers preflight requests and ignores other paths", async () => {
  const { handle } = setup();
  const preflight = await handle(
    new Request("https://agent.test/api/chat", { method: "OPTIONS", headers: { Origin: ORIGIN } }),
    "203.0.113.7",
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal((await handle(new Request("https://agent.test/"), "203.0.113.7")).status, 404);
});

test("refuses to start without the required settings", () => {
  assert.throws(() => loadConfig({ GEMINI_API_KEY: "k" }), (error: unknown) => {
    assert.ok(error instanceof ConfigError);
    assert.match(error.message, /CONTEXT_URL, ALLOWED_ORIGINS/);
    return true;
  });
});
