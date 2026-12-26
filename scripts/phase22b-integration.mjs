import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { Client } = createRequire(process.env.PHASE22B_PG_PACKAGE || import.meta.url)("pg");

// Run against a fresh disposable local PostgreSQL cluster, never a hosted DB.
const options = { host: "127.0.0.1", port: 54971, user: "pgtest", database: "postgres" };
const sql = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const migration = (name) => sql("supabase/migrations/" + name + ".sql");
const extract = (name, fn) => {
  const source = migration(name);
  const start = source.indexOf("create or replace function " + fn + "(");
  assert.notEqual(start, -1);
  return source.slice(start, source.indexOf("$$;", start) + 3);
};
const u = "00000000-0000-4000-8000-000000000001";
const v = "00000000-0000-4000-8000-000000000002";
const c = "00000000-0000-4000-8000-000000000003";
const d = "00000000-0000-4000-8000-000000000004";
const admin = new Client(options);
await admin.connect();
const database = "phase22b_" + Date.now();
try {
  await admin.query("create database " + database);
  await run();
} finally {
  await admin.end();
}
async function run() {
  const db = { ...options, database };
  const p = new Client(db), other = new Client(db);
  await Promise.all([p.connect(), other.connect()]);
  try {
    await p.query(sql("scripts/phase22b-fixture.sql").replace(/^create role (\w+);/gm,
      (_, role) => "do $$ begin create role " + role + "; exception when duplicate_object then null; end $$;"));
    const security = "20260430160000_security_hardening_pack";
    const login = "20261223160000_security_and_schema_hardening";
    for (const fn of ["app_hash_pepper","normalize_text","hash_text_value"]) {
      await p.query(extract(security,"private."+fn));
    }
    for (const fn of ["is_active_workspace_member","is_osgb_org_member"]) {
      await p.query(extract("20260509150000_workspace_membership_architecture","public."+fn));
    }
    await p.query(extract("20260807100000_harden_platform_admin_management","public.is_platform_admin"));
    await p.query(extract(login,"public.hash_osgb_portal_password"));

    await p.query(extract(security,"public.get_osgb_client_portal_snapshot"));
    await p.query("create table public.osgb_company_portal_login_attempts(username_normalized text primary key,failed_count int,last_attempt_at timestamptz,locked_until timestamptz)");
    await p.query(extract(login,"public.authenticate_osgb_company_portal_account"));
    for (const name of ["20261223190000_phase22_tenant_isolation","20261224115000_scheduled_reminders","20261224120000_phase22b_live_security_hardening"]) {
      await p.query(migration(name));
    }
    await p.query(`
      insert into auth.users values ('${u}'),('${v}');
      insert into profiles values ('${u}','${u}',null,true,false),('${v}','${v}',null,true,false);
      insert into organization_members values ('${u}','${u}','active'),('${v}','${v}','active');
      insert into companies values ('${c}','${u}','${u}',true,'A'),('${d}','${v}','${v}',false,'B');
      insert into risk_assessments values ('${c}','${u}','${c}',null,false),('${d}','${v}','${d}',null,false);
      insert into risk_items values ('${c}','${c}','open',current_date-5,'a','b'),('${d}','${d}','open',current_date-5,'a','b');
      insert into inspections values ('${c}','${u}',null,'${u}','A'),('${d}','${v}',null,'${v}','B');
      insert into findings values ('${c}','${c}','${u}','a',current_date-2,false),('${d}','${d}','${v}','b',current_date-4,false);
      insert into employees values ('${c}','${c}','${u}',true,current_date-2,'A','B','C');
      insert into adep_plans values ('${c}','${u}','${c}','${u}','A','P',current_date+2,false,true);
      insert into isgkatip_companies values ('${c}','${u}','A','A',1,false,true),('${d}','${v}','B','B',2,false,true);
      insert into osgb_company_portal_accounts values
      ('${c}','${u}','${u}','${c}','alpha',hash_osgb_portal_password('sample-A'),null,0,null,null,now()),
      ('${d}','${v}','${v}','${d}','beta',hash_osgb_portal_password('sample-B'),null,0,null,null,now());
      insert into certificates values ('${c}','${u}','logos/${v}/foreign.png'), ('${d}','${v}',null);
      insert into certificate_participants values ('${c}','pdf/${c}/file.pdf'), ('${c}','pdf/${d}/foreign.pdf');
      insert into storage.objects values ('certificate-files','pdf/${c}/file.pdf',null),
      ('certificate-files','pdf/${d}/foreign.pdf',null), ('certificate-files','logos/${v}/foreign.png','${v}'),
      ('reports','risk-reports/${v}/report.pdf','${v}'), ('reports','${v}/${u}/foreign.pdf','${v}'),
      ('safety_documents','osgb-archive/${d}/file','${v}'), ('safety_documents','firma-arsivi/${c}/file','${u}'),
      ('safety_documents','shared.pdf','${v}');
    `);
    const get = async (s) => Object.values((await p.query(s)).rows[0])[0];
    await p.query("set role anon");
    assert.equal(await get("select authenticate_osgb_company_portal_account('alpha','sample-B')->>'ok'"),"false");
    for (const [user,pass,company] of [["alpha","sample-A",c],["beta","sample-B",d]]) {
      const loginResult = await get("select authenticate_osgb_company_portal_account('"+user+"','"+pass+"')");
      assert.equal(loginResult.ok,true);
      const result = await p.query("select get_osgb_client_portal_snapshot($1) as data",[loginResult.access_token]);
      assert.equal(result.rows[0].data.link.companyId,company);
    }
    assert.equal(await get("select get_osgb_client_portal_snapshot('invalid')"),null);
    console.log("PASS: anonymous portal login, wrong password, two scoped snapshots, invalid token");
    await p.query("reset role; set role authenticated; set request.jwt.claim.sub = '"+u+"'");

    assert.equal(await get("select count(*) from storage.objects"),"3");
    assert.equal((await p.query("delete from storage.objects")).rowCount,1);
    await assert.rejects(p.query("insert into storage.objects values ('certificate-files','logos/"+v+"/new.png',null)"),/row-level security/);
    await p.query("insert into storage.objects values ('certificate-files','logos/"+u+"/mine.png',null)");
    await p.query("set request.jwt.claim.sub = '"+v+"'");
    assert.equal(await get("select count(*) from storage.objects where name like '%"+u+"%' and bucket_id='certificate-files'"),"0");
    assert.equal(await get("select count(*) from storage.objects where name like 'osgb-archive/%'"),"1");
    await assert.rejects(p.query("select generate_all_notifications()"),/permission denied/);
    console.log("PASS: two-tenant RLS, shared read-only root, certificate writes, cron permissions");
    await p.query("reset role; set role service_role; begin; select generate_all_notifications()");
    await other.query("set role service_role");
    const concurrent = other.query("select generate_all_notifications()");
    await p.query("commit");
    await concurrent;
    await p.query("reset role");
    assert.equal(await get("select count(*) from notifications"),"5");
    assert.equal(await get("select count(*) from notifications where category='risk' and related_id='"+d+"'"),"0");
    await p.query("update risk_items set deadline=current_date+1 where id='"+c+"'; select generate_all_notifications(); select generate_all_notifications()");
    assert.equal(await get("select count(*) from notifications"),"6");
    console.log("PASS: two connections, inactive company, changed deadline, four generators");
    await p.query(`
      insert into notifications(user_id,type,category,title,message,action_url,action_label,related_id,related_table,priority,metadata,created_at,is_read)
      select user_id,type,category,title,format('A firmasında "a - b" riski için termin %s gün önce geçti',x),
        action_url,action_label,related_id,related_table,priority,
        jsonb_build_object('company_id',related_id,'company_name','A','days_left',-x,'deadline',current_date-5),
        now() - (5-x)*interval '1 day',x=1 from notifications cross join generate_series(1,4) x
        where category='risk' and type='error';
      update risk_items set deadline=current_date-5 where id='${c}';
    `);
    const clean = sql("docs/sql/cleanup_notifications_batched.sql");
    const preview = await p.query(sql("docs/sql/preview_notification_duplicates.sql"));
    assert.equal(preview.rows[0].candidates,"2");
    await p.query(clean.split("-- Repeat only")[0]);
    await p.query("update notifications set is_read=true where id=(select id from reminder_candidates limit 1)");
    const batch = clean.slice(clean.indexOf("-- Repeat only"),clean.indexOf("-- Stop when"));
    const results = await p.query(batch);
    assert.deepEqual(results.find(r=>r.rows.length).rows[0],{processed:"2",deleted:"1"});
    console.log("PASS: preview, separate read states, concurrent change skipped");
  } finally {
    await Promise.allSettled([p.end(),other.end()]);
  }
}
