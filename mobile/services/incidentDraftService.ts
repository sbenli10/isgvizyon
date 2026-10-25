import * as SQLite from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import type { IncidentDraft } from "@/types/incident";

let handle: Promise<SQLite.SQLiteDatabase> | null = null;
async function database() {
  handle ??= SQLite.openDatabaseAsync("isgvizyon-mobile.db").then(async (db) => {
    await db.execAsync("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS mobile_incident_drafts(id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL,workspace_id TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_mobile_incident_drafts_scope ON mobile_incident_drafts(user_id,workspace_id,updated_at DESC);");
    return db;
  });
  return handle;
}

export async function saveIncidentDraft(draft: IncidentDraft) {
  const value = { ...draft, updatedAt: new Date().toISOString() };
  await (await database()).runAsync(
    "INSERT INTO mobile_incident_drafts(id,user_id,workspace_id,payload,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE mobile_incident_drafts.user_id=excluded.user_id AND mobile_incident_drafts.workspace_id=excluded.workspace_id",
    draft.id, draft.userId, draft.workspaceId, JSON.stringify(value), value.updatedAt,
  );
  return value;
}

export async function getIncidentDraft(id: string, userId: string, workspaceId: string) {
  const row = await (await database()).getFirstAsync<{ payload: string }>("SELECT payload FROM mobile_incident_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId);
  return row ? JSON.parse(row.payload) as IncidentDraft : null;
}

export async function getLatestIncidentDraft(userId: string, workspaceId: string) {
  const row = await (await database()).getFirstAsync<{ payload: string }>("SELECT payload FROM mobile_incident_drafts WHERE user_id=? AND workspace_id=? ORDER BY updated_at DESC LIMIT 1", userId, workspaceId);
  return row ? JSON.parse(row.payload) as IncidentDraft : null;
}

export async function deleteIncidentDraft(id: string, userId: string, workspaceId: string) {
  await (await database()).runAsync("DELETE FROM mobile_incident_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId);
  const directory = new Directory(Paths.document, "incidents", id);
  if (directory.exists) directory.delete();
}

export async function persistIncidentFile(draftId: string, uri: string, extension: string) {
  const root = new Directory(Paths.document, "incidents", draftId);
  root.create({ idempotent: true, intermediates: true });
  const target = new File(root, `${Date.now()}-${Math.random().toString(16).slice(2)}.${extension}`);
  await new File(uri).copy(target);
  return target.uri;
}
