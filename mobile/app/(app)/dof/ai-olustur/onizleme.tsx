import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { Camera, Check, ChevronRight, FileText, ImagePlus, Search, Trash2, UserRound, X } from "lucide-react-native";
import { Card, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { radius, useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { useNetwork } from "@/providers/NetworkProvider";
import { queryClient } from "@/lib/query";
import { aiConfidenceLabel, applyCommonAssignment, dateAfterDays, hasValidSelectedSuggestions } from "@/lib/aiCapaUx";
import { validFutureDeadline } from "@/lib/riskCapaRules";
import { deleteAiCapaDraft, deleteAiCapaLocalPhoto, getAiCapaDraft, saveAiCapaDraft } from "@/services/aiCapaDraftService";
import { getAiCapaSetup, submitAiCapaBatch, type AiCapaSetup } from "@/services/aiCapaService";
import { removeAiCapaPhoto, selectAiCapaPhoto, uploadFindingCapaPhoto, uploadManualCapaPhoto } from "@/services/aiCapaPhotoService";
import { toAppError } from "@/lib/errors";
import { createAndShareAiCapaReport } from "@/services/aiCapaReportService";
import type { AiCapaDraft, AiCapaPriority, EditableAiCapaSuggestion } from "@/types/aiCapa";

const priorities: AiCapaPriority[] = ["Kritik", "Yüksek", "Orta", "Düşük"];
const MAX_FINDING_PHOTOS = 4;
type Step = "findings" | "assignment" | "preview" | "success";
type BatchResult = Awaited<ReturnType<typeof submitAiCapaBatch>>;

function findingPhotos(item: EditableAiCapaSuggestion) {
  return item.evidencePhotos?.length ? item.evidencePhotos : item.evidencePhoto ? [item.evidencePhoto] : [];
}

export default function AiCapaPreview() {
  const colors = useTheme();
  const auth = useAuth();
  const network = useNetwork();
  const params = useLocalSearchParams<{ draftId?: string | string[] }>();
  const id = Array.isArray(params.draftId) ? params.draftId[0] ?? "" : params.draftId ?? "";
  const [draft, setDraft] = useState<AiCapaDraft | null>(null);
  const [people, setPeople] = useState<AiCapaSetup["assignees"]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState<Step>("findings");
  const [commonAssignee, setCommonAssignee] = useState("");
  const [commonDeadline, setCommonDeadline] = useState("");
  const [commonPriority, setCommonPriority] = useState<AiCapaPriority | null>(null);
  const [overrides, setOverrides] = useState<Set<string>>(new Set());
  const [assigneeTarget, setAssigneeTarget] = useState<string | "common" | null>(null);
  const [assigneeSearch, setAssigneeSearch] = useState("");
  const [dateTarget, setDateTarget] = useState<string | "common" | null>(null);
  const [result, setResult] = useState<BatchResult | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getAiCapaDraft(id, auth.user!.id, auth.activeWorkspace!.workspace_id!),
      getAiCapaSetup(auth.activeWorkspace!.workspace_id!),
    ]).then(([saved, setup]) => {
      if (!active) return;
      setDraft(saved ? { ...saved, suggestions: saved.suggestions.map((item) => ({ ...item, evidencePhotos: findingPhotos(item) })) } : null);
      setPeople(setup.assignees);
      const selected = saved?.suggestions.filter((item) => item.selected) ?? [];
      if (selected.length && selected.every((item) => item.assignedUserId === selected[0]?.assignedUserId)) setCommonAssignee(selected[0]?.assignedUserId ?? "");
      if (selected.length && selected.every((item) => item.deadline === selected[0]?.deadline)) setCommonDeadline(selected[0]?.deadline ?? "");
      setLoading(false);
    }).catch((cause) => {
      setError(toAppError(cause).message);
      setLoading(false);
    });
    return () => { active = false; };
  }, [auth.activeWorkspace, auth.user, id]);

  useEffect(() => {
    if (!draft || step === "success") return;
    const timer = setTimeout(() => { void saveAiCapaDraft(draft).catch(() => setError("Taslak kaydedilemedi.")); }, 350);
    return () => clearTimeout(timer);
  }, [draft, step]);

  const selected = useMemo(() => draft?.suggestions.filter((item) => item.selected) ?? [], [draft]);
  const filteredPeople = useMemo(() => {
    const search = assigneeSearch.trim().toLocaleLowerCase("tr-TR");
    return search ? people.filter((person) => `${person.full_name} ${person.role}`.toLocaleLowerCase("tr-TR").includes(search)) : people;
  }, [assigneeSearch, people]);
  const remainingCapa = useMemo(() => {
    const item = auth.billing?.entitlements.find((entry) => entry.featureKey === "capa.count");
    if (!item?.isEnabled) return "DÖF erişimi yok";
    return item.limitValue == null ? "Sınırsız DÖF" : `${Math.max(0, item.limitValue - item.currentUsage)} DÖF hakkı kaldı`;
  }, [auth.billing]);

  function patch(suggestionId: string, value: Partial<EditableAiCapaSuggestion>) {
    setDraft((current) => current ? { ...current, suggestions: current.suggestions.map((item) => item.suggestionId === suggestionId ? { ...item, ...value } : item) } : current);
  }

  async function remove(suggestionId: string) {
    const photos = draft?.suggestions.find((item) => item.suggestionId === suggestionId);
    for (const photo of photos ? findingPhotos(photos) : []) {
      deleteAiCapaLocalPhoto(photo.localUri);
      await removeAiCapaPhoto(photo.uploadedPath);
    }
    setDraft((current) => current ? { ...current, suggestions: current.suggestions.filter((item) => item.suggestionId !== suggestionId) } : current);
    setOverrides((current) => { const next = new Set(current); next.delete(suggestionId); return next; });
  }

  function addManualFinding() {
    const suggestionId = randomUUID();
    setDraft((current) => current ? {
      ...current,
      suggestions: [...current.suggestions, {
        suggestionId,
        findingDescription: "",
        riskDescription: "",
        correctiveAction: "",
        suggestedPriority: "Orta",
        confidence: 0,
        sourcePhotoPath: current.photo?.uploadedPath ?? "manual-entry",
        warnings: [],
        selected: true,
        assignedUserId: commonAssignee,
        deadline: commonDeadline,
        isManual: true,
      }],
    } : current);
  }

  async function pickFindingPhoto(suggestionId: string, camera: boolean) {
    if (!draft || photoBusyId) return;
    const item = draft.suggestions.find((value) => value.suggestionId === suggestionId);
    if (!item || findingPhotos(item).length >= MAX_FINDING_PHOTOS) {
      setError("Her bulguya en fazla 4 fotoğraf ekleyebilirsiniz.");
      return;
    }
    setPhotoBusyId(suggestionId); setError("");
    try {
      const next = await selectAiCapaPhoto(draft.id, camera);
      if (!next) return;
      patch(suggestionId, { evidencePhotos: [...findingPhotos(item), next], evidencePhoto: null });
    } catch (cause) {
      setError(toAppError(cause, "Bulgu fotoğrafı eklenemedi.").message);
    } finally {
      setPhotoBusyId(null);
    }
  }

  async function removeFindingPhoto(suggestionId: string, photoId: string) {
    if (photoBusyId) return;
    const item = draft?.suggestions.find((value) => value.suggestionId === suggestionId);
    const photos = item ? findingPhotos(item) : [];
    const photo = photos.find((value) => value.id === photoId);
    deleteAiCapaLocalPhoto(photo?.localUri);
    await removeAiCapaPhoto(photo?.uploadedPath);
    patch(suggestionId, { evidencePhotos: photos.filter((value) => value.id !== photoId), evidencePhoto: null });
  }

  function applyCommon(nextAssignee = commonAssignee, nextDeadline = commonDeadline, nextPriority = commonPriority) {
    setDraft((current) => current ? { ...current, suggestions: applyCommonAssignment(current.suggestions, nextAssignee, nextDeadline, nextPriority) } : current);
  }

  function chooseAssignee(userId: string) {
    if (!assigneeTarget) return;
    if (assigneeTarget === "common") {
      setCommonAssignee(userId);
      applyCommon(userId, commonDeadline, commonPriority);
    } else patch(assigneeTarget, { assignedUserId: userId });
    setAssigneeTarget(null);
    setAssigneeSearch("");
  }

  function chooseQuickDeadline(days: number) {
    const deadline = dateAfterDays(days);
    setCommonDeadline(deadline);
    applyCommon(commonAssignee, deadline, commonPriority);
  }

  function onDateChange(event: DateTimePickerEvent, value?: Date) {
    if (Platform.OS === "android") setDateTarget(null);
    if (event.type === "dismissed" || !value || !dateTarget) return;
    const deadline = value.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
    if (dateTarget === "common") {
      setCommonDeadline(deadline);
      applyCommon(commonAssignee, deadline, commonPriority);
    } else patch(dateTarget, { deadline });
  }

  function continueFromFindings() {
    if (!draft || !hasValidSelectedSuggestions(draft.suggestions)) {
      setError("Devam etmek için en az bir geçerli bulguyu seçin ve zorunlu metinleri tamamlayın.");
      return;
    }
    setError("");
    setStep("assignment");
  }

  function continueFromAssignment() {
    if (!selected.length || selected.some((item) => !item.assignedUserId || !validFutureDeadline(item.deadline))) {
      setError("Seçili her bulgu için aktif sorumlu ve bugünden eski olmayan termin seçin.");
      return;
    }
    setError("");
    setStep("preview");
  }

  async function save() {
    if (!draft || sending.current || !network.online) return;
    if (selected.some((item) => !item.assignedUserId || !validFutureDeadline(item.deadline))) {
      setError("Sorumlu ve termin bilgilerini kontrol edin.");
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    const transientUploads: string[] = [];
    let uploadsPersisted = false;
    try {
      let submission = draft;
      const previousAiPhotoPath = draft.entryMode === "manual" && draft.photo?.uploadedPath?.includes("/ai-capa/")
        ? draft.photo.uploadedPath
        : null;
      if (draft.entryMode === "manual" && draft.photo) {
        const wasUploaded = Boolean(draft.photo.uploadedPath);
        const sourcePhotoPath = await uploadManualCapaPhoto(
          draft.photo,
          draft.userId,
          draft.workspaceId,
          draft.batchClientMutationId,
        );
        if (!wasUploaded) transientUploads.push(sourcePhotoPath);
        submission = {
          ...draft,
          photo: { ...draft.photo, uploadedPath: sourcePhotoPath },
          suggestions: draft.suggestions.map((item) => ({ ...item, sourcePhotoPath })),
        };
      }
      const suggestions: EditableAiCapaSuggestion[] = [];
      for (const item of submission.suggestions) {
        if (!item.selected) { suggestions.push(item); continue; }
        const uploadedPhotos: NonNullable<EditableAiCapaSuggestion["evidencePhotos"]> = [];
        for (const photo of findingPhotos(item).slice(0, MAX_FINDING_PHOTOS)) {
          const wasUploaded = Boolean(photo.uploadedPath);
          const uploadedPath = await uploadFindingCapaPhoto(photo, submission.userId, submission.workspaceId, submission.batchClientMutationId, item.suggestionId);
          if (!wasUploaded) transientUploads.push(uploadedPath);
          uploadedPhotos.push({ ...photo, uploadedPath });
        }
        suggestions.push({ ...item, evidencePhotos: uploadedPhotos, evidencePhoto: null });
      }
      submission = await saveAiCapaDraft({ ...submission, suggestions });
      uploadsPersisted = true;
      setDraft(submission);
      const response = await submitAiCapaBatch(submission);
      setResult(response);
      await deleteAiCapaDraft(submission.id, submission.userId, submission.workspaceId);
      await removeAiCapaPhoto(previousAiPhotoPath);
      await queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] === "mobile" && query.queryKey[1] === "capas" });
      setStep("success");
    } catch (cause) {
      if (!uploadsPersisted) await Promise.all(transientUploads.map((path) => removeAiCapaPhoto(path)));
      setError(toAppError(cause).message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function shareReport() {
    if (!draft || reportBusy || !selected.length) return;
    setReportBusy(true);
    setError("");
    try {
      await createAndShareAiCapaReport({
        reportDate: new Date().toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }),
        preparerName: auth.profile?.full_name?.trim() || auth.user?.email || "İSG Uzmanı",
        companyName: draft.companyName || "Seçili firma",
        location: draft.location,
        items: selected.map((item) => ({
          findingDescription: item.findingDescription,
          riskDescription: item.riskDescription,
          correctiveAction: item.correctiveAction,
          priority: item.suggestedPriority,
          assigneeName: people.find((person) => person.user_id === item.assignedUserId)?.full_name || "Belirlenecek",
          deadline: item.deadline ? new Date(`${item.deadline}T12:00:00`).toLocaleDateString("tr-TR") : "Belirlenecek",
        })),
      }, draft.photo?.localUri, selected.map((item) => findingPhotos(item).map((photo) => photo.localUri)));
    } catch (cause) {
      setError(toAppError(cause, "DÖF raporu oluşturulamadı.").message);
    } finally {
      setReportBusy(false);
    }
  }

  if (loading) return <Screen><StatusView loading title="Öneriler yükleniyor" /></Screen>;
  if (!draft) return <Screen><StatusView title="Taslak bulunamadı" /></Screen>;
  if (step === "success" && result) return <Success result={result} />;

  return <Screen>
    <StepHeader step={step} />
    {step === "findings" ? <>
      <Title subtitle={draft.entryMode === "manual" ? "Bulgu bilgilerini tamamlayın." : `${draft.suggestions.length} öneri bulundu. Gereksiz olanları kaldırabilirsiniz.`}>Bulguları Kontrol Et</Title>
      {draft.entryMode !== "manual" ? <Text style={{ color: colors.warning, fontWeight: "700" }}>AI önerisi kullanıcı tarafından doğrulanmalıdır.</Text> : null}
      {draft.suggestions.map((item, index) => <Card key={item.suggestionId}>
        <View style={styles.cardTop}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.selected }} onPress={() => patch(item.suggestionId, { selected: !item.selected })} style={[styles.check, { borderColor: item.selected ? colors.primary : colors.border, backgroundColor: item.selected ? colors.primary : "transparent" }]}>{item.selected ? <Check color="#fff" size={18} /> : null}</Pressable>
          <View style={styles.grow}><Text style={[styles.cardTitle, { color: colors.text }]}>Bulgu {index + 1}</Text><View style={styles.badges}>{!item.isManual ? <><Badge text="AI önerisi" /><Badge text={aiConfidenceLabel(item.confidence)} /></> : <Badge text="Manuel bulgu" />}</View></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Bulguyu kaldır" onPress={() => void remove(item.suggestionId)} style={styles.iconButton}><Trash2 color={colors.danger} size={21} /></Pressable>
        </View>
        {draft.photo && findingPhotos(item).length === 0 ? <><Text style={[styles.fieldLabel, { color: colors.muted }]}>Ortak kaynak fotoğrafı</Text><Image source={{ uri: draft.photo.localUri }} style={styles.photo} /></> : null}
        <View style={styles.findingPhotoSection}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>Bu bulgunun fotoğrafları ({findingPhotos(item).length}/{MAX_FINDING_PHOTOS})</Text>
          {findingPhotos(item).length ? <View style={styles.photoGrid}>{findingPhotos(item).map((photo, photoIndex) => <View key={photo.id} style={[styles.photoThumbWrap, { borderColor: colors.border }]}><Image accessibilityLabel={`${index + 1}. bulgu ${photoIndex + 1}. fotoğrafı`} source={{ uri: photo.localUri }} style={styles.photoThumb} /><Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}. bulgu ${photoIndex + 1}. fotoğrafını kaldır`} disabled={photoBusyId !== null} onPress={() => void removeFindingPhoto(item.suggestionId, photo.id)} style={[styles.thumbRemove, { backgroundColor: colors.surface }]}><Trash2 color={colors.danger} size={18} /></Pressable></View>)}</View> : <Text style={{ color: colors.muted }}>Bu bulguya özel fotoğraf eklenmedi.</Text>}
          <View style={styles.photoActions}>
            <View style={styles.photoAction}><PrimaryButton title="Kamera" loading={photoBusyId === item.suggestionId} disabled={photoBusyId !== null || findingPhotos(item).length >= MAX_FINDING_PHOTOS} onPress={() => void pickFindingPhoto(item.suggestionId, true)} /></View>
            <View style={styles.photoAction}><PrimaryButton title="Galeriden ekle" disabled={photoBusyId !== null || findingPhotos(item).length >= MAX_FINDING_PHOTOS} onPress={() => void pickFindingPhoto(item.suggestionId, false)} /></View>
          </View>
          {findingPhotos(item).length >= MAX_FINDING_PHOTOS ? <Text style={{ color: colors.muted, fontSize: 13 }}>Bu bulgu için 4 fotoğraf sınırına ulaşıldı.</Text> : null}
        </View>
        <Field label="Bulgu açıklaması" value={item.findingDescription} onChange={(value) => patch(item.suggestionId, { findingDescription: value })} />
        <Field label="Risk açıklaması" value={item.riskDescription} onChange={(value) => patch(item.suggestionId, { riskDescription: value })} />
        <Field label="Düzeltici faaliyet" value={item.correctiveAction} onChange={(value) => patch(item.suggestionId, { correctiveAction: value })} />
        <Text style={[styles.fieldLabel, { color: colors.muted }]}>Önerilen öncelik</Text>
        <View style={styles.wrap}>{priorities.map((priority) => <Choice key={priority} label={priority} selected={item.suggestedPriority === priority} onPress={() => patch(item.suggestionId, { suggestedPriority: priority })} />)}</View>
        {item.warnings.length ? <Text style={{ color: colors.warning, fontSize: 13 }}>{item.warnings.join(" · ")}</Text> : null}
      </Card>)}
      <PrimaryButton title="Manuel bulgu ekle" onPress={addManualFinding} />
      {error ? <ErrorText value={error} /> : null}
      <PrimaryButton title="Sorumlu ve termin seç" disabled={!hasValidSelectedSuggestions(draft.suggestions)} onPress={continueFromFindings} />
    </> : null}

    {step === "assignment" ? <>
      <Title subtitle={`${selected.length} seçili bulguya ortak değerler uygulanır.`}>Sorumlu ve Termin</Title>
      <Card>
        <SelectRow icon={<UserRound color={colors.primary} />} label="Ortak sorumlu" value={people.find((person) => person.user_id === commonAssignee)?.full_name || "Seçin"} onPress={() => setAssigneeTarget("common")} />
        <Text style={[styles.fieldLabel, { color: colors.muted }]}>Hızlı termin</Text>
        <View style={styles.wrap}>{[3, 7, 14, 30].map((days) => <Choice key={days} label={`${days} gün`} selected={commonDeadline === dateAfterDays(days)} onPress={() => chooseQuickDeadline(days)} />)}<Choice label="Takvimden seç" selected={Boolean(commonDeadline) && ![3, 7, 14, 30].some((days) => commonDeadline === dateAfterDays(days))} onPress={() => setDateTarget("common")} /></View>
        {commonDeadline ? <Text style={{ color: colors.text, fontWeight: "800" }}>Termin: {new Date(`${commonDeadline}T12:00:00`).toLocaleDateString("tr-TR")}</Text> : null}
        <Text style={[styles.fieldLabel, { color: colors.muted }]}>Ortak öncelik (isteğe bağlı)</Text>
        <View style={styles.wrap}>{priorities.map((priority) => <Choice key={priority} label={priority} selected={commonPriority === priority} onPress={() => { const next = commonPriority === priority ? null : priority; setCommonPriority(next); applyCommon(commonAssignee, commonDeadline, next); }} />)}</View>
      </Card>

      {selected.map((item, index) => <Card key={item.suggestionId}>
        <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{index + 1}. {item.findingDescription}</Text>
        <Text style={{ color: colors.muted }}>{people.find((person) => person.user_id === item.assignedUserId)?.full_name || "Sorumlu seçilmedi"} · {item.deadline || "Termin seçilmedi"} · {item.suggestedPriority}</Text>
        <Choice label={overrides.has(item.suggestionId) ? "Ortak değerleri kullan" : "Bu bulgu için farklı ata"} selected={overrides.has(item.suggestionId)} onPress={() => setOverrides((current) => { const next = new Set(current); if (next.has(item.suggestionId)) next.delete(item.suggestionId); else next.add(item.suggestionId); return next; })} />
        {overrides.has(item.suggestionId) ? <View style={styles.override}>
          <PrimaryButton title="Farklı sorumlu seç" onPress={() => setAssigneeTarget(item.suggestionId)} />
          <PrimaryButton title="Farklı termin seç" onPress={() => setDateTarget(item.suggestionId)} />
          <View style={styles.wrap}>{priorities.map((priority) => <Choice key={priority} label={priority} selected={item.suggestedPriority === priority} onPress={() => patch(item.suggestionId, { suggestedPriority: priority })} />)}</View>
        </View> : null}
      </Card>)}
      {error ? <ErrorText value={error} /> : null}
      <View style={styles.footerActions}><PrimaryButton title="Geri" onPress={() => setStep("findings")} /><PrimaryButton title="Önizle" onPress={continueFromAssignment} /></View>
    </> : null}

    {step === "preview" ? <>
      <Title subtitle="Kaydetme işlemi tüm seçili maddeler için tek transaction olarak çalışır.">Önizleme</Title>
      <Card>
        <Summary label="Firma" value={draft.companyName || "Seçili firma"} />
        <Summary label="Bulgu sayısı" value={String(selected.length)} />
        <Summary label="Plan" value={remainingCapa} />
        {draft.location ? <Summary label="Bölüm / saha" value={draft.location} /> : null}
        {draft.photo ? <Image source={{ uri: draft.photo.localUri }} style={styles.photo} /> : null}
      </Card>
      {selected.map((item, index) => <Card key={item.suggestionId}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{index + 1}. {item.findingDescription}</Text>
        {findingPhotos(item).length ? <View style={styles.photoGrid}>{findingPhotos(item).map((photo, photoIndex) => <Image key={photo.id} accessibilityLabel={`${index + 1}. bulgu ${photoIndex + 1}. fotoğrafı önizlemesi`} source={{ uri: photo.localUri }} style={styles.previewThumb} />)}</View> : null}
        <Summary label="Sorumlu" value={people.find((person) => person.user_id === item.assignedUserId)?.full_name || "—"} />
        <Summary label="Termin" value={new Date(`${item.deadline}T12:00:00`).toLocaleDateString("tr-TR")} />
        <Summary label="Öncelik" value={item.suggestedPriority} />
      </Card>)}
      {!network.online ? <Text style={{ color: colors.warning, fontWeight: "700" }}>Bağlantı geldiğinde kaydedebilirsiniz. Taslağınız korunuyor.</Text> : null}
      {error ? <ErrorText value={error} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="DÖF raporunu PDF olarak oluştur ve paylaş" disabled={reportBusy} onPress={() => void shareReport()} style={[styles.reportButton, { borderColor: colors.primary, opacity: reportBusy ? 0.6 : 1 }]}><FileText color={colors.primary} size={21} /><Text style={{ color: colors.primary, fontWeight: "900" }}>{reportBusy ? "Rapor hazırlanıyor…" : "DÖF Raporunu Oluştur"}</Text></Pressable>
      <View style={styles.footerActions}><PrimaryButton title="Geri" disabled={busy} onPress={() => setStep("assignment")} /><PrimaryButton title="Kaydet ve Takibe Al" loading={busy} disabled={busy || !network.online} onPress={() => void save()} /></View>
    </> : null}

    <AssigneeSheet visible={assigneeTarget !== null} people={filteredPeople} search={assigneeSearch} onSearch={setAssigneeSearch} onClose={() => { setAssigneeTarget(null); setAssigneeSearch(""); }} onSelect={chooseAssignee} />
    {dateTarget ? <DateTimePicker value={new Date(`${dateTarget === "common" ? commonDeadline || dateAfterDays(7) : draft.suggestions.find((item) => item.suggestionId === dateTarget)?.deadline || dateAfterDays(7)}T12:00:00`)} minimumDate={new Date()} mode="date" display={Platform.OS === "ios" ? "inline" : "default"} onChange={onDateChange} /> : null}
    {Platform.OS === "ios" && dateTarget ? <PrimaryButton title="Tarih seçimini kapat" onPress={() => setDateTarget(null)} /> : null}
  </Screen>;
}

function StepHeader({ step }: { step: Step }) {
  const colors = useTheme();
  const current = step === "findings" ? 1 : step === "assignment" ? 2 : 3;
  return <View accessibilityLabel={`Adım ${current} / 3`} style={styles.steps}>{[1, 2, 3].map((value) => <View key={value} style={[styles.step, { backgroundColor: value <= current ? colors.primary : colors.border }]} />)}</View>;
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const colors = useTheme();
  return <View style={styles.field}><Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} multiline maxLength={4000} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceMuted }]} /></View>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? `${colors.primary}18` : "transparent" }]}><Text style={{ color: colors.text, fontWeight: selected ? "800" : "600" }}>{label}</Text></Pressable>;
}

function Badge({ text }: { text: string }) {
  const colors = useTheme();
  return <Text style={[styles.badge, { color: colors.primary, backgroundColor: `${colors.primary}16` }]}>{text}</Text>;
}

function SelectRow({ icon, label, value, onPress }: { icon: React.ReactNode; label: string; value: string; onPress: () => void }) {
  const colors = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.selectRow}>{icon}<View style={styles.grow}><Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text><Text style={[styles.selectValue, { color: colors.text }]} numberOfLines={1}>{value}</Text></View><ChevronRight color={colors.muted} /></Pressable>;
}

function Summary({ label, value }: { label: string; value: string }) {
  const colors = useTheme();
  return <View style={styles.summary}><Text style={{ color: colors.muted, fontWeight: "700" }}>{label}</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{value}</Text></View>;
}

function ErrorText({ value }: { value: string }) {
  const colors = useTheme();
  return <Text accessibilityRole="alert" style={{ color: colors.danger, fontWeight: "700" }}>{value}</Text>;
}

function AssigneeSheet({ visible, people, search, onSearch, onClose, onSelect }: { visible: boolean; people: AiCapaSetup["assignees"]; search: string; onSearch: (value: string) => void; onClose: () => void; onSelect: (id: string) => void }) {
  const colors = useTheme();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.modalBackdrop}><View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.sheetHeader}><Text style={[styles.sheetTitle, { color: colors.text }]}>Sorumlu seç</Text><Pressable accessibilityRole="button" accessibilityLabel="Sorumlu seçimini kapat" onPress={onClose} style={styles.iconButton}><X color={colors.text} /></Pressable></View><View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}><Search color={colors.muted} size={20} /><TextInput autoFocus accessibilityLabel="Sorumlu ara" value={search} onChangeText={onSearch} placeholder="İsim veya rol ara" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} /></View><FlatList data={people} keyExtractor={(item) => item.user_id} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: "center", paddingVertical: 24 }}>Aktif sorumlu bulunamadı.</Text>} renderItem={({ item }) => <Pressable onPress={() => onSelect(item.user_id)} style={[styles.person, { borderBottomColor: colors.border }]}><View style={styles.grow}><Text style={[styles.cardTitle, { color: colors.text }]}>{item.full_name}</Text><Text style={{ color: colors.muted }}>{item.role}</Text></View><ChevronRight color={colors.muted} /></Pressable>} /></View></View></Modal>;
}

function Success({ result }: { result: BatchResult }) {
  const colors = useTheme();
  return <Screen><View style={styles.success}><View style={[styles.successIcon, { backgroundColor: `${colors.success}18` }]}><Check color={colors.success} size={40} /></View><Title subtitle="Kayıtlar normal DÖF takip sürecine alındı.">{result.items.length} DÖF başarıyla oluşturuldu</Title>{result.items.map((item) => <Pressable key={item.capaId} onPress={() => router.push(`/(app)/dof/${item.capaId}` as never)} style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surface }]}><Text style={[styles.cardTitle, styles.grow, { color: colors.text }]}>{item.capaNumber}</Text><ChevronRight color={colors.muted} /></Pressable>)}<PrimaryButton title="DÖF listesini aç" onPress={() => router.replace("/(app)/dof" as never)} /><PrimaryButton title="Yeni DÖF oluştur" onPress={() => router.replace("/(app)/dof/ai-olustur" as never)} /></View></Screen>;
}

const styles = StyleSheet.create({
  steps: { flexDirection: "row", gap: 7, marginTop: 4 },
  step: { flex: 1, height: 5, borderRadius: 3 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  check: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: "900" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 5 },
  badge: { overflow: "hidden", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, fontSize: 12, fontWeight: "800" },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  photo: { width: "100%", height: 180, borderRadius: radius.md },
  findingPhotoSection: { gap: 9 },
  photoActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photoAction: { flexGrow: 1, flexBasis: 150 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photoThumbWrap: { width: "48%", minWidth: 120, aspectRatio: 1.25, borderWidth: 1, borderRadius: radius.md, overflow: "hidden", position: "relative" },
  photoThumb: { width: "100%", height: "100%" },
  previewThumb: { width: "48%", minWidth: 120, aspectRatio: 1.25, borderRadius: radius.md },
  thumbRemove: { position: "absolute", top: 5, right: 5, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  input: { minHeight: 76, borderWidth: 1, borderRadius: radius.md, padding: 12, fontSize: 16, textAlignVertical: "top" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { minHeight: 44, maxWidth: "100%", borderWidth: 1, borderRadius: 22, paddingHorizontal: 13, justifyContent: "center" },
  selectRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12 },
  selectValue: { fontSize: 16, fontWeight: "800", marginTop: 3 },
  override: { gap: 8 },
  footerActions: { gap: 9 },
  summary: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  summaryValue: { flex: 1, minWidth: 0, textAlign: "right", fontWeight: "800" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(2,6,23,0.58)", justifyContent: "flex-end" },
  sheet: { maxHeight: "78%", borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 },
  sheetHeader: { flexDirection: "row", alignItems: "center" },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: "900" },
  search: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16 },
  person: { minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 10 },
  success: { gap: 14, alignItems: "stretch", paddingTop: 28 },
  successIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  listRow: { minHeight: 58, borderWidth: 1, borderRadius: radius.md, padding: 14, flexDirection: "row", alignItems: "center", gap: 8 },
  reportButton: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
});
