import { type Provider, type ProviderEvent, UpstreamError } from "./provider.ts";
import { sseData } from "./sse.ts";

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  /** Without the version path, e.g. https://api.anthropic.com */
  baseURL: string;
  fetch: typeof fetch;
}

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

interface AssistantTurn {
  role: "assistant";
  content: ContentBlock[];
}

interface StreamEvent {
  type?: string;
  index?: number;
  content_block?: { type?: string; id?: string; name?: string };
  delta?: { type?: string; text?: string; partial_json?: string };
  error?: { type?: string; message?: string };
}

interface PendingBlock {
  type: "text" | "tool_use";
  id: string;
  name: string;
  /** Text for a text block, the argument JSON as it streams in for a tool_use block. */
  buffer: string;
}

/** The Anthropic Messages API (Claude). */
export function anthropicProvider(options: AnthropicOptions): Provider {
  return async function* ({ system, messages, tools, toolRound, maxOutputTokens, signal }): AsyncGenerator<ProviderEvent> {
    const chat: unknown[] = messages.map((message) => ({ role: message.role, content: message.text }));
    if (toolRound) {
      const turn = toolRound.modelTurn as AssistantTurn;
      const ids = turn.content.filter((block) => block.type === "tool_use").map((block) => (block as { id: string }).id);
      chat.push(turn, {
        role: "user",
        // Results are in the order of the calls, which is how they find their ids.
        content: toolRound.results.map((result, index) => ({
          type: "tool_result",
          tool_use_id: ids[index],
          content: result.content,
        })),
      });
    }
    const body: Record<string, unknown> = {
      model: options.model,
      max_tokens: maxOutputTokens,
      stream: true,
      system,
      messages: chat,
    };
    if (tools && tools.length > 0) {
      body.tools = tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters }));
      // After a tool round the definitions stay, so the earlier calls still make
      // sense to the API, but the model must answer: one round only.
      body.tool_choice = { type: toolRound ? "none" : "auto" };
    }

    const response = await options.fetch(`${options.baseURL}/v1/messages`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": options.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      throw new UpstreamError(response.status, detail);
    }

    const blocks = new Map<number, PendingBlock>();
    for await (const data of sseData(response.body)) {
      let event: StreamEvent;
      try {
        event = JSON.parse(data);
      } catch {
        continue;
      }
      if (event.type === "error") {
        // An error after the stream has started, e.g. overloaded_error.
        throw new UpstreamError(0, `${event.error?.type ?? "error"}: ${event.error?.message ?? ""}`.slice(0, 500));
      }
      const index = event.index ?? -1;
      if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block?.type === "text" || block?.type === "tool_use") {
          blocks.set(index, { type: block.type, id: block.id ?? "", name: block.name ?? "", buffer: "" });
        }
      } else if (event.type === "content_block_delta") {
        const block = blocks.get(index);
        if (!block) continue;
        if (event.delta?.type === "text_delta" && event.delta.text) {
          block.buffer += event.delta.text;
          yield { type: "text", text: event.delta.text };
        } else if (event.delta?.type === "input_json_delta" && event.delta.partial_json) {
          block.buffer += event.delta.partial_json;
        }
      }
    }

    const content: ContentBlock[] = [];
    const calls: { name: string; args: Record<string, unknown> }[] = [];
    for (const block of [...blocks.entries()].sort(([a], [b]) => a - b).map(([, block]) => block)) {
      if (block.type === "text") {
        if (block.buffer) content.push({ type: "text", text: block.buffer });
      } else if (block.name) {
        let args: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(block.buffer || "{}");
          if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) args = parsed;
        } catch {
          // Malformed arguments reach the tool as none, and it reports what is missing.
        }
        content.push({ type: "tool_use", id: block.id || `toolu_${calls.length}`, name: block.name, input: args });
        calls.push({ name: block.name, args });
      }
    }
    if (calls.length === 0) return;
    for (const call of calls) yield { type: "tool_call", call };
    yield { type: "model_turn", modelTurn: { role: "assistant", content } satisfies AssistantTurn };
  };
}
