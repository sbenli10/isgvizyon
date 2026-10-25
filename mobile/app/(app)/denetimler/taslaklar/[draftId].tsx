import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { InspectionWizard } from "@/features/inspections/InspectionWizard";
import { Screen, StatusView } from "@/components/ui";
import { getInspectionDraft } from "@/services/inspectionDraftService";
import { useAuth } from "@/providers/AuthProvider";
import type { InspectionDraft } from "@/types/inspection";
export default function DraftDetail(){const a=useAuth();const p=useLocalSearchParams<{draftId?:string|string[]}>();const id=Array.isArray(p.draftId)?p.draftId[0]??"":p.draftId??"";const[draft,setDraft]=useState<InspectionDraft|null|undefined>();useEffect(()=>{void getInspectionDraft(id,a.user!.id,a.activeWorkspace!.workspace_id!).then(setDraft)},[a.activeWorkspace,a.user,id]);if(draft===undefined)return <Screen scroll={false}><StatusView loading title="Taslak yükleniyor"/></Screen>;if(!draft)return <Screen scroll={false}><StatusView title="Taslak bulunamadı" message="Taslak bu kullanıcıya veya aktif organizasyona ait değil."/></Screen>;return <InspectionWizard initial={draft}/>}
