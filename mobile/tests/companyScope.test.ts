import { describe,expect,it } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root=join(import.meta.dirname,"..","..");

describe("mobile company scope repair",()=>{
  it("links canonical and ISG-KATIP company identities without merging employee tables",async()=>{
    const sql=await readFile(join(root,"supabase/migrations/20261011120000_repair_mobile_company_scope.sql"),"utf8");
    expect(sql).toContain("canonical_company_id");
    expect(sql).toContain("mobile_can_access_canonical_company");
    expect(sql).toContain("mobile_can_access_isgkatip_company");
    expect(sql).toContain("ensure_canonical_company_for_isg");
    expect(sql).toContain("trg_ensure_assigned_company_canonical");
    expect(sql).toContain("as restrictive for select");
    expect(sql).not.toContain("osgb_company_employees e join public.employees");
  });

  it("writes workspace and SGK identity when web promotes an ISG-KATIP company",async()=>{
    const source=await readFile(join(root,"src/components/isg-bot/ISGBotDashboard.tsx"),"utf8");
    const handler=source.slice(source.indexOf("const handleAddToISGVizyonCompanies"),source.indexOf("// ====================================================\n  // LOAD DASHBOARD"));
    expect(handler).toContain("getIsgkatipOrgScope");
    expect(handler).toContain("organization_id: orgId");
    expect(handler).toContain("tax_number: company.sgk_no");
  });
});
