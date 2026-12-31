import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import LandingFeatures from "@/pages/LandingFeatures";
import { StatusTabs } from "@/components/ui/phase2-layout";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}));

const contrastCss = readFileSync(resolve(__dirname, "../styles/phase2-contrast.css"), "utf8");
const authSource = readFileSync(resolve(__dirname, "../pages/Auth.tsx"), "utf8");
const featuresSource = readFileSync(resolve(__dirname, "../pages/LandingFeatures.tsx"), "utf8");

describe("Phase 2 contrast tokens", () => {
  it("loads theme-aware overrides for auth, landing and feature catalog", () => {
    expect(contrastCss).toContain(".dark .auth-minimal-surface");
    expect(contrastCss).toContain("hsl(var(--primary-foreground))");
    expect(contrastCss).toContain(".isgvizyon-feature-catalog");
    expect(contrastCss).toContain(".dark .ii-module");
  });

  it("keeps auth flows while using the split layout and teal primary button", () => {
    expect(authSource).toContain("lg:grid-cols-2");
    expect(authSource).toContain("max-w-[420px]");
    expect(authSource).toContain("handleGoogleLogin");
    expect(authSource).toContain("handleForgotPassword");
    expect(authSource).toContain("bg-primary");
    expect(authSource).not.toContain("from-blue-600 to-cyan-500");
    expect(authSource).toContain("Güvenli giriş");
  });

  it("renders feature filters with readable token classes", () => {
    render(
      <MemoryRouter>
        <LandingFeatures />
      </MemoryRouter>,
    );
    const all = screen.getByRole("button", { name: "Tümü" });
    expect(all.className).toContain("bg-primary");
    expect(all.className).toContain("text-primary-foreground");
    expect(screen.getByPlaceholderText("Özelliklerde ara...").className).toContain("placeholder:text-muted-foreground");
    expect(featuresSource).not.toContain("bg-[#07101f]");
    expect(featuresSource).not.toContain("text-slate-400");
  });

  it("keeps phase 2 tabs on primary tokens", () => {
    render(<StatusTabs label="Durum" value="open" onChange={() => {}} tabs={[{ id: "open", label: "Açık" }]} />);
    expect(screen.getByRole("tab", { name: "Açık" }).className).toContain("bg-primary");
  });
});
