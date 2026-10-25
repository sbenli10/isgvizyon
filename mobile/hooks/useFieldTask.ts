import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { AppError,toAppError } from "@/lib/errors";
import type { FieldTask } from "@/types/field";
async function getTask(id:string){const{data,error}=await supabase.rpc("get_mobile_field_task",{p_task_id:id});if(error)throw toAppError(error,"Görev yüklenemedi.");if(!data)throw new AppError("not_found","Görev bulunamadı veya yetkiniz yok.",404);return data as FieldTask&{can_update:boolean};}
export const useFieldTask=(u:string,o:string,id:string,e:boolean)=>useQuery({queryKey:queryKeys.fieldTask(u,o,id),queryFn:()=>getTask(id),enabled:e&&!!id});
