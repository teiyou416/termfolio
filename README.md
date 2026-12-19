<h1 align="center">termfolio</h1>

<p align="center">
  <strong>A coding-agent style terminal for your personal site.</strong>
  <br>
  Visitors ask questions about you; an LLM answers from your site's own content.
</p>

<p align="center">
  <a href="https://github.com/teiyou416/termfolio/releases"><img src="https://img.shields.io/github/v/release/teiyou416/termfolio?labelColor=333333&color=666666" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/site-GitHub%20Pages%20%C2%B7%20any%20HTML-666666?labelColor=333333" alt="Works with GitHub Pages and any HTML site">
  <img src="https://img.shields.io/badge/backend-Cloudflare%20Workers%20%C2%B7%20Node-666666?labelColor=333333" alt="Backend: Cloudflare Workers or Node">
  <img src="https://img.shields.io/badge/models-Gemini%20%C2%B7%20Claude%20%C2%B7%20OpenAI--compatible-666666?labelColor=333333" alt="Models: Gemini, Claude or OpenAI-compatible">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-666666?labelColor=333333" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#install">install</a> ·
  <a href="#themes">themes</a> ·
  <a href="#features">features</a> ·
  <a href="docs/widget.md">widget</a> ·
  <a href="docs/backend.md">backend</a> ·
  <a href="docs/install.md">agent install</a> ·
  <a href="docs/update.md">update</a>
</p>

<p align="center">
  <img src="assets/theme-default.png" width="760" alt="termfolio on a page: a visitor asks who Ada is and gets an answer, then asks what is in Note G; the agent calls read_page on notes.html and answers from the page.">
</p>

One `<term-folio>` element on the site you already have. The agent reads your home page, and when a question needs more it opens one of the pages it links to or looks up one of your GitHub repositories, showing each call as it happens. [How it works →](docs/backend.md#how-it-works)

## Install

Requires a Cloudflare account (the free plan is enough) and an API key from a model provider. The button below asks for a [Gemini API key](https://aistudio.google.com/apikey); to use Claude or an OpenAI-compatible service instead, see [model providers](docs/backend.md#model-providers).

1. **Deploy the backend.** Click the button and fill in your key and `SITE_URL`, the address of your site. When it finishes it shows the Worker's URL.

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/teiyou416/termfolio/tree/main/server)

2. **Add the widget.** Paste this where the terminal should appear:

   ```html
   <script type="module" src="https://cdn.jsdelivr.net/gh/teiyou416/termfolio@0.2/widget/termfolio.js"></script>
   <term-folio config="/termfolio.json"></term-folio>
   ```

   and put the settings in `termfolio.json` at the root of your site:

   ```json
   {
       "endpoint": "https://termfolio.YOUR-SUBDOMAIN.workers.dev/api/chat",
       "name": "Ada Agent",
       "owner": "Ada Lovelace",
       "theme": "codex"
   }
   ```

3. **Optional: add notes.** Facts that are not on your pages but that visitors may ask about go in the same file, and the agent reads them along with your home page. Like everything in this file, they are public.

   ```json
   "notes": [
       "The 2026 internship was six weeks: I built a search tool for internal documents.",
       "Open to full-time roles starting in 2028."
   ]
   ```

**Let your coding agent do it:** open Claude Code, Codex or a similar agent in your site's repository and paste this. The agent asks you a few questions, sets up the backend and the widget, and asks before it deploys. You enter your API key yourself, so it never reaches the chat. [What it does →](docs/install.md)

```text
Read https://raw.githubusercontent.com/teiyou416/termfolio/main/docs/install.md and follow it to install termfolio on my site.
```

**Update:** the widget follows 0.2.x fixes by itself. For the backend, open a coding agent (Claude Code, Codex) in your backend repository and say: *"Read https://raw.githubusercontent.com/teiyou416/termfolio/main/docs/update.md and follow it to update my termfolio backend."*

**Other setups:** settings as HTML attributes instead of a file, the command line instead of the button, another model provider, or your own server instead of a Worker: see [widget](docs/widget.md) and [backend](docs/backend.md).

## Themes

Set `"theme"` in `termfolio.json`. Leave it out for the default, shown above.

| `"codex"` | `"antigravity"` |
|---|---|
| <img src="assets/theme-codex.png" alt="The same conversation in the codex theme: dark, shaded question rows, small bullets."> | <img src="assets/theme-antigravity.png" alt="The same conversation in the antigravity theme: light background, blue questions, rules around the prompt."> |

Colours, font and height are settings too, and the window frame can be restyled from your own CSS. [Styling →](docs/widget.md#styling)

## Features

- **A widget, not a template.** No framework, no build step, styles isolated in a shadow root. Works on GitHub Pages or any page you can paste HTML into.
- **No knowledge base to maintain.** The agent answers from your pages as they are published, whatever built them. A few `notes` cover what the pages leave out.
- **A real agent, kept fast.** Two tools, `read_page` and `github_repo`, run in parallel with a timeout, one round at most.
- **Your own slash commands.** A command either sends a prepared question to the model or prints links directly, such as `/contact`.
- **One settings file.** Endpoint, name, theme, colours, commands, notes and every UI text live in `termfolio.json`.
- **English, Japanese and Chinese UI.** The model replies in the visitor's language regardless.
- **Not a free LLM proxy.** The system prompt is built on the backend only; requests are limited by origin, per IP and per day, and capped in length.

**Cost:** anyone who can open your page can make your backend call a paid API, and rate limits on Workers are approximate. Set a spending cap with your model provider; that is the only hard limit. [Cost and abuse →](docs/backend.md#cost-and-abuse)

**Privacy:** everything the agent reads is public and may be repeated to visitors. termfolio does not store conversations: questions go to your model provider, and the backend logs only the visitor's IP address and the outcome of each request.

## Documentation

- **[Widget](docs/widget.md):** [attributes](docs/widget.md#attributes) · [settings file](docs/widget.md#one-settings-file) · [styling](docs/widget.md#styling)
- **[Backend](docs/backend.md):** [settings](docs/backend.md#settings) · [model providers](docs/backend.md#model-providers) · [self-hosting](docs/backend.md#self-hosting) · [tools](docs/backend.md#tools) · [protocol](docs/backend.md#protocol) · [limitations](docs/backend.md#known-limitations) · [development](docs/backend.md#development)
- **[Installing with an agent](docs/install.md)** · **[Updating](docs/update.md)** · **[Examples](examples/)**

termfolio is an independent project and is not affiliated with any AI vendor. MIT License.
