# Widget

Everything the `<term-folio>` element accepts. For installing it, see the [README](../README.md#install).

## Attributes

| Attribute | Default | Meaning |
|---|---|---|
| `config` | none | URL of a JSON file with the settings, see [One settings file](#one-settings-file) |
| `endpoint` | required | URL of the backend's `/api/chat` |
| `name` | `termfolio` | Name of the agent, shown in the title and welcome line |
| `owner` | empty | Your name, used in the intro line |
| `lang` | the page's `lang` | UI language. English, Japanese and Chinese are built in; the model replies in the visitor's language regardless |
| `theme` | plain terminal | `codex` switches to the transcript style of the Codex CLI (`•` bullets, `└` results, a shaded prompt, an elapsed-time status line); `antigravity` switches to the style of the Antigravity CLI, on a light background (blue questions, `● Verb` tool lines, a braille spinner, a prompt between two rules) |
| `intro` | built-in text | Replaces the line under the welcome message |
| `max-input` | `500` | Longest question, in characters. Keep it equal to the backend's `MAX_INPUT_CHARS` |

The optional child `<script type="application/json">` holds:

- `commands`: slash commands. Each has `name` (starting with `/`) and `description`, and either `prompt` (sent to the model as a question) or `links` (printed as they are, without the model: use this for contact details).
- `strings`: overrides for any UI text, for example to add a language. The keys are listed at the top of `widget/termfolio.js`.

`/help` and `/clear` are always present.

## One settings file

Every setting can live in one JSON file of your site, with the element pointing at it:

```html
<term-folio config="/termfolio.json"></term-folio>
```

```json
{
    "endpoint": "https://termfolio.<you>.workers.dev/api/chat",
    "name": "Ada Agent",
    "owner": "Ada Lovelace",
    "theme": "codex",
    "intro": "Ask about my research.",
    "colors": { "bg": "#1e1e2e", "accent": "#89b4fa" },
    "font": "\"JetBrains Mono\", monospace",
    "fontSize": "14px",
    "maxHeight": "480px",
    "commands": [],
    "strings": {}
}
```

The keys are the attributes above (`max-input` is spelled `maxInput`), `commands` and `strings`, and the look: each key of `colors` sets the custom property `--tf-<key>` listed below, and `font`, `fontSize` and `maxHeight` set `--tf-font`, `--tf-font-size` and `--tf-max-height`. [`examples/termfolio.json`](../examples/termfolio.json) is a complete file.

Where the same setting appears twice, an attribute wins over the inline `<script type="application/json">`, which wins over the file; your page's own CSS wins over `colors`. The terminal appears once the file has loaded. If the file cannot be read, the terminal still appears with the other settings, and the reason is in the browser console. A file on another domain must be served with CORS headers.

One key is read by the backend and not by the widget: `notes`, facts for the agent that are not on your pages. See [What the agent reads](backend.md#what-the-agent-reads).

Otherwise this file covers the widget only. The backend's settings stay with the backend: see [backend.md](backend.md).

## Styling

Colours and sizes are CSS custom properties on the element: `--tf-bg`, `--tf-text`, `--tf-dim`, `--tf-accent`, `--tf-strong`, `--tf-link`, `--tf-error`, `--tf-tool`, `--tf-font`, `--tf-font-size`, `--tf-max-height`, and for `codex` also `--tf-shade` (the background of the prompt and of your questions); for `antigravity` also `--tf-question`, `--tf-verb`, `--tf-rule` and `--tf-shade` (the background of inline code).

To restyle the frame beyond that, the window, its title bar and the terminal area are exposed as `::part(window)`, `::part(titlebar)` and `::part(screen)`, and children with `slot="titlebar"` are placed at the end of the title bar:

```html
<style>
  term-folio::part(window)   { border-radius: 0; border-color: #808080; }
  term-folio::part(titlebar) { color: #fff; background: #000080; }
</style>
<term-folio endpoint="..."><span slot="titlebar">×</span></term-folio>
```
