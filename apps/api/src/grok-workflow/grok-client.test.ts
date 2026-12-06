import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createGrokClient } from "./grok-client";
import type { GrokChatResponse } from "./grok-types";

describe("GrokClient", () => {
  const mockFetch = vi.fn();
  global.fetch = mockFetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("analyzes a safe photo successfully", async () => {
    const mockResponse: GrokChatResponse = {
      id: "test-id",
      object: "chat.completion",
      created: Date.now(),
      model: "grok-2-vision-1212",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              safe: true,
              flags: [],
              issues: [],
              caption: "Great photo!",
              highlight: 0.85,
            }),
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
        total_tokens: 150,
      },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const client = createGrokClient({ apiKey: "test-key" });
    const result = await client.analyzePhoto("data:image/jpeg;base64,test", "Test caption");

    expect(result).toEqual({
      verdict: "safe",
      flags: [],
      issues: [],
      suggestedCaption: undefined,
      highlight: 0.85,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.x.ai/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-key",
        }),
      }),
    );
  });

  it("flags an inappropriate photo", async () => {
    const mockResponse: GrokChatResponse = {
      id: "test-id",
      object: "chat.completion",
      created: Date.now(),
      model: "grok-2-vision-1212",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              safe: false,
              flags: ["offensive"],
              issues: ["blurry"],
              highlight: 0.2,
            }),
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
        total_tokens: 150,
      },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const client = createGrokClient({ apiKey: "test-key" });
    const result = await client.analyzePhoto("data:image/jpeg;base64,test");

    expect(result).toEqual({
      verdict: "flagged",
      flags: ["offensive"],
      issues: ["blurry"],
      suggestedCaption: undefined,
      highlight: 0.2,
    });
  });

  it("suggests caption when none provided", async () => {
    const mockResponse: GrokChatResponse = {
      id: "test-id",
      object: "chat.completion",
      created: Date.now(),
      model: "grok-2-vision-1212",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              safe: true,
              flags: [],
              issues: [],
              caption: "Fun at the event!",
              highlight: 0.75,
            }),
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
        total_tokens: 150,
      },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const client = createGrokClient({ apiKey: "test-key" });
    const result = await client.analyzePhoto("data:image/jpeg;base64,test");

    expect(result.suggestedCaption).toBe("Fun at the event!");
  });

  it("returns unreviewed on API error", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: async () => ({
        error: { message: "API error", type: "server_error" },
      }),
    });

    const client = createGrokClient({ apiKey: "test-key" });
    const result = await client.analyzePhoto("data:image/jpeg;base64,test");

    expect(result).toEqual({
      verdict: "unreviewed",
      flags: [],
      issues: [],
    });
  });

  it("returns unreviewed on timeout", async () => {
    mockFetch.mockImplementation(
      () =>
        new Promise((_, reject) => {
          const error = new Error("The operation was aborted");
          error.name = "AbortError";
          setTimeout(() => reject(error), 10);
        }),
    );

    const client = createGrokClient({ apiKey: "test-key", timeoutMs: 100 });
    const result = await client.analyzePhoto("data:image/jpeg;base64,test");

    expect(result).toEqual({
      verdict: "unreviewed",
      flags: [],
      issues: [],
    });
  });

  it("uses custom model and base URL", async () => {
    const mockResponse: GrokChatResponse = {
      id: "test-id",
      object: "chat.completion",
      created: Date.now(),
      model: "custom-model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              safe: true,
              flags: [],
              issues: [],
              highlight: 0.5,
            }),
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
        total_tokens: 150,
      },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const client = createGrokClient({
      apiKey: "test-key",
      model: "custom-model",
      baseUrl: "https://custom.api",
    });

    await client.analyzePhoto("data:image/jpeg;base64,test");

    expect(mockFetch).toHaveBeenCalledWith(
      "https://custom.api/chat/completions",
      expect.objectContaining({
        body: expect.stringContaining('"model":"custom-model"'),
      }),
    );
  });
});
