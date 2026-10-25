import { useState } from "react";
import { StyleSheet,Text,TextInput } from "react-native";
import { router,useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { PrimaryButton,Screen,StatusView,Title } from "@/components/ui";
import { useCapaWorkflow } from "@/hooks/useCapaWorkflow";
import { requestCapaCompletion } from "@/services/capaWorkflowService";
import { useAuth } from "@/providers/AuthProvider";
import { toUserMessage } from "@/lib/errors";
import { useTheme } from "@/constants/theme";

export default function CompletionScreen(){const colors=useTheme(),auth=useAuth(),p=useLocalSearchParams<{capaId?:string|string[]}>(),id=Array.isArray(p.capaId)?p.capaId[0]??"":p.capaId??"",q=useCapaWorkflow(auth.user!.id,auth.activeWorkspace!.workspace_id!,id,true),[note,setNote]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");async function submit(){if(!q.data||note.trim().length<5||busy)return;setBusy(true);setError("");try{await requestCapaCompletion(id,note.trim(),q.data.version,randomUUID());router.replace(`/(app)/dof/${id}` as never);}catch(e){setError(toUserMessage(e));}finally{setBusy(false);}}if(q.isLoading)return <Screen><StatusView loading title="DÖF yükleniyor"/></Screen>;if(!q.data?.permissions.canRequestCompletion)return <Screen><StatusView title="Talep gönderilemiyor" message="DÖF sorumlusu değilsiniz, kayıt uygun durumda değil veya bekleyen talep var."/></Screen>;return <Screen><Title subtitle="Talep yetkili kişi tarafından onaylanana kadar DÖF tamamlanmış sayılmaz.">Tamamlanma Talebi</Title><TextInput accessibilityLabel="Kapanış açıklaması" value={note} onChangeText={setNote} placeholder="Yapılan çalışmayı ve sonucu açıklayın" placeholderTextColor={colors.muted} multiline maxLength={2000} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>{error?<Text style={{color:colors.danger}}>{error}</Text>:null}<PrimaryButton title="Talebi Gönder" loading={busy} disabled={note.trim().length<5} onPress={()=>void submit()}/></Screen>}
const s=StyleSheet.create({input:{minHeight:160,borderWidth:1,borderRadius:14,padding:12,textAlignVertical:"top"}});
