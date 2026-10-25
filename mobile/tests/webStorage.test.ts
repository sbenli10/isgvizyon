import { describe, expect, it } from "vitest";
import { createWebStorage, type WebStorageLike } from "@/lib/webStorage";

describe("web auth storage", () => {
  it("browser storage üzerinde oturumu saklar ve temizler", async () => {
    const values = new Map<string, string>();
    const browser: WebStorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value); },
      removeItem: (key) => { values.delete(key); },
    };
    const storage = createWebStorage(browser);
    await storage.setItem("session", "token");
    expect(await storage.getItem("session")).toBe("token");
    await storage.removeItem("session");
    expect(await storage.getItem("session")).toBeNull();
  });

  it("localStorage engellendiğinde current-session memory fallback kullanır", async () => {
    const blocked: WebStorageLike = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    const storage = createWebStorage(blocked);
    await storage.setItem("session", "token");
    expect(await storage.getItem("session")).toBe("token");
    await storage.removeItem("session");
    expect(await storage.getItem("session")).toBeNull();
  });
});
