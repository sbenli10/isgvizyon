import { useInfiniteQuery,useQuery } from "@tanstack/react-query";
import { mergeDirectoryPages } from "@/lib/directory";
import { queryKeys } from "@/lib/query";
import { getFieldDashboard,getVisit,listTasks,listVisits } from "@/services/fieldService";
import { refreshFieldNotifications } from "@/services/fieldNotificationService";
import type { FieldFilters } from "@/types/field";
export function useFieldVisits(u:string,o:string,f:FieldFilters,e:boolean){const q=useInfiniteQuery({queryKey:queryKeys.fieldVisits(u,o,f),queryFn:({pageParam})=>listVisits(f,pageParam),initialPageParam:0,getNextPageParam:p=>p.hasMore?p.page+1:undefined,enabled:e});return{...q,items:mergeDirectoryPages(q.data?.pages),total:q.data?.pages[0]?.total??0};}
export function useFieldTasks(u:string,o:string,f:FieldFilters,e:boolean){const q=useInfiniteQuery({queryKey:queryKeys.fieldTasks(u,o,f),queryFn:({pageParam})=>listTasks(f,pageParam),initialPageParam:0,getNextPageParam:p=>p.hasMore?p.page+1:undefined,enabled:e});return{...q,items:mergeDirectoryPages(q.data?.pages),total:q.data?.pages[0]?.total??0};}
export const useFieldDashboard=(u:string,o:string,e:boolean)=>useQuery({queryKey:queryKeys.fieldDashboard(u,o),queryFn:async()=>{void refreshFieldNotifications();return getFieldDashboard();},enabled:e});
export const useFieldVisit=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.fieldVisit(u,o,id),queryFn:()=>getVisit(id),enabled:e&&!!id});
