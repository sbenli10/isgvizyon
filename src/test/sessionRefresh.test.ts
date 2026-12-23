import { describe, expect, it, vi } from "vitest";
import { singleFlightRefresh } from "@/lib/sessionRefresh";

describe("session refresh", () => {
  it("coalesces concurrent refresh attempts into a single flight", async () => {
    const refresh = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return true;
    });

    const [first, second] = await Promise.all([
      singleFlightRefresh(refresh),
      singleFlightRefresh(refresh),
    ]);

    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("returns false when refresh fails", async () => {
    const refresh = vi.fn(async () => {
      throw new Error("refresh failed");
    });
    await expect(singleFlightRefresh(refresh)).resolves.toBe(false);
  });
});
