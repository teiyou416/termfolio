# termfolio

A coding-agent style terminal for your personal site. Visitors ask questions about you; an LLM answers from your site's own content.

- **A widget, not a template.** One `<term-folio>` element on the site you already have. No framework, no build step, styles isolated in a shadow root.
- **Works with GitHub Pages.** The backend is a small Cloudflare Worker, so a static site is enough. It also runs under Node on your own server.
- **No knowledge base to maintain.** The agent reads `/llms.txt`, which your site generator builds from the data it already has.

- **A real agent, kept fast.** The model can decide to read a page of your site or look up one of your repositories, and the terminal shows each call as it happens. One round of tools at most, so an answer never takes long.

> Status: early; see [Roadmap](#roadmap).
> termfolio is an independent project and is not affiliated with any AI vendor.

## How it works

```
browser  <term-folio>                        widget/termfolio.js
   │  POST /api/chat {lang, messages}        ← text/event-stream
backend  Cloudflare Worker                   server/
   │  system prompt = rules + your llms.txt (fetched from your site, cached)
   │  tools: read_page, github_repo
model API (Gemini, or anything OpenAI-compatible)
```

Most questions are answered from `llms.txt` in a single model call. When a visitor asks for something `llms.txt` only points to, the model calls a tool, the backend runs it, and the model answers from the result:

```
> How do I install Graze?
● github_repo(Graze)
  ⎿ ★ 1 · updated 2026-12-16
● To install Graze you need ...
```

The system prompt is built on the backend only. The browser can send visitor and assistant turns and nothing else, so the endpoint cannot be used as a general-purpose LLM proxy.

## Setup

### 1. Publish `llms.txt` on your site

A plain-text file at the root of your site that says who you are: bio, education, work, projects, publications, contact. Write it by hand, or generate it:

- Jekyll (including GitHub Pages): start from [`examples/jekyll/llms.txt`](examples/jekyll/llms.txt).
- Anything else: see [`examples/llms.txt`](examples/llms.txt) for the shape.

Everything in it is public, and everything in it may be repeated to visitors.

### 2. Deploy the backend

You need a Cloudflare account (the free plan is enough) and a [Gemini API key](https://aistudio.google.com/).

```sh
cd server
npm install
```

Edit `wrangler.toml`: set `CONTEXT_URL` to your `llms.txt`, `ALLOWED_ORIGINS` to the origin of your site and `GITHUB_USER` to your GitHub account. Then:

```sh
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

Wrangler prints the Worker's URL; the endpoint is that URL plus `/api/chat`.

To use another model provider, or your own server instead of a Worker, see [Model providers](#model-providers) and [Self-hosting](#self-hosting).

### 3. Add the widget

Copy `widget/termfolio.js` to your site and add:

```html
<script type="module" src="/assets/termfolio.js"></script>

<term-folio endpoint="https://termfolio.YOUR-SUBDOMAIN.workers.dev/api/chat"
            name="Ada Agent" owner="Ada Lovelace">
  <script type="application/json">
  {
    "commands": [
      {"name": "/projects", "description": "Introduce the projects",
       "prompt": "Introduce Ada Lovelace's projects: what they are and what they have in common."},
      {"name": "/contact", "description": "Contact links", "links": [
        {"label": "Email", "text": "ada(at)example.org", "url": "mailto:ada@example.org"}
      ]}
    ]
  }
  </script>
</term-folio>
```

## Widget reference

| Attribute | Default | Meaning |
|---|---|---|
| `endpoint` | required | URL of the backend's `/api/chat` |
| `name` | `termfolio` | Name of the agent, shown in the title and welcome line |
| `owner` | empty | Your name, used in the intro line |
| `lang` | the page's `lang` | UI language. English, Japanese and Chinese are built in; the model replies in the visitor's language regardless |
| `theme` | plain terminal | `win98` wraps the terminal in a Windows 9x window |
| `intro` | built-in text | Replaces the line under the welcome message |
| `max-input` | `500` | Longest question, in characters. Keep it equal to the backend's `MAX_INPUT_CHARS` |

The optional child `<script type="application/json">` holds:

- `commands`: slash commands. Each has `name` (starting with `/`) and `description`, and either `prompt` (sent to the model as a question) or `links` (printed as they are, without the model: use this for contact details).
- `strings`: overrides for any UI text, for example to add a language. The keys are listed at the top of `widget/termfolio.js`.

`/help` and `/clear` are always present.

Colours and sizes are CSS custom properties on the element: `--tf-bg`, `--tf-text`, `--tf-dim`, `--tf-accent`, `--tf-strong`, `--tf-link`, `--tf-error`, `--tf-tool`, `--tf-font`, `--tf-font-size`, `--tf-max-height`.

## Backend reference

Set in `wrangler.toml` under `[vars]` (or as environment variables when self-hosting), except keys and tokens, which are secrets.

| Variable | Default | Meaning |
|---|---|---|
| `CONTEXT_URL` | required | URL of your `llms.txt` |
| `ALLOWED_ORIGINS` | required | Origins that may call the endpoint, comma separated |
| `PROVIDER` | from the keys present | `gemini` or `openai` |
| `GEMINI_API_KEY` | required for `gemini` | Secret |
| `OPENAI_API_KEY` | required for `openai` | Secret. May be empty when `OPENAI_BASE_URL` points at a server that needs none |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Base URL of an OpenAI-compatible API |
| `MODEL` | `gemini-flash-lite-latest` for `gemini` | Model name. Required for `openai` |
| `MAX_INPUT_CHARS` | `500` | Longest question |
| `MAX_MESSAGES` | `20` | Most turns of history accepted per request |
| `MAX_OUTPUT_TOKENS` | `1024` | Output cap per answer |
| `MAX_CONTEXT_CHARS` | `60000` | `llms.txt` is cut off after this many characters |
| `CONTEXT_TTL_SECONDS` | `300` | How long `llms.txt` is cached |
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

`gemini` talks to the Gemini API. `openai` talks to anything that implements the OpenAI Chat Completions API with streaming and tool calls: OpenAI, OpenRouter, DeepSeek, a local Ollama, and so on.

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

Tested against real models: the `gemini` provider, and the `openai` provider through Gemini's OpenAI-compatible endpoint. Other OpenAI-compatible services are covered by unit tests only; please open an issue if one misbehaves.

## Self-hosting

The same backend runs under Node 24 or newer, with no build step and no runtime dependencies:

```sh
cd server
GEMINI_API_KEY=... CONTEXT_URL=https://example.org/llms.txt ALLOWED_ORIGINS=https://example.org npm start
```

Two more settings apply here:

| Variable | Default | Meaning |
|---|---|---|
| `LISTEN_ADDR` | `127.0.0.1:8787` | Address to listen on. Keep it on loopback behind a reverse proxy |
| `TRUST_PROXY` | off | Set to `1` when a reverse proxy sets `X-Real-IP`. Without it every visitor behind the proxy shares one rate limit |

[`examples/selfhost`](examples/selfhost) has a systemd unit and an nginx `location` block. Served from the same origin as the site, the widget's `endpoint` is simply `/api/chat`.

On a single Node process the daily limits are exact, unlike on Workers.

## Tools

| Tool | What it does | Limits |
|---|---|---|
| `read_page(url)` | Reads a page of your site as plain text | Only pages on the same origin as `llms.txt` **and linked from it** (the first 50 links). Add a link to `llms.txt` to make a page readable; leave it out to keep the agent away |
| `github_repo(name)` | Description, stars, language, last push and README of a repository | Only public repositories of `GITHUB_USER` |

`read_page` is offered only if `llms.txt` links to at least one page of the site, and `github_repo` only if `GITHUB_USER` is set.

Kept fast on purpose:

- The model is told to answer from `llms.txt` directly whenever that is enough.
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
- **Per-minute limit per IP**, enforced by the Workers Rate Limiting binding in `wrangler.toml` across all instances of the Worker.
- **Daily limits** (`RATE_PER_DAY`, `RATE_GLOBAL_PER_DAY`) are counted in memory. On Workers each instance counts separately, so they slow abuse down but are not exact.
- **Input, history and output caps** bound the cost of a single request. A question that uses tools costs two model calls.

Because the daily limits are approximate, **set a budget or spending cap with your model provider.** That is the only hard limit.

## Known limitations

- **Gemini is not available in every region**, and a Worker runs wherever Cloudflare routes the visitor. Requests leaving from an unsupported region fail, and the widget shows its generic error. If that affects your visitors, use another provider or self-host.
- **`workers.dev` is unreliable from mainland China.** Put the Worker on your own domain if those visitors matter to you.
- **Conversation memory is the visible text only.** What a tool returned is not kept for the next question; the model calls the tool again (results are cached) if it needs it.

## Development

```sh
cd server
npm install
npm test             # unit tests, no network or key needed
npm run typecheck
cp .dev.vars.example .dev.vars    # then put your key in it
npm run dev          # the Worker on http://localhost:8787
```

In another terminal, serve the repository root and open the demo:

```sh
python3 -m http.server 4100
# http://localhost:4100/examples/
```

Ask the demo "what does Note G cover?" to see a tool call: the answer is on `examples/notes.html`, which `examples/llms.txt` only links to.

## Roadmap

1. **Done:** widget, Worker backend, answers from `llms.txt`.
2. **Done:** tool calls (`read_page`, `github_repo`), shown live in the terminal.
3. **Done:** OpenAI-compatible providers; Node entry point for self-hosting.
4. Hosted demo, one-click deploy, first release.

## License

MIT
