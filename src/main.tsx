//src\main.tsx
import { Component, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/phase2-contrast.css";
import { initSentry, Sentry } from "@/lib/sentry";
import { AppCrashFallback } from "@/components/AppCrashFallback";
import { installDomMutationGuards } from "@/lib/domMutationGuards";
import { installAppRecoveryHandlers } from "@/lib/appRecovery";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";

installDomMutationGuards();
installAppRecoveryHandlers();
initSentry();

class RootCrashBoundary extends Component<
  { children: ReactNode },
  { error: unknown | null }
> {
  state: { error: unknown | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    Sentry.captureException(error, {
      extra: { componentStack: info.componentStack },
    });
  }

  resetError = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return <AppCrashFallback error={this.state.error} resetError={this.resetError} />;
    }
    return this.props.children;
  }
}

const root = createRoot(document.getElementById("root")!);
root.render(
  <RootCrashBoundary>
    <RouteErrorBoundary routeKey="root">
      <App />
    </RouteErrorBoundary>
  </RootCrashBoundary>,
);
