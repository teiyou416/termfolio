/** Settings of one termfolio backend, read from environment variables. */
export interface Config {
  /** Which API the model is reached through. */
  provider: "gemini" | "openai" | "anthropic";
  apiKey: string;
  model: string;
  baseURL: string;
  /** The page the agent answers from: the site's home page, unless CONTEXT_URL names another address. */
  contextURL: string;
  /** The site's termfolio.json, read for its "notes"; empty without SITE_URL. */
  notesURL: string;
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

const PROVIDERS: Config["provider"][] = ["gemini", "anthropic", "openai"];

const PROVIDER_SETTINGS: Record<Config["provider"], { keyName: string; baseURLName: string; defaultBaseURL: string; defaultModel: string }> = {
  gemini: {
    keyName: "GEMINI_API_KEY",
    baseURLName: "GEMINI_BASE_URL",
    defaultBaseURL: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-flash-lite-latest",
  },
  anthropic: {
    keyName: "ANTHROPIC_API_KEY",
    baseURLName: "ANTHROPIC_BASE_URL",
    defaultBaseURL: "https://api.anthropic.com",
    defaultModel: "claude-haiku-5-5",
  },
  // Any OpenAI-compatible API, so there is no sensible default model.
  openai: { keyName: "OPENAI_API_KEY", baseURLName: "OPENAI_BASE_URL", defaultBaseURL: "https://api.openai.com/v1", defaultModel: "" },
};

type Env = Record<string, unknown>;

function text(env: Env, key: string, fallback = ""): string {
  const value = env[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

function positiveInt(env: Env, key: string, fallback: number): number {
  const n = Number.parseInt(text(env, key), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** SITE_URL as a URL, or undefined when it is unset. */
function siteURL(env: Env): URL | undefined {
  const value = text(env, "SITE_URL");
  if (value === "") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url;
  } catch {
    // reported below
  }
  throw new ConfigError(`SITE_URL is not a web address: ${value}`);
}

export function loadConfig(env: Env): Config {
  // SITE_URL alone is enough: its home page and the notes in its termfolio.json are what the agent
  // knows, and its origin may call the endpoint.
  // CONTEXT_URL and ALLOWED_ORIGINS override either part.
  const site = siteURL(env);
  const siteFolder = site ? new URL(site.pathname.endsWith("/") ? site.href : `${site.href}/`) : undefined;
  const explicitContext = text(env, "CONTEXT_URL");
  // PROVIDER is optional. Without it the provider follows the keys present: Gemini first, then
  // Anthropic, then an OpenAI-style key or base URL; with none of them it is Gemini.
  const named = text(env, "PROVIDER").toLowerCase();
  if (named !== "" && !PROVIDERS.includes(named as Config["provider"])) {
    throw new ConfigError(`unknown PROVIDER: ${named} (use ${PROVIDERS.join(", ")})`);
  }
  const openaiConfigured = text(env, "OPENAI_API_KEY") !== "" || text(env, "OPENAI_BASE_URL") !== "";
  const provider: Config["provider"] =
    (named as Config["provider"]) ||
    (text(env, "GEMINI_API_KEY") !== "" ? "gemini" : text(env, "ANTHROPIC_API_KEY") !== "" ? "anthropic" : openaiConfigured ? "openai" : "gemini");
  const settings = PROVIDER_SETTINGS[provider];

  const config: Config = {
    provider,
    apiKey: text(env, settings.keyName),
    model: text(env, "MODEL", settings.defaultModel),
    baseURL: text(env, settings.baseURLName, settings.defaultBaseURL).replace(/\/+$/, ""),
    contextURL: explicitContext || (siteFolder?.href ?? ""),
    notesURL: text(env, "NOTES_URL") || (siteFolder ? new URL("termfolio.json", siteFolder).href : ""),
    origins: new Set(
      text(env, "ALLOWED_ORIGINS", site?.origin ?? "")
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
  // A local server such as Ollama needs no key; the hosted APIs do.
  const keyOptional = provider === "openai" && text(env, "OPENAI_BASE_URL") !== "";
  const missing = [
    [settings.keyName, config.apiKey || (keyOptional ? "optional" : "")],
    ["MODEL", config.model],
    ["SITE_URL (or CONTEXT_URL and ALLOWED_ORIGINS)", config.contextURL !== "" && config.origins.size > 0 ? "set" : ""],
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) throw new ConfigError(`missing configuration: ${missing.join(", ")}`);
  return config;
}
