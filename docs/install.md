# Installing termfolio with a coding agent

These steps are written so that a coding agent (Claude Code, Codex, or similar) can follow
them for you. Open the agent in the repository of your site and say:

> Read https://raw.githubusercontent.com/teiyou416/termfolio/main/docs/install.md and follow it to install termfolio on my site.

You can also follow them by hand: the [README](../README.md#install) has the short version with
the Deploy to Cloudflare button.

## What gets installed

| Part | Where it lives | How it is installed |
|---|---|---|
| Backend | a Cloudflare Worker, from a folder of its own (a copy of termfolio's `server/` folder) | steps 2 to 6 |
| Widget | your site's HTML, loaded from a CDN | step 7 |
| Settings | `termfolio.json` at the root of your site | step 7 |

## Rules for the agent

- Ask the owner before anything that is visible outside this machine: deploying the Worker, and pushing or committing in the site's repository. Say what you are about to do, then wait for a yes.
- **API keys never pass through you.** Do not ask the owner to paste a key into the chat, do not read, print, create or change `.dev.vars`, and do not put a key in any file, command line or environment variable that you write. The owner enters it themselves in step 5.
- Change only the folders named in these steps: the new backend folder, and the site repository's HTML and `termfolio.json`.
- Use the newest release (step 2), not `main`.
- If a step fails, stop and report what failed. Do not work around it.

## Steps

1. **Ask the owner, once, before touching anything.**
   - The public address of the site, for example `https://alice.github.io` or `https://example.org/blog`. This is `SITE_URL`. It must already be live, because the agent reads the published page.
   - Which model provider to use: Gemini, Claude, or an OpenAI-compatible service (OpenAI, OpenRouter, DeepSeek, and so on), and which model. The default is `gemini-flash-lite-latest` for Gemini and `claude-haiku-5-5` for Claude. For the OpenAI-compatible provider the model name and the base URL of the service are required. The model must support tool calls.
   - Optional: their GitHub username (lets the agent look up their public repositories), the name of the agent, their own name, and a theme (`codex`, `antigravity`, or none).
   - Where to put the backend folder. Suggest a new folder next to the site's repository, such as `../termfolio-backend`, not inside it.

   Then check the tools: `node --version` must be 24 or newer, and `git` and `npm` must work. The owner needs a Cloudflare account (the free plan is enough); if they have none, ask them to create one at https://dash.cloudflare.com/sign-up before step 4.

2. **Create the backend folder.** The newest release is the latest tag of `teiyou416/termfolio`:

   ```sh
   git ls-remote --tags --refs --sort=-v:refname https://github.com/teiyou416/termfolio 'v*' | head -1
   ```

   Clone that tag into a temporary folder outside both repositories, copy the contents of its `server/` folder to the top level of the new backend folder, then make it a repository:

   ```sh
   git clone --depth 1 --branch <tag> https://github.com/teiyou416/termfolio <tmp>
   mkdir <backend folder> && cp -R <tmp>/server/. <backend folder>/
   cd <backend folder> && git init && git add -A && git commit -m "termfolio <tag>"
   ```

   Keeping the files at the top level, with `wrangler.toml` beside `package.json`, is what lets [update.md](update.md) update this folder later.

3. **Set the owner's settings in `wrangler.toml`.** Edit only the values under `[vars]`:
   - `SITE_URL` to the address from step 1.
   - `GITHUB_USER` to their GitHub username, or leave it empty.
   - `MODEL` to the chosen model. If the provider is Claude or an OpenAI-compatible service, also set `PROVIDER` (`"anthropic"` or `"openai"`), and for the latter `OPENAI_BASE_URL`. Remove the leading `#` from the `PROVIDER` line if it is there.
   - If the site answers on more than one address, such as with and without `www`, add `ALLOWED_ORIGINS` with all of their origins, comma separated.

   Other settings are described in [backend.md](backend.md#settings); leave their defaults.

4. **Check, then log in to Cloudflare.**

   ```sh
   npm install
   npx tsc --noEmit
   npm test
   npx wrangler deploy --dry-run
   ```

   All four must succeed. Then run `npx wrangler whoami`. If it says the owner is not logged in, ask them to run `npx wrangler login` themselves: it opens a browser to approve the access. In Claude Code they can type `! npx wrangler login` so that it runs in the session.

5. **Deploy, and let the owner enter the key.** Tell the owner what is about to happen, and after a yes:

   ```sh
   npx wrangler deploy
   ```

   Note the Worker's address at the end of the output, such as `https://termfolio.<subdomain>.workers.dev`. Then ask the owner to enter the API key themselves, in a terminal or with the `!` prefix, so that it never appears in the chat. The name depends on the provider: `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`.

   ```sh
   npx wrangler secret put GEMINI_API_KEY
   ```

   Wrangler asks for the value and stores it with Cloudflare. Remind the owner to set a spending cap with their model provider: anyone who can open their page can make the backend call a paid API ([cost and abuse](backend.md#cost-and-abuse)).

6. **Check the Worker.** Without an `Origin` header the Worker must refuse:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<worker address>/api/chat
   ```

   `403` is the right answer: the Worker is running and refuses requests that do not come from the owner's site. Then send one real question as if from the site. It costs one model call:

   ```sh
   curl -sN -X POST https://<worker address>/api/chat \
     -H 'Origin: <origin of SITE_URL>' -H 'Content-Type: application/json' \
     -d '{"lang":"en","messages":[{"role":"user","text":"Who are you?"}]}'
   ```

   The stream should contain `data: {"text": ...}` events and end with `data: [DONE]`. If it contains `{"error": "unavailable"}`, the model API refused the request: check the key name, the model name and the provider's region limits ([known limitations](backend.md#known-limitations)), and look at `npx wrangler tail` while repeating the call.

7. **Add the widget to the site.** In the site's repository, find the page that should show the terminal and where it takes plain HTML. Ask the owner which page if it is not clear. Paste the following there. The address names a minor version of the widget, `@0.2`; the widget did not change in `v0.3.0`, so keep it unless the release notes of a newer release say otherwise:

   ```html
   <script type="module" src="https://cdn.jsdelivr.net/gh/teiyou416/termfolio@0.2/widget/termfolio.js"></script>
   <term-folio config="/termfolio.json"></term-folio>
   ```

   Create `termfolio.json` at the root of the site, where the site serves its static files (for GitHub Pages the repository root, for many generators a `public/` or `static/` folder), with the Worker's address and the owner's answers from step 1:

   ```json
   {
       "endpoint": "https://<worker address>/api/chat",
       "name": "Ada Agent",
       "owner": "Ada Lovelace",
       "theme": "codex"
   }
   ```

   Leave out what the owner did not choose. They can add `notes`, slash commands and colours later: see the [widget settings](widget.md#one-settings-file). If the site's pages are served from a sub-path, the `config` address must include it.

8. **Publish and test, after the owner agrees.** Commit the site's changes and push them, or tell the owner how their site is published. Once the site is live, ask them to open it and ask one question. Finish with a short summary: the Worker's address, the model and provider in use, where the settings live, and the reminder about the spending cap. Mention that [update.md](update.md) updates the backend later.
