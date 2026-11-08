import * as SQLite from "expo-sqlite";
import type { AiCapaDraft } from "@/types/aiCapa";
import { deleteAiCapaDirectory, deleteAiCapaFile, persistAiCapaFile } from "@/lib/aiCapaFiles";

let database: Promise<SQLite.SQLiteDatabase> | null = null;

async function db() {
  database ??= SQLite.openDatabaseAsync("isgvizyon-mobile.db").then(async (value) => {
    await value.execAsync("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS ai_capa_drafts(id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL,workspace_id TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_ai_capa_drafts_scope ON ai_capa_drafts(user_id,workspace_id,updated_at DESC);");
    return value;
  });
  return database;
}

function parseDraft(payload: string): AiCapaDraft | null {
  try {
    const draft = JSON.parse(payload) as AiCapaDraft;
    return draft?.id && draft?.userId && draft?.workspaceId ? draft : null;
  } catch {
    return null;
  }
}

export async function saveAiCapaDraft(draft: AiCapaDraft) {
  const value = { ...draft, updatedAt: new Date().toISOString() };
  await (await db()).runAsync(
    "INSERT INTO ai_capa_drafts(id,user_id,workspace_id,payload,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE ai_capa_drafts.user_id=excluded.user_id AND ai_capa_drafts.workspace_id=excluded.workspace_id",
    value.id, value.userId, value.workspaceId, JSON.stringify(value), value.updatedAt,
  );
  return value;
}

export async function getAiCapaDraft(id: string, userId: string, workspaceId: string) {
  const row = await (await db()).getFirstAsync<{ payload: string }>(
    "SELECT payload FROM ai_capa_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId,
  );
  return row ? parseDraft(row.payload) : null;
}

export async function listAiCapaDrafts(userId: string, workspaceId: string, limit = 5) {
  const rows = await (await db()).getAllAsync<{ payload: string }>(
    "SELECT payload FROM ai_capa_drafts WHERE user_id=? AND workspace_id=? ORDER BY updated_at DESC LIMIT ?", userId, workspaceId, limit,
  );
  return rows.map((row) => parseDraft(row.payload)).filter((draft): draft is AiCapaDraft => Boolean(draft));
}

export async function getLatestAiCapaDraft(userId: string, workspaceId: string) {
  return (await listAiCapaDrafts(userId, workspaceId, 1))[0] ?? null;
}

export async function deleteAiCapaDraft(id: string, userId: string, workspaceId: string) {
  await (await db()).runAsync("DELETE FROM ai_capa_drafts WHERE id=? AND user_id=? AND workspace_id=?", id, userId, workspaceId);
  deleteAiCapaDirectory(id);
}

export function deleteAiCapaLocalPhoto(uri: string | null | undefined) {
  deleteAiCapaFile(uri);
}

export async function persistAiCapaPhoto(id: string, uri: string) {
  return persistAiCapaFile(id, uri);
}
