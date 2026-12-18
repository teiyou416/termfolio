import assert from "node:assert/strict";
import { test } from "node:test";
import { createContextSource } from "../src/context.ts";

function source(responses: (() => Response)[]) {
  let now = 0;
  let fetches = 0;
  const context = createContextSource({
    url: "https://site.test/llms.txt",
    ttlSeconds: 300,
    maxChars: 10,
    now: () => now,
    fetch: (async () => responses[Math.min(fetches++, responses.length - 1)]()) as typeof fetch,
  });
  return { context, advance: (ms: number) => (now += ms), fetches: () => fetches };
}

test("caches the context, refreshes after the TTL and truncates it", async () => {
  const { context, advance, fetches } = source([() => new Response("one"), () => new Response("0123456789-too-long")]);
  assert.equal(await context.load(), "one");
  assert.equal(await context.load(), "one");
  assert.equal(fetches(), 1);
  advance(301_000);
  assert.equal(await context.load(), "0123456789");
  assert.equal(fetches(), 2);
});

test("keeps the stale copy when a refresh fails", async () => {
  const { context, advance } = source([() => new Response("one"), () => new Response("nope", { status: 500 })]);
  assert.equal(await context.load(), "one");
  advance(301_000);
  assert.equal(await context.load(), "one");
});

test("rejects an HTML page served in place of llms.txt", async () => {
  const { context } = source([() => new Response("<!DOCTYPE html><html></html>")]);
  await assert.rejects(context.load(), /HTML page/);
});
