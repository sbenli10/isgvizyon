import { describe, expect, it } from "vitest";
import { safeJsonParse } from "@/lib/safeJson";

describe("safeJsonParse", () => {
  it("returns fallback for malformed JSON instead of throwing", () => {
    expect(safeJsonParse("{bad", [])).toEqual([]);
    expect(safeJsonParse('[{"id":"1"}]', [])).toEqual([{ id: "1" }]);
  });
});
