import { sanitizeLogContext } from "@/lib/structuredLog";

type SentryModule = typeof import("@sentry/react");

const dsn = import.meta.env.VITE_SENTRY_DSN;

export const sentryEnabled = Boolean(dsn);

const REDACT_URL_PARAMS = /(access_token|refresh_token|token|apikey|api_key|code|secret|password|email)=[^&]+/gi;

export function scrubSensitiveString(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/(bearer\s+)[a-z0-9._-]+/gi, "$1[redacted]")
    .replace(/eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9._-]+/g, "[redacted]")
    .replace(/([A-Z0-9._%+-]+)@([A-Z0-9.-]+\.[A-Z]{2,})/gi, "[redacted-email]")
    .replace(REDACT_URL_PARAMS, "$1=[redacted]");
}

export function sanitizeSentryEvent<T extends Record<string, unknown>>(event: T): T {
  const clone = { ...event } as Record<string, unknown>;

  if (clone.user && typeof clone.user === "object") {
    const u = clone.user as Record<string, unknown>;
    clone.user = u.id ? { id: String(u.id) } : undefined;
  }

  if (clone.request && typeof clone.request === "object") {
    const req = { ...(clone.request as Record<string, unknown>) };
    if (typeof req.url === "string") req.url = scrubSensitiveString(req.url);
    if (typeof req.query_string === "string") req.query_string = scrubSensitiveString(req.query_string);
    if (req.headers && typeof req.headers === "object") {
      req.headers = sanitizeLogContext(req.headers as Record<string, unknown>);
    }
    delete req.cookies;
    delete req.data;
    clone.request = req;
  }

  if (clone.extra && typeof clone.extra === "object") {
    clone.extra = sanitizeLogContext(clone.extra as Record<string, unknown>);
  }

  if (typeof clone.message === "string") {
    clone.message = scrubSensitiveString(clone.message);
  }

  if (Array.isArray(clone.breadcrumbs)) {
    clone.breadcrumbs = clone.breadcrumbs.map((b) =>
      b && typeof b === "object" ? sanitizeSentryBreadcrumb(b as Record<string, unknown>) : b,
    );
  }

  return clone as T;
}

export function sanitizeSentryBreadcrumb<T extends Record<string, unknown>>(breadcrumb: T): T {
  const clone = { ...breadcrumb } as Record<string, unknown>;
  if (typeof clone.message === "string") {
    clone.message = scrubSensitiveString(clone.message);
  }
  if (clone.data && typeof clone.data === "object") {
    clone.data = sanitizeLogContext(clone.data as Record<string, unknown>);
  }
  return clone as T;
}

let loadedSentry: SentryModule | null = null;
let loadPromise: Promise<SentryModule | null> | null = null;
const pendingCalls: Array<(sdk: SentryModule) => void> = [];
const MAX_PENDING_CALLS = 60;

function enqueueOrRun(fn: (sdk: SentryModule) => void) {
  if (!sentryEnabled) return;
  if (loadedSentry) {
    fn(loadedSentry);
    return;
  }
  if (pendingCalls.length < MAX_PENDING_CALLS) {
    pendingCalls.push(fn);
  }
  void loadSentrySdk();
}

function loadSentrySdk(): Promise<SentryModule | null> {
  if (!sentryEnabled) return Promise.resolve(null);
  if (loadedSentry) return Promise.resolve(loadedSentry);
  if (loadPromise) return loadPromise;

  loadPromise = import("@sentry/react")
    .then((sdk) => {
      sdk.init({
        dsn,
        environment: import.meta.env.MODE,
        enabled: true,
        sendDefaultPii: false,
        integrations: [sdk.browserTracingIntegration()],
        tracesSampleRate: 0.1,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        beforeSend(event) {
          return sanitizeSentryEvent(event as unknown as Record<string, unknown>) as unknown as typeof event;
        },
        beforeBreadcrumb(breadcrumb) {
          return sanitizeSentryBreadcrumb(breadcrumb as unknown as Record<string, unknown>) as unknown as typeof breadcrumb;
        },
      });
      loadedSentry = sdk;
      while (pendingCalls.length > 0) {
        const next = pendingCalls.shift();
        try {
          next?.(sdk);
        } catch {
          // ignore queued telemetry failures
        }
      }
      return sdk;
    })
    .catch(() => {
      loadPromise = null;
      return null;
    });

  return loadPromise;
}

export const initSentry = () => {
  if (!dsn || typeof window === "undefined") return;

  const start = () => {
    void loadSentrySdk();
  };

  if ("requestIdleCallback" in window && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(start, { timeout: 2500 });
  } else {
    window.setTimeout(start, 1200);
  }
};

export const Sentry = {
  captureException: (error: unknown, captureContext?: unknown) => {
    enqueueOrRun((sdk) => sdk.captureException(error, captureContext as never));
  },
  captureMessage: (message: string, captureContext?: unknown) => {
    enqueueOrRun((sdk) => sdk.captureMessage(message, captureContext as never));
  },
  setUser: (user: Record<string, unknown> | null) => {
    enqueueOrRun((sdk) => sdk.setUser(user as never));
  },
  setTag: (key: string, value: string | number | boolean | null | undefined) => {
    enqueueOrRun((sdk) => sdk.setTag(key, value as never));
  },
  setContext: (name: string, context: Record<string, unknown> | null) => {
    enqueueOrRun((sdk) => sdk.setContext(name, context));
  },
  addBreadcrumb: (breadcrumb: Record<string, unknown>) => {
    enqueueOrRun((sdk) => sdk.addBreadcrumb(breadcrumb as never));
  },
};
