/**
 * Example Cloudflare Worker with Grok-powered AI photo moderation.
 *
 * This Worker integrates xAI's Grok vision API for:
 * - Automatic photo safety moderation
 * - AI-generated caption suggestions
 * - Photo quality analysis and highlight scoring
 *
 * Setup:
 * 1. Get an xAI API key: https://console.x.ai
 * 2. Add it as a secret: wrangler secret put XAI_API_KEY
 * 3. Configure smartModeration in your boothwall.config.ts
 *
 * Privacy: Images are only sent to xAI when XAI_API_KEY is set and
 * smartModeration.enabled is true in your config.
 */

import type { AppBindings } from "@boothwall/api/host";
import { createApp, createDb, createGrokWorkflow } from "@boothwall/api/host";

export interface Env extends AppBindings {
  XAI_API_KEY?: string;
  GROK_MODEL?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Optional: Create Grok workflow only if API key is configured
    const workflow = env.XAI_API_KEY
      ? createGrokWorkflow({
          db: createDb(env.DB),
          wallId: "default",
          grokApiKey: env.XAI_API_KEY,
          grokModel: env.GROK_MODEL, // Optional: defaults to "grok-2-vision-1212"
        })
      : undefined;

    const app = createApp({
      bindings: env,
      wallId: "default",
      // Only pass the workflow if it was created
      // Without a workflow, BoothWall uses manual-only moderation
      ...(workflow && { photoWorkflow: workflow }),
    });

    return app.fetch(request, env, ctx);
  },
};
