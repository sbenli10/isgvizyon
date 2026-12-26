import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261224120000_phase22b_live_security_hardening.sql"),
  "utf8",
);
const reminders = readFileSync(resolve(process.cwd(), "supabase/migrations/20261224115000_scheduled_reminders.sql"), "utf8");
const cleanup = readFileSync(resolve(process.cwd(), "docs/sql/cleanup_notifications_batched.sql"), "utf8");
const generator = readFileSync(resolve(process.cwd(), "supabase/functions/generate-notifications/index.ts"), "utf8");

describe("Phase 2.2b live security contracts", () => {
  it("claims scheduled events atomically and never purges from cron", () => {
    expect(reminders).toContain("primary key (user_id, source_table, source_id, due_on, stage)");
    expect(reminders).toContain("on conflict do nothing returning 1");
    expect(reminders).toContain("c.is_active is true");
    expect(reminders).not.toMatch(/delete from public.notifications/i);
    expect(migration).not.toMatch(/create trigger .*notifications|create index .*notifications|delete from public.notifications/i);
    expect(generator).toContain('rpc("generate_all_notifications")');
    expect(generator).not.toContain("cleanup_notifications_batch");
    expect(cleanup).toContain("DO NOT run on the live database");
    expect(cleanup).toContain("limit 500");
    expect(cleanup).toContain("for update of n, k skip locked");
    expect(cleanup).toContain("n.xmin = b.candidate_version");
    expect(cleanup).toContain("k.xmin = b.keeper_version");
    const preview = readFileSync(resolve(process.cwd(), "docs/sql/preview_notification_duplicates.sql"), "utf8");
    const candidates = cleanup.slice(cleanup.indexOf("with verified as (")).split(";")[0];
    expect(candidates).toMatch(/^with verified as /);
    expect(preview).toContain(candidates);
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
