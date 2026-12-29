import http from "node:http";

/**
 * Strictly loopback-only (127.0.0.1) mock server for validating the Faz 5.2
 * load-test harness without touching live Supabase, customer data, or paid AI APIs.
 */
export function createIsolatedMockServer() {
  return new Promise((resolve, reject) => {
    const seenIdempotencyKeys = new Set();

    const server = http.createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const path = url.pathname;

      // Simulated minimal processing delay (2-8ms) for realistic event-loop behavior
      const delayMs = path.startsWith("/functions/v1/") ? 6 : 2;
      setTimeout(() => {
        if (path === "/functions/v1/analyze-hazard") {
          const idemKey = String(req.headers["x-idempotency-key"] || "");
          if (!idemKey || idemKey.length < 8) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: { code: "MISSING_IDEMPOTENCY_KEY" } }));
            return;
          }
          const replayed = seenIdempotencyKeys.has(idemKey);
          if (!replayed && seenIdempotencyKeys.size < 50_000) {
            seenIdempotencyKeys.add(idemKey);
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true, dryRun: true, replayed }));
          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, path, rows: [] }));
      }, delayMs);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
