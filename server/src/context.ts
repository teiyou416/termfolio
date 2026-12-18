/** Loads the site's llms.txt over HTTP and caches it for a while. */
export interface ContextSource {
  load(): Promise<string>;
}

export interface ContextOptions {
  url: string;
  ttlSeconds: number;
  maxChars: number;
  fetch: typeof fetch;
  now: () => number;
}

export function createContextSource(options: ContextOptions): ContextSource {
  let cached: { text: string; at: number } | undefined;
  let pending: Promise<string> | undefined;

  async function refresh(): Promise<string> {
    const response = await options.fetch(options.url, { headers: { Accept: "text/plain" } });
    if (!response.ok) throw new Error(`context fetch failed with status ${response.status}`);
    const text = (await response.text()).trim();
    if (text === "") throw new Error("context is empty");
    // Static hosts often answer a missing file with the home page and status 200.
    if (/^<(!doctype|html)/i.test(text)) throw new Error("context URL returned an HTML page, not llms.txt");
    cached = { text: text.slice(0, options.maxChars), at: options.now() };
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
