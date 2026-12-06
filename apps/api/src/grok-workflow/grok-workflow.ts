import type { PhotoAnalysisDTO, PhotoDTO, WallId, WallSettings } from "@boothwall/shared";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import type { PhotoUploadPlan, PhotoWorkflow } from "@/contracts/runtime";

import { createGrokClient } from "./grok-client";
import type { GrokConfig } from "./grok-types";
import { photoAnalysisRepository } from "./photo-analysis.repository";

export type GrokWorkflowConfig = {
  db: DrizzleD1Database;
  wallId: WallId;
  grokApiKey?: string;
  grokModel?: string;
};

export class GrokPhotoWorkflow implements PhotoWorkflow {
  private readonly db: DrizzleD1Database;
  private readonly wallId: WallId;
  private readonly grokClient: ReturnType<typeof createGrokClient> | null;

  constructor(config: GrokWorkflowConfig) {
    this.db = config.db;
    this.wallId = config.wallId;

    if (config.grokApiKey) {
      const grokConfig: GrokConfig = {
        apiKey: config.grokApiKey,
        model: config.grokModel,
      };
      this.grokClient = createGrokClient(grokConfig);
    } else {
      this.grokClient = null;
    }
  }

  planUpload({ settings }: { settings: WallSettings; hasThumb: boolean }): PhotoUploadPlan {
    const { smartModeration, autoApprove } = settings;

    if (!this.grokClient || !smartModeration.enabled) {
      return {
        approveNow: autoApprove,
      };
    }

    return {
      approveNow: smartModeration.autoApproveSafe ? false : autoApprove,
      observe: async ({ photo, thumb }) => {
        await this.analyzePhoto(photo, thumb);
      },
    };
  }

  get analyses() {
    return {
      forPhotos: async (
        photoIds: readonly string[],
      ): Promise<ReadonlyMap<string, PhotoAnalysisDTO>> => {
        return photoAnalysisRepository.findByPhotoIds(this.db, photoIds);
      },
    };
  }

  private async analyzePhoto(photo: PhotoDTO, thumb?: File): Promise<void> {
    if (!this.grokClient) {
      return;
    }

    try {
      const imageToAnalyze = thumb ?? null;

      if (!imageToAnalyze) {
        console.warn("No image available for Grok analysis", photo.id);
        return;
      }

      const arrayBuffer = await imageToAnalyze.arrayBuffer();
      const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
      const mimeType = imageToAnalyze.type || "image/jpeg";
      const dataUrl = `data:${mimeType};base64,${base64}`;

      const result = await this.grokClient.analyzePhoto(dataUrl, photo.caption ?? undefined);

      const analysis: PhotoAnalysisDTO = {
        verdict: result.verdict,
        flags: result.flags,
        issues: result.issues,
        suggestedTribe: null,
        suggestedCaption: result.suggestedCaption ?? null,
        highlight: result.highlight ?? null,
        analysedAt: new Date().toISOString(),
      };

      await photoAnalysisRepository.save(this.db, {
        photoId: photo.id,
        wallId: this.wallId,
        analysis,
      });
    } catch (error) {
      console.error("Failed to analyze photo with Grok", photo.id, error);
    }
  }
}

export function createGrokWorkflow(config: GrokWorkflowConfig): PhotoWorkflow {
  return new GrokPhotoWorkflow(config);
}
