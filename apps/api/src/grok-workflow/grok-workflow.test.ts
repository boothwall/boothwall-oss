import { DEFAULT_SETTINGS, type PhotoDTO } from "@boothwall/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createGrokClient } from "./grok-client";
import { createGrokWorkflow } from "./grok-workflow";
import { photoAnalysisRepository } from "./photo-analysis.repository";

vi.mock("./grok-client");
vi.mock("./photo-analysis.repository");

import type { createDb } from "@/db/client";

describe("GrokPhotoWorkflow", () => {
  const mockDb = {} as unknown as ReturnType<typeof createDb>;
  const wallId = "default";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createGrokClient).mockReturnValue({
      analyzePhoto: vi.fn().mockResolvedValue({
        verdict: "safe",
        flags: [],
        issues: [],
      }),
    } as unknown as ReturnType<typeof createGrokClient>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("when Grok API key is not configured", () => {
    it("returns standard approval plan without observation", () => {
      const workflow = createGrokWorkflow({ db: mockDb, wallId });
      const plan = workflow.planUpload({
        settings: { ...DEFAULT_SETTINGS, autoApprove: true },
        hasThumb: true,
      });

      expect(plan.approveNow).toBe(true);
      expect(plan.observe).toBeUndefined();
    });

    it("respects autoApprove setting when disabled", () => {
      const workflow = createGrokWorkflow({ db: mockDb, wallId });
      const plan = workflow.planUpload({
        settings: { ...DEFAULT_SETTINGS, autoApprove: false },
        hasThumb: true,
      });

      expect(plan.approveNow).toBe(false);
      expect(plan.observe).toBeUndefined();
    });
  });

  describe("when Grok API key is configured", () => {
    it("returns observation plan when smartModeration is enabled", () => {
      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          smartModeration: { enabled: true, autoApproveSafe: true, holdFlagged: true },
        },
        hasThumb: true,
      });

      expect(plan.approveNow).toBe(false);
      expect(plan.observe).toBeDefined();
    });

    it("holds photos for review when autoApproveSafe is true", () => {
      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          autoApprove: true,
          smartModeration: { enabled: true, autoApproveSafe: true, holdFlagged: true },
        },
        hasThumb: true,
      });

      expect(plan.approveNow).toBe(false);
    });

    it("follows autoApprove when autoApproveSafe is false", () => {
      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          autoApprove: true,
          smartModeration: { enabled: true, autoApproveSafe: false, holdFlagged: true },
        },
        hasThumb: true,
      });

      expect(plan.approveNow).toBe(true);
      expect(plan.observe).toBeDefined();
    });

    it("does not add observation when smartModeration is disabled", () => {
      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          smartModeration: { enabled: false, autoApproveSafe: false, holdFlagged: false },
        },
        hasThumb: true,
      });

      expect(plan.observe).toBeUndefined();
    });

    it("analyzes photo and stores result", async () => {
      const mockClient = {
        analyzePhoto: vi.fn().mockResolvedValue({
          verdict: "safe",
          flags: [],
          issues: [],
          suggestedCaption: "Great photo!",
          highlight: 0.8,
        }),
      };

      vi.mocked(createGrokClient).mockReturnValue(
        mockClient as unknown as ReturnType<typeof createGrokClient>,
      );
      vi.mocked(photoAnalysisRepository.save).mockResolvedValue();

      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          smartModeration: { enabled: true, autoApproveSafe: true, holdFlagged: true },
        },
        hasThumb: true,
      });

      const photo: PhotoDTO = {
        id: "photo-123",
        status: "pending",
        caption: null,
        tribe: "fire-tv",
        imageUrl: "https://api.test/image",
        thumbUrl: "https://api.test/thumb",
        createdAt: "2026-12-06T10:00:00.000Z",
      };

      const thumb = new File(["thumb"], "thumb.jpg", { type: "image/jpeg" });

      await plan.observe?.({ photo, thumb });

      expect(mockClient.analyzePhoto).toHaveBeenCalled();
      expect(photoAnalysisRepository.save).toHaveBeenCalledWith(mockDb, {
        photoId: "photo-123",
        wallId: "default",
        analysis: expect.objectContaining({
          verdict: "safe",
          flags: [],
          issues: [],
          suggestedCaption: "Great photo!",
          highlight: 0.8,
        }),
      });
    });

    it("handles analysis errors gracefully", async () => {
      const mockClient = {
        analyzePhoto: vi.fn().mockRejectedValue(new Error("API error")),
      };

      vi.mocked(createGrokClient).mockReturnValue(
        mockClient as unknown as ReturnType<typeof createGrokClient>,
      );
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const plan = workflow.planUpload({
        settings: {
          ...DEFAULT_SETTINGS,
          smartModeration: { enabled: true, autoApproveSafe: true, holdFlagged: true },
        },
        hasThumb: true,
      });

      const photo: PhotoDTO = {
        id: "photo-123",
        status: "pending",
        caption: null,
        tribe: "fire-tv",
        imageUrl: "https://api.test/image",
        thumbUrl: "https://api.test/thumb",
        createdAt: "2026-12-06T10:00:00.000Z",
      };

      const thumb = new File(["thumb"], "thumb.jpg", { type: "image/jpeg" });

      await plan.observe?.({ photo, thumb });

      expect(consoleError).toHaveBeenCalled();
      expect(photoAnalysisRepository.save).not.toHaveBeenCalled();

      consoleError.mockRestore();
    });

    it("retrieves analyses for multiple photos", async () => {
      const mockAnalyses = new Map([
        [
          "photo-1",
          {
            verdict: "safe" as const,
            flags: [],
            issues: [],
            suggestedTribe: null,
            suggestedCaption: null,
            highlight: 0.9,
            analysedAt: "2026-12-06T10:00:00.000Z",
          },
        ],
        [
          "photo-2",
          {
            verdict: "flagged" as const,
            flags: ["offensive" as const],
            issues: [],
            suggestedTribe: null,
            suggestedCaption: null,
            highlight: 0.1,
            analysedAt: "2026-12-06T10:01:00.000Z",
          },
        ],
      ]);

      vi.mocked(photoAnalysisRepository.findByPhotoIds).mockResolvedValue(mockAnalyses);

      const workflow = createGrokWorkflow({
        db: mockDb,
        wallId,
        grokApiKey: "test-key",
      });

      const result = await workflow.analyses!.forPhotos(["photo-1", "photo-2"]);

      expect(result).toEqual(mockAnalyses);
      expect(photoAnalysisRepository.findByPhotoIds).toHaveBeenCalledWith(mockDb, [
        "photo-1",
        "photo-2",
      ]);
    });
  });
});
