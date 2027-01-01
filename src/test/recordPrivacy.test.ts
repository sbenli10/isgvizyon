import { expect, it } from "vitest";
import { maskIdentity, redactIdentity } from "@/lib/recordPrivacy";

it("masks all but the last two digits and hides malformed values", () => {
  expect(maskIdentity("00000000001")).toBe("•••••••••01");
  expect(maskIdentity("123")).not.toContain("123");
  expect(maskIdentity(null)).toBe("—");
});

it("removes formatted and unformatted identifiers from errors", () => {
  expect(redactIdentity("Hata: 000 000 000 00, 00000000001")).toBe("Hata: •••••••••••, •••••••••••");
  expect(redactIdentity("Satır 10")).toBe("Satır 10");
});
