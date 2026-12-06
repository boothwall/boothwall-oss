import type { PhotoAnalysisDTO } from "@boothwall/shared";
import { eq, inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { photoAnalysis } from "@/db/schema";

export type SavePhotoAnalysis = {
  photoId: string;
  wallId: string;
  analysis: PhotoAnalysisDTO;
};

export const photoAnalysisRepository = {
  async save(
    db: DrizzleD1Database,
    { photoId, wallId, analysis }: SavePhotoAnalysis,
  ): Promise<void> {
    await db
      .insert(photoAnalysis)
      .values({
        photoId,
        wallId,
        verdict: analysis.verdict,
        flags: JSON.stringify(analysis.flags),
        issues: JSON.stringify(analysis.issues),
        suggestedTribe: analysis.suggestedTribe,
        suggestedCaption: analysis.suggestedCaption,
        highlight: analysis.highlight,
        analysedAt: new Date(analysis.analysedAt),
      })
      .onConflictDoUpdate({
        target: photoAnalysis.photoId,
        set: {
          verdict: analysis.verdict,
          flags: JSON.stringify(analysis.flags),
          issues: JSON.stringify(analysis.issues),
          suggestedTribe: analysis.suggestedTribe,
          suggestedCaption: analysis.suggestedCaption,
          highlight: analysis.highlight,
          analysedAt: new Date(analysis.analysedAt),
        },
      });
  },

  async findByPhotoIds(
    db: DrizzleD1Database,
    photoIds: readonly string[],
  ): Promise<ReadonlyMap<string, PhotoAnalysisDTO>> {
    if (photoIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select()
      .from(photoAnalysis)
      .where(inArray(photoAnalysis.photoId, [...photoIds]));

    const map = new Map<string, PhotoAnalysisDTO>();

    for (const row of rows) {
      map.set(row.photoId, {
        verdict: row.verdict as PhotoAnalysisDTO["verdict"],
        flags: JSON.parse(row.flags) as PhotoAnalysisDTO["flags"],
        issues: JSON.parse(row.issues) as PhotoAnalysisDTO["issues"],
        suggestedTribe: row.suggestedTribe as PhotoAnalysisDTO["suggestedTribe"],
        suggestedCaption: row.suggestedCaption,
        highlight: row.highlight ?? null,
        analysedAt: new Date(row.analysedAt).toISOString(),
      });
    }

    return map;
  },

  async findByPhotoId(db: DrizzleD1Database, photoId: string): Promise<PhotoAnalysisDTO | null> {
    const rows = await db
      .select()
      .from(photoAnalysis)
      .where(eq(photoAnalysis.photoId, photoId))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
      verdict: row.verdict as PhotoAnalysisDTO["verdict"],
      flags: JSON.parse(row.flags) as PhotoAnalysisDTO["flags"],
      issues: JSON.parse(row.issues) as PhotoAnalysisDTO["issues"],
      suggestedTribe: row.suggestedTribe as PhotoAnalysisDTO["suggestedTribe"],
      suggestedCaption: row.suggestedCaption,
      highlight: row.highlight ?? null,
      analysedAt: new Date(row.analysedAt).toISOString(),
    };
  },
};
