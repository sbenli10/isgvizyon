import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import { getInspection, listInspectionCompanies, listInspections, listInspectionTemplates } from "@/services/inspectionService";
import { mergeDirectoryPages } from "@/lib/directory";
import type { InspectionFilters } from "@/types/inspection";
export function useInspections(userId:string,workspaceId:string,filters:InspectionFilters,enabled:boolean){const q=useInfiniteQuery({queryKey:queryKeys.inspections(userId,workspaceId,filters),queryFn:({pageParam,signal})=>listInspections(workspaceId,filters,pageParam,signal),initialPageParam:0,getNextPageParam:(p)=>p.hasMore?p.page+1:undefined,enabled});return{...q,items:mergeDirectoryPages(q.data?.pages),total:q.data?.pages[0]?.total??0};}
export const useInspection=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.inspection(u,o,id),queryFn:({signal})=>getInspection(o,id,signal),enabled:e&&!!id});
export const useInspectionSetup=(u:string,o:string,e:boolean)=>useQuery({queryKey:queryKeys.inspectionSetup(u,o),queryFn:async()=>{const[companies,templates]=await Promise.all([listInspectionCompanies(o),listInspectionTemplates(o)]);return{companies,templates};},enabled:e});
