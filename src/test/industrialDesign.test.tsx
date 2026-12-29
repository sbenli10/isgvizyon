import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { Building2, Pencil } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { IconButton, KpiCard, RiskIndicator, StatusIndicator } from "@/components/ui/industrial";
import { TooltipProvider } from "@/components/ui/tooltip";

describe("Industrial Intelligence Pro", () => {
  it("keeps the record name on the icon action and forwards clicks", () => {
    const onClick = vi.fn();
    render(<TooltipProvider><IconButton onClick={onClick} label="Örnek Metal firmasını düzenle"><Pencil /></IconButton></TooltipProvider>);
    const button = screen.getByRole("button", { name: "Örnek Metal firmasını düzenle" });
    expect(button.getAttribute("type")).toBe("button");
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each(["45", "1.248", "100.000"])("preserves KPI text %s", (value) => {
    render(<KpiCard title="Çalışanlar" value={value} icon={Building2} />);
    expect(screen.getByText(value).classList.contains("ui-number")).toBe(true);
  });

  it("renders risk and status as text with decorative icons", () => {
    render(<><RiskIndicator tone="danger">Yüksek</RiskIndicator><StatusIndicator tone="success">Tamamlandı</StatusIndicator></>);
    expect(screen.getByText("Risk: Yüksek")).toBeTruthy();
    expect(screen.getByText("Tamamlandı").querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it.each([
    ["light", true, "light"], ["dark", false, "dark"], ["system", true, "dark"],
    ["system", false, "light"], [null, true, "dark"], ["invalid", false, "light"],
  ] as const)("resolves %s with dark preference %s before hydration", (saved, prefersDark, expected) => {
    const boot = readFileSync("public/theme-boot.js", "utf8");
    const root = document.createElement("html");
    root.className = "dark";
    const storage = { getItem: vi.fn(() => saved), setItem: vi.fn() };
    const run = new Function("document", "localStorage", "matchMedia", boot);
    run({ documentElement: root }, storage, () => ({ matches: prefersDark }));
    expect(root.className).toBe(expected);
    expect(root.style.colorScheme).toBe(expected);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
