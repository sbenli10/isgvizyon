import * as SQLite from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import type { InspectionDraft } from "@/types/inspection";

let database: Promise<SQLite.SQLiteDatabase> | null = null;
async function db() {
  database ??= SQLite.openDatabaseAsync("isgvizyon-mobile.db").then(async (value) => {
    await value.execAsync("PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS inspection_drafts (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_inspection_drafts_scope ON inspection_drafts(user_id, workspace_id, updated_at DESC);");
    return value;
  });
  return database;
}

export async function saveInspectionDraft(draft: InspectionDraft) {
  const value = { ...draft, updatedAt: new Date().toISOString() };
  await (await db()).runAsync("INSERT INTO inspection_drafts (id,user_id,workspace_id,payload,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE inspection_drafts.user_id=excluded.user_id AND inspection_drafts.workspace_id=excluded.workspace_id", value.id, value.userId, value.workspaceId, JSON.stringify(value), value.updatedAt);
  return value;
}
export async function listInspectionDrafts(userId: string, workspaceId: string) {
  const rows = await (await db()).getAllAsync<{ payload: string }>("SELECT payload FROM inspection_drafts WHERE user_id=? AND workspace_id=? ORDER BY updated_at DESC", userId, workspaceId);
  return rows.map((row) => JSON.parse(row.payload) as InspectionDraft);
}
export async function getInspectionDraft(id: string, userId: string, workspaceId: string) {
  const row = await (await db()).getFirstAsync<{ payload: string }>("SELECT payload FROM inspection_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId);
  return row ? JSON.parse(row.payload) as InspectionDraft : null;
}
export async function deleteInspectionDraft(id: string, userId: string, workspaceId: string) {
  await (await db()).runAsync("DELETE FROM inspection_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId);
  const dir = new Directory(Paths.document, "inspection-drafts", id); if (dir.exists) dir.delete();
}
export async function persistDraftPhoto(draftId: string, sourceUri: string, extension: string) {
  const root = new Directory(Paths.document, "inspection-drafts"); root.create({ idempotent: true, intermediates: true });
  const folder = new Directory(root, draftId); folder.create({ idempotent: true, intermediates: true });
  const destination = new File(folder, `${Date.now()}.${extension.replace(/[^a-z0-9]/gi, "") || "jpg"}`);
  await new File(sourceUri).copy(destination); return destination.uri;
}
