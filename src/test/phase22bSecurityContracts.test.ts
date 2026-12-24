import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261224120000_phase22b_live_security_hardening.sql"),
  "utf8",
);
const cleanup = readFileSync(resolve(process.cwd(), "docs/sql/cleanup_notifications_batched.sql"), "utf8");
const generator = readFileSync(resolve(process.cwd(), "supabase/functions/generate-notifications/index.ts"), "utf8");

describe("Phase 2.2b live security contracts", () => {
  it("prevents notification duplicates and bounds retention", () => {
    expect(migration).toContain("prevent_duplicate_notifications");
    expect(migration).toContain("trg_prevent_duplicate_notifications");
    expect(migration).toContain("interval '7 days'");
    expect(migration).toContain("cleanup_notifications_batch");
    expect(migration).toContain("least(coalesce(p_limit, 5000), 10000)");
    expect(generator).toContain("cleanup_notifications_batch");
    expect(cleanup).toContain("limit 5000");
    expect(cleanup).toContain("vacuum (analyze) public.notifications");
    expect(cleanup).toContain("DO NOT run on the live database");
  });

  it("revokes anon execute except the two portal login flows", () => {
    expect(migration).toContain("authenticate_osgb_company_portal_account");
    expect(migration).toContain("get_osgb_client_portal_snapshot");
    expect(migration).toContain("review_manual_payment_request");
    expect(migration).toContain("revoke execute on function %s from public, anon");
    expect(migration).not.toMatch(/'authenticate_osgb_company_portal_account'/);
    expect(migration).not.toMatch(/'get_osgb_client_portal_snapshot'/);
  });

  it("locks advisor views and search_path functions", () => {
    expect(migration).toContain("alter view public.v_plan_feature_access_matrix set (security_invoker = true)");
    expect(migration).toContain("alter view public.organization_invitations set (security_invoker = true)");
    expect(migration).toContain("alter view public.join_requests set (security_invoker = true)");
    for (const name of [
      "set_training_attendance_updated_at",
      "set_suggestion_ledger_updated_at",
      "set_orientation_training_updated_at",
      "set_emergency_drill_report_updated_at",
      "set_disciplinary_notice_updated_at",
      "set_incident_investigation_reports_updated_at",
      "set_work_permit_records_updated_at",
      "set_ek2_medical_exam_records_updated_at",
      "set_myk_mandatory_qualifications_updated_at",
      "set_isg_job_board_updated_at",
      "smartkobi_set_updated_at",
      "set_training_question_sets_updated_at",
    ]) {
      expect(migration).toContain(name);
    }
    expect(migration).toContain("set search_path = public, pg_temp");
  });

  it("drops the exact live storage policies and restores scoped access", () => {
    for (const policy of [
      "Kullanıcılar dosya yükleyebilir",
      "Kullanıcılar dosyaları görebilir",
      "Kullanıcılar kendi dosyalarını silebilir",
      "OSGB archive authenticated read",
      "Reports bucket authenticated read",
      "Authenticated users can read certificate files",
    ]) {
      expect(migration).toContain(`drop policy if exists "${policy}"`);
    }
    expect(migration).toContain("Safety library owner delete root");
    expect(migration).toContain("Users can read own certificate files");
    expect(migration).toContain("Reports own files read");
    expect(migration).toContain("OSGB archive org scoped read");
    expect(cleanup).toContain("certificate-files bucket");
  });
});
