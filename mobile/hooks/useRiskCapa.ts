import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import { mergeDirectoryPages } from "@/lib/directory";
import { getCapa, getInspectionNonConformities, getRisk, listAssignees, listRisks } from "@/services/riskCapaService";
import type { RiskFilters } from "@/types/riskCapa";
export function useRisks(u:string,o:string,f:RiskFilters,e:boolean){const q=useInfiniteQuery({queryKey:queryKeys.risks(u,o,f),queryFn:({pageParam,signal})=>listRisks(o,f,pageParam,signal),initialPageParam:0,getNextPageParam:p=>p.hasMore?p.page+1:undefined,enabled:e});return{...q,items:mergeDirectoryPages(q.data?.pages),total:q.data?.pages[0]?.total??0};}
export const useRisk=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.risk(u,o,id),queryFn:({signal})=>getRisk(o,id,signal),enabled:e&&!!id});
export const useNonConformities=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.nonConformities(u,o,id),queryFn:()=>getInspectionNonConformities(o,id),enabled:e&&!!id});
export const useAssignees=(u:string,o:string,e:boolean)=>useQuery({queryKey:queryKeys.assignees(u,o),queryFn:listAssignees,enabled:e});
export const useCapa=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.capa(u,o,id),queryFn:({signal})=>getCapa(o,id,signal),enabled:e&&!!id});
