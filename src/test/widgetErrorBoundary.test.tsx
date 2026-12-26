import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { WidgetErrorBoundary } from "@/components/WidgetErrorBoundary";

vi.mock("@/lib/sentry", () => ({
  Sentry: { captureException: vi.fn() },
}));

function BrokenWidget(): React.ReactElement {
  throw new Error("chart crashed");
}

describe("WidgetErrorBoundary", () => {
  it("isolates a failing widget without taking down sibling UI", () => {
    render(
      <>
        <WidgetErrorBoundary name="dashboard-chart">
          <BrokenWidget />
        </WidgetErrorBoundary>
        <div data-testid="healthy-widget">Sağlam panel</div>
      </>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yeniden dene" })).toBeInTheDocument();
    expect(screen.getByTestId("healthy-widget")).toHaveTextContent("Sağlam panel");
  });
});
