import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Canvas } from "fabric";
import { setCanvasDimensionsCompat } from "@/components/evacuation-editor/FabricCompat";
import { getUserFacingError, getUserFacingErrorDescription } from "@/lib/userFacingError";

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("evacuation editor Fabric sizing", () => {
  it("uses the Fabric 7 sizing API instead of removed setWidth/setHeight", () => {
    expect(typeof Canvas.prototype.setDimensions).toBe("function");
    expect((Canvas.prototype as { setWidth?: unknown }).setWidth).toBeUndefined();
    expect((Canvas.prototype as { setHeight?: unknown }).setHeight).toBeUndefined();

    const workspace = read("src/components/evacuation-editor/CanvasWorkspace.tsx");
    expect(workspace).toContain("setCanvasDimensionsCompat");
    expect(workspace).not.toMatch(/\.setWidth\(/);
    expect(workspace).not.toMatch(/\.setHeight\(/);
  });

  it("sizes a canvas through setDimensions when setWidth is missing", () => {
    const calls: Array<{ width: number; height: number }> = [];
    const canvas = {
      setDimensions(dimensions: { width: number; height: number }) {
        calls.push(dimensions);
      },
    };

    expect(() => setCanvasDimensionsCompat(canvas, 1100, 680)).not.toThrow();
    expect(calls).toEqual([{ width: 1100, height: 680 }]);
  });

  it("does not present a runtime setWidth failure as a user input error", () => {
    const error = new TypeError("a.setWidth is not a function");
    const details = getUserFacingError(error);
    const description = getUserFacingErrorDescription(error);

    expect(details.code).toBe("unknown");
    expect(details.description).not.toContain("setWidth");
    expect(description).not.toContain("setWidth");
    expect(description).not.toContain("Bilgileri kontrol edip tekrar deneyin.");
  });
});
