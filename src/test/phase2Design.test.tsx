import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModulePage } from "@/components/ModulePage";

describe("Industrial Intelligence Pro 2.0 phase 2", () => {
  it("wraps module pages without changing their content", () => {
    render(
      <ModulePage>
        <h1>Firma Yönetimi</h1>
        <button type="button">Yeni firma</button>
      </ModulePage>,
    );
    expect(screen.getByRole("heading", { name: "Firma Yönetimi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Yeni firma" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Firma Yönetimi" }).closest(".ii-module")).toBeTruthy();
  });
});
