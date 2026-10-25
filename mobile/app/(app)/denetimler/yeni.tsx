import { randomUUID } from "expo-crypto";
import { InspectionWizard } from "@/features/inspections/InspectionWizard";
import { emptyDraft } from "@/lib/inspectionRules";
import { useAuth } from "@/providers/AuthProvider";
export default function NewInspection(){const a=useAuth();const id=randomUUID();return <InspectionWizard initial={emptyDraft(a.user!.id,a.activeWorkspace!.workspace_id!,id,randomUUID())}/>}
