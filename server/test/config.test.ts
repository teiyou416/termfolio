import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, loadConfig } from "../src/config.ts";

const SITE = { SITE_URL: "https://example.org" };

test("Gemini is the default provider", () => {
  const config = loadConfig({ ...SITE, GEMINI_API_KEY: "g" });
  assert.equal(config.provider, "gemini");
  assert.equal(config.model, "gemini-flash-lite-latest");
});

test("an Anthropic key alone selects the anthropic provider", () => {
  const config = loadConfig({ ...SITE, ANTHROPIC_API_KEY: "a" });
  assert.equal(config.provider, "anthropic");
  assert.equal(config.apiKey, "a");
  assert.equal(config.baseURL, "https://api.anthropic.com");
  assert.equal(config.model, "claude-haiku-5-5");
});

test("ANTHROPIC_BASE_URL and MODEL override the defaults", () => {
  const config = loadConfig({ ...SITE, PROVIDER: "anthropic", ANTHROPIC_API_KEY: "a", ANTHROPIC_BASE_URL: "https://proxy.test/", MODEL: "m" });
  assert.equal(config.baseURL, "https://proxy.test");
  assert.equal(config.model, "m");
});

test("an OpenAI-style key or base URL selects the openai provider", () => {
  assert.equal(loadConfig({ ...SITE, OPENAI_API_KEY: "o", MODEL: "m" }).provider, "openai");
  assert.equal(loadConfig({ ...SITE, OPENAI_BASE_URL: "http://localhost:11434/v1", MODEL: "m" }).provider, "openai");
});

test("PROVIDER wins over the keys present", () => {
  const config = loadConfig({ ...SITE, PROVIDER: "openai", GEMINI_API_KEY: "g", OPENAI_API_KEY: "o", MODEL: "m" });
  assert.equal(config.provider, "openai");
  assert.equal(config.apiKey, "o");
});

test("a missing key is named in the error, per provider", () => {
  assert.throws(() => loadConfig({ ...SITE, PROVIDER: "anthropic" }), /ANTHROPIC_API_KEY/);
  assert.throws(() => loadConfig({ ...SITE }), /GEMINI_API_KEY/);
});

test("an unknown provider is rejected", () => {
  assert.throws(() => loadConfig({ ...SITE, PROVIDER: "nope" }), ConfigError);
});
