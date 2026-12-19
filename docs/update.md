# Updating termfolio

These steps are written so that a coding agent (Claude Code, Codex, or similar) can
follow them for you. Open the agent in your copy of the backend and say:

> Read https://raw.githubusercontent.com/teiyou416/termfolio/main/docs/update.md and follow it to update my termfolio backend.

You can also follow them by hand.

## What gets updated

| Part | Where it lives | How it updates |
|---|---|---|
| Widget | your site's HTML loads it from a CDN | by itself within a minor version, such as `@0.2` (see step 6) |
| Backend | a repository in your GitHub account, created by the Deploy to Cloudflare button | steps 1 to 5 |

The backend repository holds the contents of termfolio's `server/` folder at its top
level, plus your settings in `wrangler.toml`.

## Rules for the agent

- Work only in the backend repository and, for step 6, in the owner's site repository if they point you at it.
- `wrangler.toml` holds the owner's settings. Never replace the file. Keep `name` and every value under `[vars]` as they are.
- Do not read, print, create or change secrets (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `.dev.vars`). They are stored with Cloudflare and are not affected by an update.
- Do not push or deploy until the owner has seen the summary in step 4 and agreed.
- If a step fails, stop and report what failed. Do not work around it.

## Steps

1. **Check where you are.** The folder must contain `wrangler.toml` with `main = "src/worker.ts"` and a `package.json` whose description mentions termfolio. If not, ask the owner for the right folder. The working tree must be clean; if it is not, ask before going on.

2. **Find the versions.** The installed version is `version` in `package.json`. The newest is the latest release of `teiyou416/termfolio`:

   ```sh
   git ls-remote --tags --refs --sort=-v:refname https://github.com/teiyou416/termfolio 'v*' | head -1
   ```

   If they are the same, say so and stop. Otherwise read the release notes from the installed version up to the newest at https://github.com/teiyou416/termfolio/releases and note anything marked as a breaking change.

3. **Replace the code.** Fetch the newest tag into a temporary folder outside the repository and copy from its `server/` folder:

   ```sh
   git clone --depth 1 --branch <tag> https://github.com/teiyou416/termfolio <tmp>
   ```

   - Replace entirely: `src/`, `test/`, `package.json`, `package-lock.json`, `tsconfig.json`, `.dev.vars.example`. Delete files in `src/` and `test/` that no longer exist upstream.
   - If the owner changed files in `src/` themselves (compare with the tag of the installed version), stop and show them the differences instead of overwriting.
   - `wrangler.toml`: compare with upstream's. Add settings, bindings and sections that are new upstream; update `compatibility_date` if upstream's is later. Keep `name` and the owner's `[vars]` values.

4. **Check.** Run:

   ```sh
   npm install
   npx tsc --noEmit
   npm test
   npx wrangler deploy --dry-run
   ```

   All four must succeed. Then tell the owner: the old and new version, what the release notes say changed, any new setting in `wrangler.toml` and its default, and any breaking change.

5. **Publish, after the owner agrees.** Commit with the message `Update termfolio to <tag>` and push. If the repository is connected to Cloudflare (the Deploy to Cloudflare button sets this up), the push deploys it. Otherwise run `npm run deploy`. Then check that the Worker answers:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<worker address>/api/chat
   ```

   `403` is the expected answer: the Worker is running and refuses requests that do not come from the owner's site. Ask the owner to try one question on their site.

6. **Widget.** In the site's HTML, the script address names a minor version, as in `termfolio@0.2/widget/termfolio.js`, and follows the fixes within it automatically. If it names an older minor version, an exact version (`@v0.1.0`) or `@main`, offer to change it to the minor version of the release you just installed, after reading that release's notes for changes to the widget.

## Self-hosted backends

If the backend runs under Node on your own server from a clone of the whole
repository, updating is:

```sh
cd /opt/termfolio && git fetch --tags && git checkout <tag> && sudo systemctl restart termfolio
```
