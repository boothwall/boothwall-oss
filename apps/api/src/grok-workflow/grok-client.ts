import type {
  GrokChatRequest,
  GrokChatResponse,
  GrokConfig,
  GrokError,
  PhotoModerationResult,
} from "./grok-types";

const DEFAULT_MODEL = "grok-2-vision-1212";
const DEFAULT_BASE_URL = "https://api.x.ai/v1";
const DEFAULT_TIMEOUT_MS = 15000;

export class GrokClient {
  private readonly config: Required<GrokConfig>;

  constructor(config: GrokConfig) {
    this.config = {
      apiKey: config.apiKey,
      model: config.model ?? DEFAULT_MODEL,
      baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
      timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    };
  }

  async analyzePhoto(imageDataUrl: string, caption?: string): Promise<PhotoModerationResult> {
    const systemPrompt = `You are a photo moderator for a live event photo wall. Analyze the photo and respond with a JSON object (no markdown, just raw JSON) with these fields:
- "safe" (boolean): true if the photo is appropriate for a public event display
- "flags" (array): any of ["nudity", "violence", "offensive"] that apply
- "issues" (array): any of ["blurry", "dark", "empty"] that apply
- "caption" (string, optional): if no caption was provided, suggest a fun, short caption (max 60 chars)
- "highlight" (number 0-1): how visually appealing/engaging this photo is for display

Be lenient with photo quality issues but strict with safety concerns.`;

    const userPrompt = caption
      ? `Analyze this photo with caption: "${caption}"`
      : "Analyze this photo and suggest a caption.";

    const request: GrokChatRequest = {
      model: this.config.model,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: userPrompt },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
      temperature: 0.3,
      max_tokens: 300,
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);

      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = (await response.json().catch(() => ({}))) as GrokError;
        throw new Error(
          `Grok API error: ${errorData.error?.message ?? response.statusText} (${response.status})`,
        );
      }

      const data = (await response.json()) as GrokChatResponse;
      const content = data.choices[0]?.message?.content;

      if (!content) {
        throw new Error("Grok API returned empty response");
      }

      const result = JSON.parse(content);

      return {
        verdict: result.safe ? "safe" : result.flags.length > 0 ? "flagged" : "unreviewed",
        flags: result.flags ?? [],
        issues: result.issues ?? [],
        suggestedCaption: !caption && result.caption ? result.caption : undefined,
        highlight: typeof result.highlight === "number" ? result.highlight : undefined,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        console.warn("Grok API request timed out");
        return { verdict: "unreviewed", flags: [], issues: [] };
      }
      console.error("Grok API request failed:", error);
      return { verdict: "unreviewed", flags: [], issues: [] };
    }
  }
}

export function createGrokClient(config: GrokConfig): GrokClient {
  return new GrokClient(config);
}
