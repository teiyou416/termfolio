/** Cloudflare Workers entry point. */
import { type Config, ConfigError, loadConfig } from "./config.ts";
import { createContextSource } from "./context.ts";
import { geminiProvider } from "./gemini.ts";
import { createHandler } from "./handler.ts";
import { type Limiter, type LimitResult, MemoryLimiter } from "./limiter.ts";
import { createToolbox } from "./tools.ts";

interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env extends Record<string, unknown> {
  /** Optional Workers Rate Limiting binding, see wrangler.toml. */
  CLIENT_RATE_LIMITER?: RateLimitBinding;
}

/**
 * Per-minute limiting uses the Workers Rate Limiting binding when it is
 * configured, because it counts across all instances of the Worker. Daily
 * limits fall back to in-memory counters, which each instance keeps on its
 * own: they slow abuse down but are not exact. Set a budget at the model
 * provider as the hard cap.
 */
class WorkerLimiter implements Limiter {
  private readonly binding: RateLimitBinding | undefined;
  private readonly memory: MemoryLimiter;

  constructor(binding: RateLimitBinding | undefined, memory: MemoryLimiter) {
    this.binding = binding;
    this.memory = memory;
  }

  async check(clientIP: string): Promise<LimitResult> {
    if (this.binding && !(await this.binding.limit({ key: clientIP })).success) return "client";
    return this.memory.check(clientIP);
  }
}

// Built once per Worker instance so the context cache and counters survive between requests.
let handle: ReturnType<typeof createHandler> | undefined;
let memoryLimiter: MemoryLimiter | undefined;

// Workers' fetch must not be called as a method of another object, which is
// what passing the bare function into an options object would lead to.
const globalFetch: typeof fetch = (input, init) => fetch(input, init);

function setup(env: Env, config: Config) {
  memoryLimiter ??= new MemoryLimiter({
    perMinute: config.ratePerMinute,
    perDay: config.ratePerDay,
    globalPerDay: config.rateGlobalPerDay,
  });
  return createHandler(config, {
    provider: geminiProvider({ apiKey: config.apiKey, model: config.model, baseURL: config.baseURL, fetch: globalFetch }),
    context: createContextSource({
      url: config.contextURL,
      ttlSeconds: config.contextTTLSeconds,
      maxChars: config.maxContextChars,
      fetch: globalFetch,
      now: Date.now,
    }),
    toolbox: createToolbox({
      contextURL: config.contextURL,
      githubUser: config.githubUser,
      githubToken: config.githubToken,
      enabled: config.tools,
      maxChars: config.maxToolChars,
      cacheSeconds: config.toolCacheSeconds,
      fetch: globalFetch,
      now: Date.now,
    }),
    limiter: new WorkerLimiter(env.CLIENT_RATE_LIMITER, memoryLimiter),
    now: Date.now,
    log: (line) => console.log(line),
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!handle) {
      try {
        handle = setup(env, loadConfig(env));
      } catch (error) {
        if (!(error instanceof ConfigError)) throw error;
        console.error(error.message);
        return new Response(JSON.stringify({ error: "unavailable" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    // Set by Cloudflare itself; a client cannot forge it.
    return handle(request, request.headers.get("CF-Connecting-IP") ?? "unknown");
  },
};
