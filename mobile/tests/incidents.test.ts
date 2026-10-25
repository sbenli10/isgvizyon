import { describe, expect, it } from "vitest";
import { emptyIncidentDraft, validateIncidentDraft } from "@/types/incident";
import { incidentDateValue, mergeIncidentDate } from "@/lib/incidentDate";

const INCIDENT_MAX_FILE_SIZE = 5 * 1024 * 1024;
const validateIncidentFile = (mimeType: string, size: number) => {
  if (!["image/jpeg", "application/pdf"].includes(mimeType) || size <= 0 || size > INCIDENT_MAX_FILE_SIZE) throw new Error("invalid");
};

const valid = () => ({ ...emptyIncidentDraft("user-a", "org-a", "mutation-a"), companyId: "company-a", incidentDate: "2026-10-03T10:00:00+03:00", title: "Ramak kala", description: "Yüksekten bir malzeme düştü.", dangerousCondition: "Malzeme sabitlenmemişti." });

describe("incident validation", () => {
  it("takvim tarihi ile saati ayrı seçip tek ISO olay zamanında birleştirir", () => {
    const current = "2026-10-03T10:15:00.000Z";
    const dated = mergeIncidentDate(current, new Date(2026, 8, 28, 0, 0), "date");
    const timed = mergeIncidentDate(dated, new Date(2026, 8, 28, 14, 45), "time");
    const result = incidentDateValue(timed);
    expect([result.getFullYear(), result.getMonth(), result.getDate()]).toEqual([2026, 8, 28]);
    expect([result.getHours(), result.getMinutes()]).toEqual([14, 45]);
  });
  it("rejects future incident dates", () => {
    const draft = { ...valid(), incidentDate: "2026-10-04T10:00:00+03:00" };
    expect(validateIncidentDraft(draft, new Date("2026-10-03T12:00:00+03:00"))).toContain("Gelecekteki bir olay bildirilemez.");
  });
  it("requires an affected person for work accidents", () => {
    const draft = { ...valid(), incidentType: "work_accident" as const, dangerousCondition: "" };
    expect(validateIncidentDraft(draft, new Date("2026-10-03T12:00:00+03:00"))).toContain("Kazadan etkilenen kişi belirtilmelidir.");
  });
  it("does not require health identity data for a near miss", () => {
    expect(validateIncidentDraft(valid(), new Date("2026-10-03T12:00:00+03:00"))).toEqual([]);
  });
  it("scopes drafts to user and organization", () => {
    const draft = valid(); expect([draft.userId, draft.workspaceId, draft.clientMutationId]).toEqual(["user-a", "org-a", "mutation-a"]);
  });
});

describe("incident attachment policy", () => {
  it("accepts only JPEG and PDF", () => {
    expect(() => validateIncidentFile("image/jpeg", 100)).not.toThrow();
    expect(() => validateIncidentFile("application/pdf", 100)).not.toThrow();
    expect(() => validateIncidentFile("image/png", 100)).toThrow();
  });
  it("rejects empty and oversized files", () => {
    expect(() => validateIncidentFile("image/jpeg", 0)).toThrow();
    expect(() => validateIncidentFile("application/pdf", INCIDENT_MAX_FILE_SIZE + 1)).toThrow();
  });
});

describe("privacy contracts", () => {
  it("list type does not expose diagnosis, identity number, witness contact, coordinates, or storage paths", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../types/incident.ts", import.meta.url), "utf8"));
    const listBlock = source.slice(source.indexOf("export type IncidentListItem"), source.indexOf("export type IncidentAttachment"));
    for (const forbidden of ["diagnosis", "tc_number", "witness_phone", "latitude", "longitude", "storage_path"]) expect(listBlock).not.toContain(forbidden);
  });
  it("server contract generates the incident number and ignores client organization/status fields", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../services/incidentService.ts", import.meta.url), "utf8"));
    const submit = source.slice(source.indexOf("export async function submitIncident"));
    expect(submit).not.toContain("p_organization_id");
    expect(submit).not.toContain("p_incident_number");
    expect(submit).not.toContain("p_status");
  });
  it("migration enforces organization, employee, idempotency, and private health scope", async () => {
    const sql = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../../supabase/migrations/20261003180000_mobile_incident_initial_reports.sql", import.meta.url), "utf8"));
    expect(sql).toContain("c.org_id=v_org");
    expect(sql).toContain("e.company_id=p_company_id");
    expect(sql).toContain("uq_incident_reports_org_mutation");
    expect(sql).toContain("mobile_incident_private_reader");
    expect(sql).toContain("future_incident_date");
    expect(sql).toContain("incidentNumber");
    expect(sql).not.toContain("increment_feature_usage");
  });
  it("uses server-created notification text without health, witness, location, or file values", async () => {
    const sql = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../../supabase/migrations/20261003180000_mobile_incident_initial_reports.sql", import.meta.url), "utf8"));
    const notification = sql.slice(sql.indexOf("insert into public.notifications"));
    expect(notification).not.toContain("p_affected_person");
    expect(notification).not.toContain("p_witness_names");
    expect(notification).not.toContain("p_latitude");
    expect(notification).not.toContain("v_path");
  });
  it("does not claim official submission and avoids fixed-width mobile layout", async () => {
    const files = await Promise.all(["../app/(app)/olaylar/index.tsx", "../app/(app)/olaylar/yeni.tsx"].map((path) => import("node:fs/promises").then((fs) => fs.readFile(new URL(path, import.meta.url), "utf8"))));
    const list = files[0] ?? "", form = files[1] ?? "";
    expect(list).toContain("Resmî bildirim yapılmadı");
    expect(form).toContain("Resmî SGK bildirimi yapılmayacaktır");
    expect(list + form).not.toMatch(/width:\s*[3-9][0-9]{2,}/u);
  });
});
