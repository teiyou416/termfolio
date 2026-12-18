import { htmlToText } from "./tools.ts";

/** Loads what the agent knows about the site over HTTP and caches it for a while. */
export interface ContextSource {
  load(): Promise<string>;
}

export interface ContextOptions {
  /** The page to answer from, normally the home page. An HTML page is reduced to its text and links; anything else is used as it is. */
  url: string;
  /** The site's termfolio.json, whose "notes" are added to the page. Empty for none. */
  notesURL?: string;
  ttlSeconds: number;
  maxChars: number;
  fetch: typeof fetch;
  now: () => number;
  log?: (line: string) => void;
}

const MAX_PAGE_LINKS = 30;

const MAX_NOTES = 30;
const MAX_NOTE_CHARS = 600;
const NOTES_HEADING = "Notes from the site's owner (facts that may not be on the pages):";

/** The "notes" of a termfolio.json as a block of text; empty when there are none. */
export function notesAsContext(json: string): string {
  let notes: unknown;
  try {
    notes = (JSON.parse(json) as { notes?: unknown } | null)?.notes;
  } catch {
    throw new Error("termfolio.json is not valid JSON");
  }
  const list = (typeof notes === "string" ? [notes] : Array.isArray(notes) ? notes : [])
    .filter((note): note is string => typeof note === "string")
    .map((note) => note.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE_CHARS))
    .filter(Boolean)
    .slice(0, MAX_NOTES);
  return list.length > 0 ? `${NOTES_HEADING}\n${list.map((note) => `- ${note}`).join("\n")}` : "";
}

/** A page as knowledge base: its text, then its links to the same site so that read_page can follow them. */
export function pageAsContext(html: string, pageURL: string): string {
  const { title, text } = htmlToText(html);
  const page = new URL(pageURL);
  const links = new Map<string, string>();
  for (const match of html.matchAll(/<a\s[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL;
    try {
      url = new URL(match[1].replace(/&amp;/g, "&"), page);
    } catch {
      continue;
    }
    url.hash = "";
    if (url.origin !== page.origin || url.href === page.href || links.has(url.href)) continue;
    if (/\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|json|txt)$/i.test(url.pathname)) continue;
    links.set(url.href, match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80));
    if (links.size >= MAX_PAGE_LINKS) break;
  }
  const list = [...links].map(([href, label]) => `- ${label ? `${label}: ` : ""}${href}`);
  return [title ? `# ${title}` : "", text, list.length > 0 ? `Other pages of this site:\n${list.join("\n")}` : ""]
    .filter(Boolean)
    .join("\n\n");
}

export function createContextSource(options: ContextOptions): ContextSource {
  let cached: { text: string; at: number } | undefined;
  let pending: Promise<string> | undefined;

  async function page(): Promise<string> {
    const response = await options.fetch(options.url, { headers: { Accept: "text/html, text/plain;q=0.9" } });
    if (!response.ok) throw new Error(`context fetch failed with status ${response.status}`);
    const body = (await response.text()).trim();
    const html = /html/i.test(response.headers.get("content-type") ?? "") || /^<(!doctype|html)/i.test(body);
    return html ? pageAsContext(body, options.url) : body;
  }

  /** Notes are an extra: without them, or when they cannot be read, the page alone is the context. */
  async function notes(): Promise<string> {
    if (!options.notesURL) return "";
    try {
      const response = await options.fetch(options.notesURL, { headers: { Accept: "application/json" } });
      if (response.status === 404 || response.status === 410) return "";
      if (!response.ok) throw new Error(`status ${response.status}`);
      const body = (await response.text()).trim();
      // Static hosts often answer a missing file with an HTML page and status 200.
      return body.startsWith("<") ? "" : notesAsContext(body);
    } catch (error) {
      options.log?.(`notes skipped: ${String(error)}`);
      return "";
    }
  }

  async function refresh(): Promise<string> {
    const [text, extra] = await Promise.all([page(), notes()]);
    if (text === "") throw new Error("context is empty");
    // The notes are short and hand-written: when space runs out, the page gives way.
    const room = Math.max(0, options.maxChars - (extra ? extra.length + 2 : 0));
    cached = { text: [text.slice(0, room), extra].filter(Boolean).join("\n\n").slice(0, options.maxChars), at: options.now() };
    return cached.text;
  }

  return {
    async load() {
      if (cached && options.now() - cached.at < options.ttlSeconds * 1000) return cached.text;
      pending ??= refresh().finally(() => {
        pending = undefined;
      });
      try {
        return await pending;
      } catch (error) {
        // A stale copy beats no answer while the site is briefly unreachable.
        if (cached) return cached.text;
        throw error;
      }
    },
  };
}
