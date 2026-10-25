import { useState } from "react";
import { Text,View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Card,LabelValue,PrimaryButton,Screen,StatusView,Title } from "@/components/ui";
import { useFieldTask } from "@/hooks/useFieldTask";
import { useAuth } from "@/providers/AuthProvider";
import { updateTask } from "@/services/fieldService";
import { displayDate } from "@/lib/directory";
import { toAppError } from "@/lib/errors";
import { useTheme } from "@/constants/theme";
export default function TaskDetail(){const c=useTheme(),a=useAuth(),p=useLocalSearchParams<{taskId?:string|string[]}>(),id=Array.isArray(p.taskId)?p.taskId[0]??"":p.taskId??"",q=useFieldTask(a.user!.id,a.activeWorkspace!.workspace_id!,id,true),[busy,setBusy]=useState(false),[error,setError]=useState("");async function change(status:"in_progress"|"completed"){if(!q.data||busy)return;setBusy(true);try{await updateTask(id,status,q.data.version,randomUUID());await q.refetch();}catch(e){setError(toAppError(e).message);}finally{setBusy(false);}}if(q.isLoading)return <Screen><StatusView loading title="Görev yükleniyor"/></Screen>;if(q.isError||!q.data)return <Screen><StatusView title="Görev açılamadı" message="Görev size atanmamış veya erişim yetkiniz yok."/></Screen>;const x=q.data;return <Screen><Title subtitle={`${x.priority} · ${x.status}`}>{x.title}</Title><Card><LabelValue label="Firma" value={x.company_name}/><LabelValue label="Görev türü/kaynak" value={x.source}/><LabelValue label="Atayan" value={x.creator_name}/><LabelValue label="Sorumlu" value={x.assigned_to}/><LabelValue label="Termin" value={displayDate(x.due_date)}/><LabelValue label="Açıklama" value={x.description}/><LabelValue label="İlgili ziyaret" value={x.related_visit_id}/></Card>{error?<Text style={{color:c.danger}}>{error}</Text>:null}<View style={{gap:10}}>{x.can_update&&x.status==="open"?<PrimaryButton title="Görevi Başlat" loading={busy} onPress={()=>void change("in_progress")}/>:null}{x.can_update&&["open","in_progress"].includes(x.status)?<PrimaryButton title="Görevi Tamamla" loading={busy} onPress={()=>void change("completed")}/>:null}</View></Screen>}
