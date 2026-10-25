import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import { getCompany, getEmployee, listCompanies, listCompanyEmployees } from "@/services/directoryService";
import { mergeDirectoryPages } from "@/lib/directory";
import type { DirectoryFilters } from "@/types/directory";

export function useCompanies(userId: string, workspaceId: string, filters: DirectoryFilters, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.companies(userId, workspaceId, filters),
    queryFn: ({ pageParam, signal }) => listCompanies(workspaceId, filters, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (page) => page.hasMore ? page.page + 1 : undefined,
    enabled,
  });
  return { ...query, items: mergeDirectoryPages(query.data?.pages), total: query.data?.pages[0]?.total ?? 0 };
}

export function useCompany(userId: string, workspaceId: string, companyId: string, enabled: boolean) {
  return useQuery({ queryKey: queryKeys.company(userId, workspaceId, companyId), queryFn: ({ signal }) => getCompany(workspaceId, companyId, signal), enabled: enabled && Boolean(companyId) });
}

export function useEmployees(userId: string, workspaceId: string, companyId: string, filters: DirectoryFilters, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.employees(userId, workspaceId, companyId, filters),
    queryFn: ({ pageParam, signal }) => listCompanyEmployees(workspaceId, companyId, filters, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (page) => page.hasMore ? page.page + 1 : undefined,
    enabled: enabled && Boolean(companyId),
  });
  return { ...query, items: mergeDirectoryPages(query.data?.pages), total: query.data?.pages[0]?.total ?? 0 };
}

export function useEmployee(userId: string, workspaceId: string, employeeId: string, enabled: boolean) {
  return useQuery({ queryKey: queryKeys.employee(userId, workspaceId, employeeId), queryFn: ({ signal }) => getEmployee(workspaceId, employeeId, signal), enabled: enabled && Boolean(employeeId) });
}
