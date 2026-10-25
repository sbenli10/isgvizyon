import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { mergeDirectoryPages } from "@/lib/directory";
const incidentKeys = { list: (u: string, o: string, f: unknown) => ["mobile", "incidents", u, o, f] as const, detail: (u: string, o: string, id: string) => ["mobile", "incident", u, o, id] as const };
import { getIncident, listIncidents } from "@/services/incidentService";
import type { IncidentFilters } from "@/types/incident";

export function useIncidents(userId: string, workspaceId: string, filters: IncidentFilters, enabled: boolean) {
  const query = useInfiniteQuery({ queryKey: incidentKeys.list(userId, workspaceId, filters), queryFn: ({ pageParam }) => listIncidents(filters, pageParam), initialPageParam: 0, getNextPageParam: (page) => page.hasMore ? page.page + 1 : undefined, enabled });
  return { ...query, items: mergeDirectoryPages(query.data?.pages), total: query.data?.pages[0]?.total ?? 0 };
}

export const useIncident = (userId: string, workspaceId: string, incidentId: string, enabled: boolean) => useQuery({ queryKey: incidentKeys.detail(userId, workspaceId, incidentId), queryFn: () => getIncident(incidentId), enabled: enabled && Boolean(incidentId) });
