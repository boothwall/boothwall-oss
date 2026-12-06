/**
 * xAI Grok API types (OpenAI-compatible endpoint).
 * API docs: https://docs.x.ai/docs
 */

export type GrokConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
};

export type GrokChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | GrokMessageContent[];
};

export type GrokMessageContent =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type GrokChatRequest = {
  model: string;
  messages: GrokChatMessage[];
  temperature?: number;
  max_tokens?: number;
};

export type GrokChatResponse = {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type GrokError = {
  error: {
    message: string;
    type: string;
    code?: string;
  };
};

export type PhotoModerationResult = {
  verdict: "safe" | "flagged" | "unreviewed";
  flags: Array<"nudity" | "violence" | "offensive">;
  issues: Array<"blurry" | "dark" | "empty">;
  suggestedCaption?: string;
  highlight?: number;
};
