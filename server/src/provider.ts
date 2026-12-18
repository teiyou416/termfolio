export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export interface ProviderRequest {
  system: string;
  messages: ChatMessage[];
  maxOutputTokens: number;
  signal: AbortSignal;
}

/** A model backend: streams the answer as pieces of text. */
export type Provider = (request: ProviderRequest) => AsyncIterable<string>;

/** The model API answered with an error status. */
export class UpstreamError extends Error {
  readonly status: number;
  constructor(status: number, detail: string) {
    super(`upstream status ${status}: ${detail}`);
    this.status = status;
  }
}
