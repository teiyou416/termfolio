import assert from "node:assert/strict";
import { test } from "node:test";
import { createContextSource, notesAsContext } from "../src/context.ts";

function source(responses: (() => Response)[]) {
  let now = 0;
  let fetches = 0;
  const context = createContextSource({
    url: "https://site.test/facts.txt",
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

function site(pages: Record<string, Response | undefined>, maxChars = 5000) {
  const skipped: string[] = [];
  const context = createContextSource({
    url: "https://site.test/blog/",
    notesURL: "https://site.test/blog/termfolio.json",
    ttlSeconds: 300,
    maxChars,
    now: () => 0,
    log: (line) => skipped.push(line),
    fetch: (async (url: string) => pages[url]?.clone() ?? new Response("gone", { status: 404 })) as typeof fetch,
  });
  return { context, skipped };
}

const HOME = `<!DOCTYPE html><html><head><title>Ada</title></head><body><nav><a href="/blog/about/">About</a></nav>
<main><h1>Ada Lovelace</h1><p>Mathematician.</p><a href="notes.html#top">My <b>notes</b></a>
<a href="https://elsewhere.test/">Elsewhere</a><a href="/blog/photo.png">Photo</a><a href="/blog/">Home</a></main></body></html>`;
const PAGE = "https://site.test/blog/";
const NOTES = "https://site.test/blog/termfolio.json";

test("reads the home page as text and same-site links", async () => {
  const text = await site({ [PAGE]: new Response(HOME) }).context.load();
  assert.match(text, /^# Ada\n\nAda Lovelace\nMathematician\./);
  assert.match(text, /- About: https:\/\/site\.test\/blog\/about\/\n- My notes: https:\/\/site\.test\/blog\/notes\.html$/);
  assert.doesNotMatch(text, /elsewhere|photo/);
});

test("adds the notes of termfolio.json to the page", async () => {
  const json = JSON.stringify({ endpoint: "x", notes: ["Interned at  Acme:\nbuilt a search tool.", "", 7, "Looking for work in 2028."] });
  const text = await site({ [PAGE]: new Response(HOME), [NOTES]: new Response(json) }).context.load();
  assert.match(text, /notes\.html\n\nNotes from the site's owner[^\n]*\n- Interned at Acme: built a search tool\.\n- Looking for work in 2028\.$/);
  assert.equal(notesAsContext('{"notes": "One fact."}').split("\n")[1], "- One fact.");
  assert.equal(notesAsContext('{"endpoint": "x"}'), "");
});

test("answers from the page alone when the notes cannot be read", async () => {
  const none = site({ [PAGE]: new Response(HOME) });
  assert.doesNotMatch(await none.context.load(), /Notes from/);
  assert.deepEqual(none.skipped, []);
  const html = site({ [PAGE]: new Response(HOME), [NOTES]: new Response(HOME) });
  assert.doesNotMatch(await html.context.load(), /Notes from/);
  assert.deepEqual(html.skipped, []);
  for (const broken of [new Response("{not json"), new Response("x", { status: 500 })]) {
    const { context, skipped } = site({ [PAGE]: new Response(HOME), [NOTES]: broken });
    assert.doesNotMatch(await context.load(), /Notes from/);
    assert.equal(skipped.length, 1);
  }
});

test("keeps the notes when the page is longer than the limit", async () => {
  const json = JSON.stringify({ notes: ["KEEP"] });
  const text = await site({ [PAGE]: new Response("x".repeat(500)), [NOTES]: new Response(json) }, 200).context.load();
  assert.ok(text.length <= 200);
  assert.match(text, /- KEEP$/);
});

test("uses a plain-text context as it is, and fails when the page fails", async () => {
  assert.equal(await site({ [PAGE]: new Response("# Facts\nAda.") }).context.load(), "# Facts\nAda.");
  await assert.rejects(site({ [PAGE]: new Response("x", { status: 500 }) }).context.load(), /status 500/);
  await assert.rejects(site({}).context.load(), /status 404/);
});
