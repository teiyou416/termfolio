import assert from "node:assert/strict";
import { test } from "node:test";
import { anthropicProvider } from "../src/anthropic.ts";
import { type ProviderEvent, type ProviderRequest, UpstreamError } from "../src/provider.ts";

function sse(...events: { type: string; [key: string]: unknown }[]): Response {
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""));
}

const textStart = (index: number) => ({ type: "content_block_start", index, content_block: { type: "text", text: "" } });
const textDelta = (index: number, text: string) => ({ type: "content_block_delta", index, delta: { type: "text_delta", text } });
const toolStart = (index: number, id: string, name: string) => ({
  type: "content_block_start",
  index,
  content_block: { type: "tool_use", id, name, input: {} },
});
const jsonDelta = (index: number, partial_json: string) => ({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json } });
const stop = (index: number) => ({ type: "content_block_stop", index });

function setup(response: () => Response) {
  const sent: { url: string; body: any; headers: Headers }[] = [];
  const provider = anthropicProvider({
    apiKey: "key",
    model: "some-model",
    baseURL: "https://claude.test",
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
      return response();
    }) as typeof fetch,
  });
  const run = async (request: Partial<ProviderRequest>) => {
    const events: ProviderEvent[] = [];
    for await (const event of provider({
      system: "SYSTEM",
      messages: [{ role: "user", text: "hi" }],
      maxOutputTokens: 100,
      signal: new AbortController().signal,
      ...request,
    })) {
      events.push(event);
    }
    return events;
  };
  return { run, sent };
}

const TOOLS = [{ name: "read_page", description: "Read a page", parameters: { type: "object", properties: {} } }];

test("streams text and sends a plain messages request", async () => {
  const { run, sent } = setup(() =>
    sse({ type: "message_start", message: {} }, textStart(0), textDelta(0, "Hel"), textDelta(0, "lo"), stop(0), { type: "message_stop" }),
  );
  assert.deepEqual(await run({}), [
    { type: "text", text: "Hel" },
    { type: "text", text: "lo" },
  ]);
  const [{ url, body, headers }] = sent;
  assert.equal(url, "https://claude.test/v1/messages");
  assert.equal(headers.get("x-api-key"), "key");
  assert.equal(headers.get("anthropic-version"), "2023-06-01");
  assert.deepEqual(body, {
    model: "some-model",
    max_tokens: 100,
    stream: true,
    system: "SYSTEM",
    messages: [{ role: "user", content: "hi" }],
  });
});

test("assembles tool calls from streamed JSON and keeps the text before them", async () => {
  const { run, sent } = setup(() =>
    sse(
      textStart(0),
      textDelta(0, "Let me look."),
      stop(0),
      toolStart(1, "toolu_a", "read_page"),
      jsonDelta(1, ""),
      jsonDelta(1, '{"url":'),
      jsonDelta(1, '"/a"}'),
      stop(1),
      toolStart(2, "toolu_b", "github_repo"),
      stop(2),
    ),
  );
  const events = await run({ tools: TOOLS });
  assert.deepEqual(events, [
    { type: "text", text: "Let me look." },
    { type: "tool_call", call: { name: "read_page", args: { url: "/a" } } },
    { type: "tool_call", call: { name: "github_repo", args: {} } },
    {
      type: "model_turn",
      modelTurn: {
        role: "assistant",
        content: [
          { type: "text", text: "Let me look." },
          { type: "tool_use", id: "toolu_a", name: "read_page", input: { url: "/a" } },
          { type: "tool_use", id: "toolu_b", name: "github_repo", input: {} },
        ],
      },
    },
  ]);
  assert.deepEqual(sent[0].body.tool_choice, { type: "auto" });
  assert.deepEqual(sent[0].body.tools, [{ name: "read_page", description: "Read a page", input_schema: TOOLS[0].parameters }]);
});

test("replays a tool round and forbids further calls", async () => {
  const { run, sent } = setup(() => sse(textStart(0), textDelta(0, "done"), stop(0)));
  const modelTurn = {
    role: "assistant",
    content: [
      { type: "tool_use", id: "toolu_a", name: "read_page", input: {} },
      { type: "tool_use", id: "toolu_b", name: "read_page", input: { url: "/b" } },
    ],
  };
  const events = await run({
    tools: TOOLS,
    toolRound: {
      modelTurn,
      results: [
        { name: "read_page", content: "PAGE A" },
        { name: "read_page", content: "PAGE B" },
      ],
    },
  });
  assert.deepEqual(events, [{ type: "text", text: "done" }]);
  const { body } = sent[0];
  assert.deepEqual(body.tool_choice, { type: "none" });
  assert.deepEqual(body.messages.slice(1), [
    modelTurn,
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_a", content: "PAGE A" },
        { type: "tool_result", tool_use_id: "toolu_b", content: "PAGE B" },
      ],
    },
  ]);
});

test("malformed tool arguments reach the tool as none", async () => {
  const { run } = setup(() => sse(toolStart(0, "toolu_a", "read_page"), jsonDelta(0, '{"url":'), stop(0)));
  const events = await run({ tools: TOOLS });
  assert.deepEqual(events[0], { type: "tool_call", call: { name: "read_page", args: {} } });
});

test("an error status becomes an UpstreamError", async () => {
  const { run } = setup(() => new Response('{"error":{"type":"authentication_error"}}', { status: 401 }));
  await assert.rejects(run({}), (error: unknown) => error instanceof UpstreamError && error.status === 401);
});

test("an error event in the stream becomes an UpstreamError", async () => {
  const { run } = setup(() => sse(textStart(0), { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }));
  await assert.rejects(run({}), /overloaded_error/);
});
