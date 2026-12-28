type SentryModule = typeof import("@sentry/react");

const dsn = import.meta.env.VITE_SENTRY_DSN;

export const sentryEnabled = Boolean(dsn);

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
        integrations: [sdk.browserTracingIntegration()],
        tracesSampleRate: 0.1,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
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
