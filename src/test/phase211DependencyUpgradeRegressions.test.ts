import { describe, expect, it, vi } from "vitest";
import { adepPlanDataSchema, DEFAULT_ADEP_PLAN_DATA, mergeADEPPlanData } from "@/lib/adepPlanSchema";
import { aiCapaAnalysisSchema } from "@/lib/aiCapaContract";
import {
  bringObjectToFrontCompat,
  DENETRON_CUSTOM_FABRIC_PROPS,
  Fabric,
  FabricCtors,
  getPointerCompat,
  groupActiveSelectionCompat,
  isActiveSelectionCompat,
  isGroupCompat,
  sendObjectToBackCompat,
  ungroupSelectionCompat,
} from "@/components/evacuation-editor/FabricCompat";

describe("Faz 2.11 — Upgraded production dependency regressions (Zod v4, Fabric v7, React Router v7)", () => {
  it("preserves nested defaults in adepPlanDataSchema under Zod v4", () => {
    const parsed = adepPlanDataSchema.parse({});
    expect(parsed.genel_bilgiler.plan_basligi).toBe("ACİL DURUM PLANI");
    expect(parsed.firma_bilgileri.tehlike_sinifi).toBe("Tehlikeli");
    expect(parsed.firma_bilgileri.calisan_sayisi).toBe(0);
    expect(parsed.ekipler.sondurme.uyeler).toEqual([]);
    expect(DEFAULT_ADEP_PLAN_DATA.dokuman_bilgileri.plan_basligi).toBe("ACİL DURUM PLANI");

    const merged = mergeADEPPlanData({
      firma_bilgileri: { unvan: "Örnek A.Ş.", calisan_sayisi: 42, tehlike_sinifi: "Çok Tehlikeli" },
      malzeme_envanteri: [{ equipment_name: "Yangın Tüpü", quantity: "4" }],
    });
    expect(merged.firma_bilgileri.unvan).toBe("Örnek A.Ş.");
    expect(merged.firma_bilgileri.calisan_sayisi).toBe(42);
    expect(merged.malzeme_envanteri).toEqual([
      { equipment_name: "Yangın Tüpü", quantity: "4", location: "" },
    ]);
  });

  it("validates strict AI CAPA analysis contracts under Zod v4", () => {
    const valid = aiCapaAnalysisSchema.safeParse({
      success: true,
      mode: "ai-capa-storage",
      analysisId: "550e8400-e29b-41d4-a716-446655440000",
      modelVersion: "gemini-2.5-flash",
      analyzedAt: "2026-12-27T18:00:00.000Z",
      warning: "",
      suggestions: [
        {
          suggestionId: "550e8400-e29b-41d4-a716-446655440001",
          findingDescription: "Açık elektrik panosu tespit edildi",
          riskDescription: "Elektrik çarpması ve ark parlaması riski",
          correctiveAction: "Pano kapağı kilitlenmeli ve uyarı levhası asılmalıdır",
          suggestedPriority: "Kritik",
          confidence: 0.94,
          sourcePhotoPath: "org-1/findings/photo-01.jpg",
          warnings: [],
        },
      ],
    });
    expect(valid.success).toBe(true);

    const invalidExtraKey = aiCapaAnalysisSchema.safeParse({
      success: true,
      mode: "ai-capa-storage",
      analysisId: "not-a-uuid",
      modelVersion: "gemini-2.5-flash",
      analyzedAt: "invalid-date",
      warning: "",
      suggestions: [],
      unexpected: true,
    });
    expect(invalidExtraKey.success).toBe(false);
  });

  it("configures Fabric v7 compatibility defaults, constructors, z-order, pointer, and group helpers", () => {
    expect(typeof FabricCtors.Canvas).toBe("function");
    expect(typeof FabricCtors.Rect).toBe("function");
    expect(typeof FabricCtors.Group).toBe("function");
    expect(typeof FabricCtors.ActiveSelection).toBe("function");
    expect(typeof FabricCtors.Image).toBe("function");

    expect(Fabric?.FabricObject?.ownDefaults?.originX).toBe("left");
    expect(Fabric?.FabricObject?.ownDefaults?.originY).toBe("top");
    for (const prop of DENETRON_CUSTOM_FABRIC_PROPS) {
      expect(Fabric?.FabricObject?.customProperties).toContain(prop);
    }

    expect(isActiveSelectionCompat({ type: "activeselection" })).toBe(true);
    expect(isActiveSelectionCompat({ type: "activeSelection" })).toBe(true);
    expect(isGroupCompat({ type: "group" })).toBe(true);
    expect(isGroupCompat({ type: "Group" })).toBe(true);

    const sendObjectToBack = vi.fn();
    const bringObjectToFront = vi.fn();
    const getScenePoint = vi.fn(() => ({ x: 120, y: 240 }));
    const mockCanvas = {
      sendObjectToBack,
      bringObjectToFront,
      getScenePoint,
      discardActiveObject: vi.fn(),
      remove: vi.fn(),
      add: vi.fn(),
      setActiveObject: vi.fn(),
      fire: vi.fn(),
    };
    const obj = new FabricCtors.Rect({ left: 10, top: 20, width: 50, height: 30 });
    sendObjectToBackCompat(mockCanvas, obj);
    bringObjectToFrontCompat(mockCanvas, obj);
    expect(sendObjectToBack).toHaveBeenCalledWith(obj);
    expect(bringObjectToFront).toHaveBeenCalledWith(obj);
    expect(getPointerCompat(mockCanvas, {})).toEqual({ x: 120, y: 240 });

    const r1 = new FabricCtors.Rect({ left: 0, top: 0, width: 20, height: 20 });
    const r2 = new FabricCtors.Rect({ left: 30, top: 0, width: 20, height: 20 });
    const group = groupActiveSelectionCompat(mockCanvas, {
      type: "activeselection",
      getObjects: () => [r1, r2],
    });
    expect(group).toBeTruthy();
    expect(mockCanvas.add).toHaveBeenCalledWith(group);

    const ungrouped = ungroupSelectionCompat(mockCanvas, group);
    expect(ungrouped).toBeTruthy();
    expect(mockCanvas.remove).toHaveBeenCalledWith(group);
  });
});
