import { describe, expect, it } from "vitest";
import { buildCertificateLogoPath } from "@/lib/certificateStoragePath";

describe("certificate storage path", () => {
  it("scopes new logo uploads to the signed-in user without dropping the legacy prefix", () => {
    expect(buildCertificateLogoPath("user-1", "logo.png")).toBe("logos/user-1/logo.png");
  });

  it("rejects uploads when the session user is missing", () => {
    expect(() => buildCertificateLogoPath("  ", "logo.png")).toThrow("Oturum gerekli");
  });
});
