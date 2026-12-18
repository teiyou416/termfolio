/** Settings of one termfolio backend, read from environment variables. */
export interface Config {
  apiKey: string;
  model: string;
  baseURL: string;
  /** Where the site publishes its llms.txt, the agent's knowledge base. */
  contextURL: string;
  /** Page origins allowed to call the endpoint, e.g. https://alice.github.io */
  origins: Set<string>;
  maxInputChars: number;
  maxMessages: number;
  maxOutputTokens: number;
  maxContextChars: number;
  contextTTLSeconds: number;
  /** Tool names to offer. A tool that lacks its own settings is left out anyway. */
  tools: Set<string>;
  /** GitHub account for the github_repo tool; empty disables it. */
  githubUser: string;
  githubToken: string;
  maxToolCalls: number;
  maxToolChars: number;
  toolTimeoutMs: number;
  toolCacheSeconds: number;
  ratePerMinute: number;
  ratePerDay: number;
  rateGlobalPerDay: number;
}

export class ConfigError extends Error {}

type Env = Record<string, unknown>;

function text(env: Env, key: string, fallback = ""): string {
  const value = env[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

function positiveInt(env: Env, key: string, fallback: number): number {
  const n = Number.parseInt(text(env, key), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: Env): Config {
  const config: Config = {
    apiKey: text(env, "GEMINI_API_KEY"),
    model: text(env, "MODEL", "gemini-flash-lite-latest"),
    baseURL: text(env, "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com").replace(/\/+$/, ""),
    contextURL: text(env, "CONTEXT_URL"),
    origins: new Set(
      text(env, "ALLOWED_ORIGINS")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean),
    ),
    maxInputChars: positiveInt(env, "MAX_INPUT_CHARS", 500),
    maxMessages: positiveInt(env, "MAX_MESSAGES", 20),
    maxOutputTokens: positiveInt(env, "MAX_OUTPUT_TOKENS", 1024),
    maxContextChars: positiveInt(env, "MAX_CONTEXT_CHARS", 60_000),
    contextTTLSeconds: positiveInt(env, "CONTEXT_TTL_SECONDS", 300),
    tools: new Set(
      text(env, "TOOLS", "read_page,github_repo")
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name !== "" && name !== "none"),
    ),
    githubUser: text(env, "GITHUB_USER"),
    githubToken: text(env, "GITHUB_TOKEN"),
    maxToolCalls: positiveInt(env, "MAX_TOOL_CALLS", 3),
    maxToolChars: positiveInt(env, "MAX_TOOL_CHARS", 6000),
    toolTimeoutMs: positiveInt(env, "TOOL_TIMEOUT_MS", 2500),
    toolCacheSeconds: positiveInt(env, "TOOL_CACHE_SECONDS", 600),
    ratePerMinute: positiveInt(env, "RATE_PER_MINUTE", 10),
    ratePerDay: positiveInt(env, "RATE_PER_DAY", 50),
    rateGlobalPerDay: positiveInt(env, "RATE_GLOBAL_PER_DAY", 1000),
  };
  const missing = [
    ["GEMINI_API_KEY", config.apiKey],
    ["CONTEXT_URL", config.contextURL],
    ["ALLOWED_ORIGINS", config.origins.size > 0 ? "set" : ""],
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) throw new ConfigError(`missing configuration: ${missing.join(", ")}`);
  return config;
}
