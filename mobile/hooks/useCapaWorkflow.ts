import { useInfiniteQuery,useQuery } from "@tanstack/react-query";
import { mergeDirectoryPages } from "@/lib/directory";
import { queryKeys } from "@/lib/query";
import { getCapaWorkflow,listCapas } from "@/services/capaWorkflowService";
import type { CapaFilters } from "@/types/capaWorkflow";
export function useCapas(u:string,o:string,f:CapaFilters,e=true){const q=useInfiniteQuery({queryKey:queryKeys.capas(u,o,f),queryFn:({pageParam})=>listCapas(o,f,pageParam),initialPageParam:0,getNextPageParam:p=>p.hasMore?p.page+1:undefined,enabled:e});return{...q,items:mergeDirectoryPages(q.data?.pages),total:q.data?.pages[0]?.total??0};}
export const useCapaWorkflow=(u:string,o:string,id:string,e=true)=>useQuery({queryKey:queryKeys.capaWorkflow(u,o,id),queryFn:()=>getCapaWorkflow(o,id),enabled:e&&!!id});
