# BoothWall with Grok AI Moderation

This example shows how to integrate Grok-powered AI photo moderation and caption generation into your BoothWall deployment.

## Features

- **AI Photo Moderation**: Automatically flag inappropriate content (nudity, violence, offensive material) using Grok's vision capabilities
- **Quality Analysis**: Identify quality issues like blurry, dark, or empty photos
- **AI Caption Suggestions**: Generate fun, contextual captions for guest uploads using Grok
- **Highlight Scoring**: Automatically score photos (0-1) for how visually appealing they are on the wall

## Setup

1. Get an xAI API key from [console.x.ai](https://console.x.ai)

2. Add the API key as a Cloudflare Worker secret:

```bash
wrangler secret put XAI_API_KEY
```

3. Update your Worker to use the Grok workflow:

```typescript
import { createApp, createDb, createGrokWorkflow } from "@boothwall/api/host";

export default {
  fetch(request, env, ctx) {
    const workflow = createGrokWorkflow({
      db: createDb(env.DB),
      wallId: "default",
      grokApiKey: env.XAI_API_KEY,
      grokModel: "grok-2-vision-1212", // Optional: use a specific model
    });

    const app = createApp({
      bindings: env,
      wallId: "default",
      photoWorkflow: workflow,
    });

    return app.fetch(request, env, ctx);
  },
};
```

4. Configure moderation in your `boothwall.config.ts`:

```typescript
export const config = {
  // ... other settings
  smartModeration: {
    enabled: true,
    autoApproveSafe: true, // Auto-approve photos flagged as "safe"
    holdFlagged: true, // Hold flagged photos for manual review
  },
};
```

## Configuration Options

### Smart Moderation Settings

- `enabled`: Enable/disable AI moderation (requires `XAI_API_KEY` to be set)
- `autoApproveSafe`: Automatically approve photos that pass AI safety checks
- `holdFlagged`: Hold flagged photos in pending state for manual review

### Environment Variables

- `XAI_API_KEY` (required): Your xAI API key
- `GROK_MODEL` (optional): Override the default Grok vision model

## Privacy & Safety

- Images are sent to xAI's API only when `smartModeration.enabled` is `true` and `XAI_API_KEY` is configured
- If `XAI_API_KEY` is not set, the system falls back to manual-only moderation
- API timeouts (15 seconds) ensure uploads never hang
- Failed AI checks are treated as "unreviewed" and fall back to your `autoApprove` setting

## AI Features

### Photo Moderation

The AI checks each photo for:

- **Safety flags**: nudity, violence, offensive content
- **Quality issues**: blurry, dark, empty frames

Photos are classified as:

- `safe`: No concerns found, ready for display
- `flagged`: Contains safety concerns, needs host review
- `unreviewed`: AI check failed or timed out, follow manual settings

### Caption Suggestions

For guest uploads without captions, Grok generates:

- Short, fun captions (max 60 characters)
- Event-appropriate tone
- Contextual based on photo content

Hosts can:

- Accept suggested captions as-is
- Edit them in the Control panel
- Ignore them and use guest-provided captions

### Highlight Scoring

Each photo receives a 0-1 score indicating how visually appealing it would be on the wall. The wall UI can use these scores to:

- Prioritize high-quality photos in automatic picks
- Filter out low-quality uploads
- Create better visual variety

## Development

See the [parent Worker example](./worker.ts) for a complete integration example.

## Learn More

- [xAI API Documentation](https://docs.x.ai/)
- [Grok Vision Models](https://docs.x.ai/docs/models)
- [BoothWall Architecture](../../docs/architecture.md)
