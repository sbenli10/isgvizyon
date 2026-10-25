import type { Workspace } from "@/types/domain";
export function organizationalWorkspaces(workspaces: Workspace[]) {
  return workspaces.filter((item): item is Workspace & { workspace_id: string } => Boolean(item.workspace_id) && item.is_active);
}
export function chooseStartupWorkspace(workspaces: Workspace[], storedId: string | null) {
  const organizations = organizationalWorkspaces(workspaces);
  const current = organizations.find((item) => item.is_current);
  const stored = storedId ? organizations.find((item) => item.workspace_id === storedId) : undefined;
  return { organizations, selected: current ?? stored ?? (organizations.length === 1 ? organizations[0] : null) };
}
