import { type Provider, UpstreamError } from "./provider.ts";
import { sseData } from "./sse.ts";

export interface GeminiOptions {
  apiKey: string;
  model: string;
  baseURL: string;
  fetch: typeof fetch;
}

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

export function geminiProvider(options: GeminiOptions): Provider {
  return async function* ({ system, messages, maxOutputTokens, signal }) {
    const url = `${options.baseURL}/v1beta/models/${encodeURIComponent(options.model)}:streamGenerateContent?alt=sse`;
    const response = await options.fetch(url, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": options.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.text }],
        })),
        generationConfig: { maxOutputTokens, temperature: 0.3 },
      }),
    });
    if (!response.ok || !response.body) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      throw new UpstreamError(response.status, detail);
    }
    for await (const data of sseData(response.body)) {
      let chunk: GeminiChunk;
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      for (const candidate of chunk.candidates ?? []) {
        for (const part of candidate.content?.parts ?? []) {
          if (part.text && !part.thought) yield part.text;
        }
      }
    }
  };
}
