import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "@/components/ui/state";
import { getUserFacingError } from "@/lib/userFacingError";
import { structuredLog } from "@/lib/structuredLog";
import { Sentry } from "@/lib/sentry";

type WidgetErrorBoundaryProps = {
  children: ReactNode;
  name: string;
};

type WidgetErrorBoundaryState = {
  error: Error | null;
};

export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  state: WidgetErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    structuredLog("error", "widget_crash", {
      widget: this.props.name,
      route: typeof window !== "undefined" ? window.location.pathname : "",
      errorMessage: error.message,
    });
    Sentry.captureException(error, {
      tags: { boundary: "widget", widget: this.props.name },
      extra: { componentStack: errorInfo.componentStack },
    });
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    const details = getUserFacingError(this.state.error);
    return (
      <ErrorState
        title={details.title}
        description={`${details.description} ${details.action}`.trim()}
        onRetry={this.reset}
      />
    );
  }
}
