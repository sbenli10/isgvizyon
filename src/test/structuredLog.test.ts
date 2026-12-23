import { describe, expect, it } from "vitest";
import { sanitizeLogContext } from "@/lib/structuredLog";

describe("structured log sanitization", () => {
  it("redacts tokens, passwords and emails", () => {
    const sanitized = sanitizeLogContext({
      route: "/dashboard",
      password: "secret",
      access_token: "abc",
      email: "user@example.com",
      nested: { authorization: "Bearer abc.def" },
    });

    expect(sanitized.route).toBe("/dashboard");
    expect(sanitized.password).toBe("[redacted]");
    expect(sanitized.access_token).toBe("[redacted]");
    expect(sanitized.email).toBe("[redacted]");
    expect((sanitized.nested as { authorization: string }).authorization).toBe("[redacted]");
  });
});
