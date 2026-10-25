import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getIncidentInvestigation } from "@/services/incidentInvestigationService";
export const investigationKey=(u:string,o:string,id:string)=>["mobile","incident-investigation",u,o,id] as const;
export function useIncidentInvestigation(userId:string,workspaceId:string,incidentId:string,enabled=true){return useQuery({queryKey:investigationKey(userId,workspaceId,incidentId),queryFn:()=>getIncidentInvestigation(incidentId),enabled:enabled&&Boolean(incidentId)});}
export function useInvestigationMutation(userId:string,workspaceId:string,incidentId:string,fn:()=>Promise<unknown>){const client=useQueryClient();return useMutation({mutationFn:fn,onSuccess:async()=>{await client.invalidateQueries({queryKey:investigationKey(userId,workspaceId,incidentId)});await client.invalidateQueries({queryKey:["mobile","incident",userId,workspaceId,incidentId]});}});}
