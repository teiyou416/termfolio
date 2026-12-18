# termfolio

A coding-agent style terminal for your personal site. Visitors ask questions about you; an LLM answers from your site's own content.

- **A widget, not a template.** One `<term-folio>` element on the site you already have. No framework, no build step, styles isolated in a shadow root.
- **Works with GitHub Pages.** The backend is a small Cloudflare Worker, so a static site is enough.
- **No knowledge base to maintain.** The agent reads `/llms.txt`, which your site generator builds from the data it already has.

> Status: early. Milestone 1 (this code) answers in one model call from `llms.txt`.
> Real tool calls, more model providers and a Node entry point are planned; see [Roadmap](#roadmap).
> termfolio is an independent project and is not affiliated with any AI vendor.

## How it works

```
browser  <term-folio>                        widget/termfolio.js
   │  POST /api/chat {lang, messages}        ← text/event-stream
backend  Cloudflare Worker                   server/
   │  system prompt = rules + your llms.txt (fetched from your site, cached)
model API (Gemini)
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

Edit `wrangler.toml`: set `CONTEXT_URL` to your `llms.txt` and `ALLOWED_ORIGINS` to the origin of your site. Then:

```sh
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

Wrangler prints the Worker's URL; the endpoint is that URL plus `/api/chat`.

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
| `context-url` | `/llms.txt` | Where the "Read(llms.txt)" line links to |
| `max-input` | `500` | Longest question, in characters. Keep it equal to the backend's `MAX_INPUT_CHARS` |

The optional child `<script type="application/json">` holds:

- `commands`: slash commands. Each has `name` (starting with `/`) and `description`, and either `prompt` (sent to the model as a question) or `links` (printed as they are, without the model: use this for contact details).
- `strings`: overrides for any UI text, for example to add a language. The keys are listed at the top of `widget/termfolio.js`.

`/help` and `/clear` are always present.

Colours and sizes are CSS custom properties on the element: `--tf-bg`, `--tf-text`, `--tf-dim`, `--tf-accent`, `--tf-strong`, `--tf-link`, `--tf-error`, `--tf-tool`, `--tf-font`, `--tf-font-size`, `--tf-max-height`.

## Backend reference

Set in `wrangler.toml` under `[vars]`, except the API key, which is a secret.

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | required | Secret |
| `CONTEXT_URL` | required | URL of your `llms.txt` |
| `ALLOWED_ORIGINS` | required | Origins that may call the endpoint, comma separated |
| `MODEL` | `gemini-flash-lite-latest` | Model name |
| `MAX_INPUT_CHARS` | `500` | Longest question |
| `MAX_MESSAGES` | `20` | Most turns of history accepted per request |
| `MAX_OUTPUT_TOKENS` | `1024` | Output cap per answer |
| `MAX_CONTEXT_CHARS` | `60000` | `llms.txt` is cut off after this many characters |
| `CONTEXT_TTL_SECONDS` | `300` | How long `llms.txt` is cached |
| `RATE_PER_MINUTE` / `RATE_PER_DAY` | `10` / `50` | Questions per visitor IP (see below) |
| `RATE_GLOBAL_PER_DAY` | `1000` | Questions for the whole site (see below) |

## Cost and abuse

Anyone who can open your page can make your backend call a paid API. What stands in the way:

- **Origin check.** Requests must come from a page on `ALLOWED_ORIGINS`. This stops other websites, not scripts.
- **Per-minute limit per IP**, enforced by the Workers Rate Limiting binding in `wrangler.toml` across all instances of the Worker.
- **Daily limits** (`RATE_PER_DAY`, `RATE_GLOBAL_PER_DAY`) are counted in memory by each Worker instance separately. They slow abuse down but are not exact.
- **Input, history and output caps** bound the cost of a single request.

Because the daily limits are approximate, **set a budget or spending cap with your model provider.** That is the only hard limit.

## Known limitations

- **Gemini is not available in every region**, and a Worker runs wherever Cloudflare routes the visitor. Requests leaving from an unsupported region fail, and the widget shows its generic error. Support for other providers is on the roadmap.
- **`workers.dev` is unreliable from mainland China.** Put the Worker on your own domain if those visitors matter to you.
- The "Read(llms.txt)" line is true, since the backend reads that file for every answer, but in this version the model does not choose it. Real tool calls are next on the roadmap.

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

## Roadmap

1. **Done:** widget, Worker backend, single-call answers from `llms.txt`.
2. **Tool calls:** the model decides to read a page of the site or look up a repository; the terminal shows each call as it happens. At most one round of tools per question, with timeouts, to stay fast.
3. OpenAI-compatible providers; a Node entry point for self-hosting.
4. Hosted demo, one-click deploy, first release.

## License

MIT
