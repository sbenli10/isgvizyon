import { useEffect, useState } from "react";
import { Text, TextInput } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { Card, LabelValue, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { useAuth } from "@/providers/AuthProvider";
import { usePpeCompanyEmployees, usePpeEmployee, usePpeSetup } from "@/hooks/usePpe";
import { emptyInspectionDraft, validateInspection, type PpeInspectionDraft } from "@/types/ppe";
import { deletePpeDraft, getLatestPpeDraft, savePpeDraft } from "@/services/ppeDraftService";
import { removePpeEvidence, selectPpeEvidence, uploadPpeEvidence } from "@/services/ppePhotoService";
import { submitPpeInspection } from "@/services/ppeService";
import { useNetwork } from "@/providers/NetworkProvider";
import { useTheme } from "@/constants/theme";

export default function NewInspection() {
  const colors = useTheme();
  const auth = useAuth();
  const network = useNetwork();
  const setup = usePpeSetup(auth.user!.id, auth.activeWorkspace!.workspace_id!);
  const [draft, setDraft] = useState<PpeInspectionDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const employees = usePpeCompanyEmployees(auth.user!.id, auth.activeWorkspace!.workspace_id!, draft?.companyId ?? "", Boolean(draft?.companyId));
  const detail = usePpeEmployee(auth.user!.id, auth.activeWorkspace!.workspace_id!, draft?.employeeId ?? "", Boolean(draft?.employeeId));

  useEffect(() => {
    void getLatestPpeDraft<PpeInspectionDraft>("inspection", auth.user!.id, auth.activeWorkspace!.workspace_id!)
      .then((saved) => setDraft(saved ?? emptyInspectionDraft(auth.user!.id, auth.activeWorkspace!.workspace_id!, randomUUID())));
  }, [auth.user, auth.activeWorkspace]);
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => void savePpeDraft("inspection", draft), 450);
    return () => clearTimeout(timer);
  }, [draft]);

  if (!draft || setup.isLoading) return <StatusView title="Kontrol formu hazırlanıyor" loading />;
  if (!setup.data) return <StatusView title="KKD verileri yüklenemedi" />;

  const capture = async (camera: boolean) => {
    const photo = await selectPpeEvidence(draft.id, camera);
    if (photo) setDraft({ ...draft, photos: [...draft.photos, photo] });
  };
  const submit = async () => {
    const errors = validateInspection(draft);
    if (errors.length) { setError(errors[0]!); return; }
    if (!network.online) { setError("Kontrol kaydı için internet bağlantısı gerekir."); return; }
    setBusy(true);
    const paths: string[] = [];
    try {
      for (const photo of draft.photos) paths.push(await uploadPpeEvidence(photo, auth.user!.id, auth.activeWorkspace!.workspace_id!, draft.clientMutationId));
      const result = await submitPpeInspection(draft, paths);
      await deletePpeDraft("inspection", draft.id, draft.userId, draft.workspaceId);
      router.replace(`/(app)/kkd/kontrol/${result.inspectionId}` as never);
    } catch (cause) {
      await removePpeEvidence(paths);
      setError(cause instanceof Error ? cause.message : "Kontrol kaydedilemedi.");
    } finally { setBusy(false); }
  };

  const activeAssignments = (detail.data?.assignments ?? []).filter((item) => ["assigned", "replacement_due"].includes(item.status));
  return <Screen>
    <Title subtitle="Saha sonucu sunucu zamanıyla kaydedilir">KKD saha kontrolü</Title>
    <Card><Text style={{ color: colors.text, fontWeight: "800" }}>Firma</Text>{setup.data.companies.map((company) => <PrimaryButton key={company.id} title={`${draft.companyId === company.id ? "✓ " : ""}${company.name}`} onPress={() => setDraft({ ...draft, companyId: company.id, employeeId: "", assignmentId: "" })} />)}</Card>
    {draft.companyId ? <Card><Text style={{ color: colors.text, fontWeight: "800" }}>Çalışan</Text>{employees.data?.map((employee) => <PrimaryButton key={employee.id} title={`${draft.employeeId === employee.id ? "✓ " : ""}${employee.full_name}`} onPress={() => setDraft({ ...draft, employeeId: employee.id, assignmentId: "" })} />)}</Card> : null}
    {draft.employeeId ? <Card><Text style={{ color: colors.text, fontWeight: "800" }}>Kontrol edilen aktif KKD</Text>{activeAssignments.map((item) => <PrimaryButton key={item.id} title={`${draft.assignmentId === item.id ? "✓ " : ""}${item.item_name}`} onPress={() => setDraft({ ...draft, assignmentId: item.id })} />)}</Card> : null}
    <Card>
      <PrimaryButton title={`${draft.present ? "✓ " : ""}Mevcut`} onPress={() => setDraft({ ...draft, present: !draft.present })} />
      <PrimaryButton title={`${draft.inUse ? "✓ " : ""}Kullanılıyor`} onPress={() => setDraft({ ...draft, inUse: !draft.inUse })} />
      <PrimaryButton title={`${draft.compliance === "compliant" ? "✓ " : ""}Uygun`} onPress={() => setDraft({ ...draft, compliance: "compliant", issue: "none" })} />
      <PrimaryButton title={`${draft.compliance === "non_compliant" ? "✓ " : ""}Uygunsuz`} onPress={() => setDraft({ ...draft, compliance: "non_compliant" })} />
      {draft.compliance === "non_compliant" ? <><Text style={{ color: colors.muted, fontWeight: "700" }}>Gerekli işlem</Text>{(["missing", "damaged", "expired"] as const).map((issue) => <PrimaryButton key={issue} title={`${draft.issue === issue ? "✓ " : ""}${issue === "missing" ? "Eksik / kayıp" : issue === "damaged" ? "Hasarlı" : "Süresi geçmiş"}`} onPress={() => setDraft({ ...draft, issue })} />)}</> : null}
      <TextInput accessibilityLabel="Kontrol açıklaması" value={draft.notes} onChangeText={(notes) => setDraft({ ...draft, notes })} placeholder="Açıklama" placeholderTextColor={colors.muted} multiline style={{ minHeight: 80, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, color: colors.text, textAlignVertical: "top" }} />
      <PrimaryButton title="Kameradan kanıt ekle" onPress={() => void capture(true)} /><PrimaryButton title="Galeriden kanıt ekle" onPress={() => void capture(false)} /><LabelValue label="Kanıt" value={String(draft.photos.length)} />
    </Card>
    {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}<PrimaryButton title="Kontrolü kaydet" loading={busy} onPress={() => void submit()} />
  </Screen>;
}
