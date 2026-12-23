import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSupabaseIncident,
  getSupabaseIncident,
  isEdgeFunctionUrl,
  isPlatformCriticalUrl,
  isSupabaseNetworkFailure,
  reportSupabaseIncident,
  resetSupabaseIncidentForTests,
} from "@/lib/supabaseServiceHealth";

describe("supabase service health", () => {
  beforeEach(() => {
    resetSupabaseIncidentForTests();
  });

  it("does not treat a single platform 500 as a full outage", () => {
    reportSupabaseIncident({ statusCode: 500, source: "https://example.supabase.co/rest/v1/companies" });
    expect(getSupabaseIncident().unavailable).toBe(false);
  });

  it("raises a platform incident after consecutive critical failures", () => {
    reportSupabaseIncident({ statusCode: 500 });
    reportSupabaseIncident({ statusCode: 502 });
    expect(getSupabaseIncident().unavailable).toBe(true);
    expect(getSupabaseIncident().statusCode).toBe(502);
  });

  it("clears the incident after recovery", () => {
    reportSupabaseIncident({ statusCode: 503 });
    expect(getSupabaseIncident().unavailable).toBe(true);
    clearSupabaseIncident();
    expect(getSupabaseIncident().unavailable).toBe(false);
  });

  it("scopes platform vs edge function URLs", () => {
    expect(isPlatformCriticalUrl("https://abc.supabase.co/rest/v1/companies")).toBe(true);
    expect(isPlatformCriticalUrl("https://abc.supabase.co/auth/v1/token")).toBe(true);
    expect(isEdgeFunctionUrl("https://abc.supabase.co/functions/v1/analyze-hazard")).toBe(true);
    expect(isPlatformCriticalUrl("https://abc.supabase.co/functions/v1/analyze-hazard")).toBe(false);
  });

  it("does not classify abort errors as network outages", () => {
    expect(isSupabaseNetworkFailure({ name: "AbortError", message: "Aborted" })).toBe(false);
    expect(isSupabaseNetworkFailure({ message: "Failed to fetch" })).toBe(true);
  });
});
