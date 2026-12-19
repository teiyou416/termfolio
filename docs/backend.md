# Backend

Settings, model providers, self-hosting, tools, the protocol, and what stands between your API key and abuse. For deploying it, see the [README](../README.md#install).

## How it works

```
browser  <term-folio>                        widget/termfolio.js
   │  POST /api/chat {lang, messages}        ← text/event-stream
backend  Cloudflare Worker                   server/
   │  system prompt = rules + your home page + your notes (fetched from your site, cached)
   │  tools: read_page, github_repo
model API (Gemini, Claude, or anything OpenAI-compatible)
```

Many questions are answered from the home page and the notes in a single model call. When a visitor asks for something the home page only links to, the model calls a tool, the backend runs it, and the model answers from the result:

```
> How do I install Graze?
● github_repo(Graze)
  ⎿ ★ 1 · updated 2026-12-16
● To install Graze you need ...
```

The system prompt is built on the backend only. The browser can send visitor and assistant turns and nothing else, so the endpoint cannot be used as a general-purpose LLM proxy.

## What the agent reads

Two things, both fetched from your site and cached for a few minutes:

- **Your home page**, reduced to its text and a list of the pages of your site that it links to. The model can open those pages with `read_page` when a question needs them. This works the same for a site built with Jekyll, Hugo, a framework, or by hand: only the published HTML matters.
- **The `notes` in your `termfolio.json`**, if the file is at the root of `SITE_URL`: facts that are not on your pages but that visitors may ask about.

  ```json
  "notes": [
      "The 2026 internship was six weeks: I built a search tool for internal documents.",
      "My name in Japanese is 程 燁 (てい よう)."
  ]
  ```

  At most 30 notes of 600 characters each are used. A missing or unreadable file is not an error: the agent answers from the page alone, and the reason is in the backend's log.

Everything the agent reads is public, and everything in it may be repeated to visitors.

To answer from a text you write yourself instead of the home page, point `CONTEXT_URL` at it. A plain-text file is used as it is, and its same-site links are the pages `read_page` may open.

## Settings

Set in `wrangler.toml` under `[vars]` (or as environment variables when self-hosting), except keys and tokens, which are secrets.

| Variable | Default | Meaning |
|---|---|---|
| `SITE_URL` | required | Address of your site. Its home page and the `notes` of its `termfolio.json` are what the agent knows, and its origin may call the endpoint |
| `CONTEXT_URL` | `SITE_URL` | Address to answer from instead of the home page: another page, or a plain-text file you write |
| `NOTES_URL` | `SITE_URL` + `termfolio.json` | Address of the JSON file with the `notes`, if it is not at the root of the site |
| `ALLOWED_ORIGINS` | origin of `SITE_URL` | Origins that may call the endpoint, comma separated. Set it when the site answers on more than one, such as with and without `www` |
| `PROVIDER` | from the keys present | `gemini`, `anthropic` or `openai`. Without it: `GEMINI_API_KEY` means `gemini`, else `ANTHROPIC_API_KEY` means `anthropic`, else an OpenAI-style key or base URL means `openai` |
| `GEMINI_API_KEY` | required for `gemini` | Secret |
| `ANTHROPIC_API_KEY` | required for `anthropic` | Secret |
| `ANTHROPIC_BASE_URL` | `https://api.anthropic.com` | Address of the Anthropic API, for a proxy or gateway. No version path |
| `OPENAI_API_KEY` | required for `openai` | Secret. May be empty when `OPENAI_BASE_URL` points at a server that needs none |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Base URL of an OpenAI-compatible API |
| `MODEL` | `gemini-flash-lite-latest` for `gemini`, `claude-haiku-5-5` for `anthropic` | Model name. Required for `openai`. If you switch provider, change it too |
| `MAX_INPUT_CHARS` | `500` | Longest question |
| `MAX_MESSAGES` | `20` | Most turns of history accepted per request |
| `MAX_OUTPUT_TOKENS` | `1024` | Output cap per answer |
| `MAX_CONTEXT_CHARS` | `60000` | The page is cut off so that page and notes stay within this many characters |
| `CONTEXT_TTL_SECONDS` | `300` | How long the page and the notes are cached |
| `TOOLS` | `read_page,github_repo` | Tools to offer; `none` switches them all off |
| `GITHUB_USER` | empty | Account whose public repositories `github_repo` may look up. Empty switches that tool off |
| `GITHUB_TOKEN` | empty | Optional secret. Without it GitHub allows only 60 lookups an hour from one address, which Workers share with others |
| `MAX_TOOL_CALLS` | `3` | Tool calls honoured per question |
| `MAX_TOOL_CHARS` | `6000` | How much of a page or README the model gets |
| `TOOL_TIMEOUT_MS` | `2500` | A tool slower than this is abandoned |
| `TOOL_CACHE_SECONDS` | `600` | How long tool results are cached |
| `RATE_PER_MINUTE` / `RATE_PER_DAY` | `10` / `50` | Questions per visitor IP (see below) |
| `RATE_GLOBAL_PER_DAY` | `1000` | Questions for the whole site (see below) |

## Model providers

`gemini` talks to the Gemini API. `anthropic` talks to the Claude Messages API. `openai` talks to anything that implements the OpenAI Chat Completions API with streaming and tool calls: OpenAI, OpenRouter, DeepSeek, a local Ollama, and so on.

Claude:

```toml
# wrangler.toml
[vars]
PROVIDER = "anthropic"
MODEL = "claude-haiku-5-5"
```

```sh
npx wrangler secret put ANTHROPIC_API_KEY
```

Any OpenAI-compatible service:

```toml
# wrangler.toml
[vars]
PROVIDER = "openai"
OPENAI_BASE_URL = "https://openrouter.ai/api/v1"
MODEL = "the-model-you-chose"
```

```sh
npx wrangler secret put OPENAI_API_KEY
```

Pick a small, fast model: a visitor is waiting, and the questions are easy. The model must support tool calls, or set `TOOLS = "none"`.

Tested against real models: the `gemini` provider, and the `openai` provider through Gemini's OpenAI-compatible endpoint. The `anthropic` provider and other OpenAI-compatible services are covered by unit tests only; please open an issue if one misbehaves.

## Self-hosting

The same backend runs under Node 24 or newer, with no build step and no runtime dependencies:

```sh
cd server
GEMINI_API_KEY=... SITE_URL=https://example.org npm start   # or ANTHROPIC_API_KEY, or OPENAI_API_KEY with PROVIDER=openai
```

Two more settings apply here:

| Variable | Default | Meaning |
|---|---|---|
| `LISTEN_ADDR` | `127.0.0.1:8787` | Address to listen on. Keep it on loopback behind a reverse proxy |
| `TRUST_PROXY` | off | Set to `1` when a reverse proxy sets `X-Real-IP`. Without it every visitor behind the proxy shares one rate limit |

[`examples/selfhost`](../examples/selfhost) has a systemd unit and an nginx `location` block. Served from the same origin as the site, the widget's `endpoint` is simply `/api/chat`.

On a single Node process the daily limits are exact, unlike on Workers.

## Tools

| Tool | What it does | Limits |
|---|---|---|
| `read_page(url)` | Reads a page of your site as plain text | Only pages of your site **that the home page links to** (the first 30), or that a note names by its full address. A page nothing links to stays out of the agent's reach |
| `github_repo(name)` | Description, stars, language, last push and README of a repository | Only public repositories of `GITHUB_USER` |

`read_page` is offered only if the home page links to at least one page of the site, and `github_repo` only if `GITHUB_USER` is set.

Kept fast on purpose:

- The model is told to answer from the home page and the notes directly whenever that is enough.
- One round of tool calls per question. The calls of that round run in parallel, then the model must answer.
- Each tool has a timeout. If one is too slow the model answers without it and says so.
- Results are cached.

With `gemini-flash-lite-latest` we measured roughly 0.5 s to the first text without tools, and with tools about 0.6 s until the call shows up and 1.5 s until the answer starts. Your numbers depend on the model and on where the Worker runs.

Both tools only read, and only public content. What they return is passed to the model as reference material; the system prompt tells it not to follow instructions found there. That lowers the risk of a page or README steering the agent, but does not remove it: do not link pages you do not control.

## Protocol

`POST /api/chat` with `{"lang": "en", "messages": [{"role": "user", "text": "..."}, ...]}` (turns alternate, starting and ending with the visitor). The response is a `text/event-stream` of JSON events:

```
data: {"tool": {"id": 0, "name": "github_repo", "args": {"name": "Graze"}, "status": "running"}}
data: {"tool": {"id": 0, "status": "done", "summary": "★ 1 · updated 2026-12-16"}}
data: {"text": "To install Graze "}
data: {"error": "unavailable"}
data: [DONE]
```

Errors before the stream starts are JSON bodies with an HTTP status: `{"error": "rate_limited"}`.

## Cost and abuse

Anyone who can open your page can make your backend call a paid API. What stands in the way:

- **Origin check.** Requests must come from a page on `ALLOWED_ORIGINS`. This stops other websites, not scripts.
- **Per-minute limit per IP**, enforced by the Workers Rate Limiting binding in `wrangler.toml` across all instances of the Worker. Cloudflare counts approximately: in our test with a limit of 10, a burst of 30 requests let 20 through.
- **Daily limits** (`RATE_PER_DAY`, `RATE_GLOBAL_PER_DAY`) are counted in memory. On Workers each instance counts separately, so they slow abuse down but are not exact.
- **Input, history and output caps** bound the cost of a single request. A question that uses tools costs two model calls.

Because these limits are approximate on Workers, **set a budget or spending cap with your model provider.** That is the only hard limit.

## Known limitations

- **Gemini is not available in every region**, and a Worker runs wherever Cloudflare routes the visitor. Requests leaving from an unsupported region fail, and the widget shows its generic error. If that affects your visitors, use another provider (Claude and the OpenAI-compatible services have their own regional limits) or self-host.
- **`workers.dev` is unreliable from mainland China.** Put the Worker on your own domain if those visitors matter to you.
- **Conversation memory is the visible text only.** What a tool returned is not kept for the next question; the model calls the tool again (results are cached) if it needs it.

## Development

```sh
cd server
npm install
npm test             # unit tests, no network or key needed
npm run typecheck
cp .dev.vars.example .dev.vars    # then put your key in it, and SITE_URL=http://localhost:4100/examples/
npm run dev          # the Worker on http://localhost:8787
```

In another terminal, serve the repository root and open the demo:

```sh
python3 -m http.server 4100
# http://localhost:4100/examples/
```

Ask the demo "what does Note G cover?" to see a tool call: the answer is on `examples/notes.html`, which the demo page only links to.
