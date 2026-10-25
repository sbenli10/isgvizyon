import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { Camera, ChevronRight, FilePenLine, ImagePlus, Search, Sparkles, Trash2, X } from "lucide-react-native";
import { Card, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { radius, useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { chooseInitialCompany, type AiCapaCompany } from "@/lib/aiCapaUx";
import { emptyAiCapaDraft, type AiCapaDraft } from "@/types/aiCapa";
import {
  deleteAiCapaLocalPhoto,
  getAiCapaDraft,
  listAiCapaDrafts,
  saveAiCapaDraft,
} from "@/services/aiCapaDraftService";
import { removeAiCapaPhoto, selectAiCapaPhoto } from "@/services/aiCapaPhotoService";
import { getAiCapaCompanies, listRecentCapas, type RecentCapa } from "@/services/aiCapaService";
import { toAppError } from "@/lib/errors";

type PhotoSource = "camera" | "gallery";
type PendingAction = PhotoSource | "manual";

export default function AiCapaStart() {
  const colors = useTheme();
  const auth = useAuth();
  const params = useLocalSearchParams<{ draftId?: string | string[]; mode?: string | string[] }>();
  const requestedDraftId = Array.isArray(params.draftId) ? params.draftId[0] : params.draftId;
  const requestedMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const quickStartHandled = useRef(false);
  const userId = auth.user!.id;
  const workspaceId = auth.activeWorkspace!.workspace_id!;
  const [draft, setDraft] = useState<AiCapaDraft>(() => emptyAiCapaDraft(userId, workspaceId, randomUUID()));
  const [companies, setCompanies] = useState<AiCapaCompany[]>([]);
  const [drafts, setDrafts] = useState<AiCapaDraft[]>([]);
  const [recent, setRecent] = useState<RecentCapa[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [companyPicker, setCompanyPicker] = useState(false);
  const [companySearch, setCompanySearch] = useState("");
  const [pendingSource, setPendingSource] = useState<PendingAction | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [analysisStarting, setAnalysisStarting] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getAiCapaCompanies(workspaceId),
      listAiCapaDrafts(userId, workspaceId).catch(() => []),
      listRecentCapas().catch(() => []),
      requestedDraftId ? getAiCapaDraft(requestedDraftId, userId, workspaceId).catch(() => null) : Promise.resolve(null),
    ]).then(([availableCompanies, savedDrafts, latestCapas, requested]) => {
      if (!active) return;
      setError("");
      setCompanies(availableCompanies);
      setDrafts(savedDrafts);
      setRecent(latestCapas);
      if (requested) {
        setDraft(requested);
      } else {
        const fresh = emptyAiCapaDraft(userId, workspaceId, randomUUID());
        const preferred = chooseInitialCompany(availableCompanies, savedDrafts[0]?.companyId);
        setDraft({ ...fresh, companyId: preferred?.id ?? "", companyName: preferred?.name ?? "" });
      }
      setReady(true);
    }).catch((cause) => setError(toAppError(cause).message));
    return () => { active = false; };
  }, [requestedDraftId, userId, workspaceId]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      void saveAiCapaDraft(draft).catch(() => setError("Taslak kaydedilemedi."));
    }, 350);
    return () => clearTimeout(timer);
  }, [draft, ready]);

  const filteredCompanies = useMemo(() => {
    const search = companySearch.trim().toLocaleLowerCase("tr-TR");
    return search ? companies.filter((company) => company.name.toLocaleLowerCase("tr-TR").includes(search)) : companies;
  }, [companies, companySearch]);

  const quota = useMemo(() => {
    const ai = auth.billing?.entitlements.find((item) => item.featureKey === "ai.bulk_capa_analysis_monthly");
    const capa = auth.billing?.entitlements.find((item) => item.featureKey === "capa.count");
    const text = (label: string, item: typeof ai) => {
      if (!item?.isEnabled) return `${label}: kullanılamıyor`;
      if (item.limitValue == null) return `${label}: sınırsız`;
      return `${label}: ${Math.max(0, item.limitValue - item.currentUsage)} kaldı`;
    };
    return `${text("AI analiz", ai)} · ${text("DÖF", capa)}`;
  }, [auth.billing]);

  function selectCompany(company: AiCapaCompany) {
    setDraft((current) => ({
      ...current,
      companyId: company.id,
      companyName: company.name,
      suggestions: current.suggestions.map((item) => ({ ...item, assignedUserId: "" })),
    }));
    setCompanyPicker(false);
    setCompanySearch("");
    const source = pendingSource;
    setPendingSource(null);
    if (source === "manual") setTimeout(() => { void startManual(company); }, 0);
    else if (source) setTimeout(() => { void pickPhoto(source); }, 0);
  }

  async function choosePhoto(source: PhotoSource) {
    if (!draft.companyId) {
      if (companies.length === 1 && companies[0]) selectCompany(companies[0]);
      else {
        setPendingSource(source);
        setCompanyPicker(true);
        return;
      }
    }
    await pickPhoto(source);
  }

  async function startManual(company?: AiCapaCompany): Promise<void> {
    const selectedCompany = company ?? companies.find((item) => item.id === draft.companyId);
    if (!selectedCompany) {
      if (companies.length === 1 && companies[0]) return startManual(companies[0]);
      setPendingSource("manual");
      setCompanyPicker(true);
      return;
    }
    const suggestionId = randomUUID();
    const next: AiCapaDraft = {
      ...draft,
      entryMode: "manual",
      companyId: selectedCompany.id,
      companyName: selectedCompany.name,
      modelVersion: null,
      analyzedAt: null,
      suggestions: [{
        suggestionId,
        findingDescription: "",
        riskDescription: "",
        correctiveAction: "",
        suggestedPriority: "Orta",
        confidence: 0,
        sourcePhotoPath: draft.photo?.uploadedPath ?? "manual-entry",
        warnings: [],
        selected: true,
        assignedUserId: "",
        deadline: "",
        isManual: true,
      }],
    };
    await saveAiCapaDraft(next);
    setDraft(next);
  }

  async function pickPhoto(source: PhotoSource, entryMode: "ai" | "manual" = "ai") {
    if (photoBusy) return;
    setPhotoBusy(true);
    setError("");
    try {
      const next = await selectAiCapaPhoto(draft.id, source === "camera");
      if (!next) return;
      if (draft.photo) {
        deleteAiCapaLocalPhoto(draft.photo.localUri);
        await removeAiCapaPhoto(draft.photo.uploadedPath);
      }
      setDraft((current) => ({
        ...current,
        entryMode,
        photo: next,
        suggestions: entryMode === "manual"
          ? current.suggestions.map((item) => ({ ...item, sourcePhotoPath: "manual-entry", isManual: true }))
          : [],
        modelVersion: null,
        analyzedAt: null,
      }));
    } catch (cause) {
      setError(toAppError(cause).message);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (!draft.photo) return;
    deleteAiCapaLocalPhoto(draft.photo.localUri);
    await removeAiCapaPhoto(draft.photo.uploadedPath);
    setDraft((current) => ({ ...current, photo: null, suggestions: [], modelVersion: null, analyzedAt: null }));
  }

  async function startAnalysis() {
    if (!draft.companyId || !draft.photo || analysisStarting) return;
    setAnalysisStarting(true);
    setError("");
    try {
      // Route değiştirmeden önce fotoğrafı içeren son taslağı kalıcılaştır.
      // Aksi halde kullanıcı fotoğraf seçiminden hemen sonra dokunduğunda analiz
      // ekranı 350 ms'lik otomatik kayıttan önce eski taslağı okuyabiliyor.
      await saveAiCapaDraft(draft);
      router.push(`/(app)/dof/ai-olustur/analiz?draftId=${draft.id}` as never);
    } catch (cause) {
      setError(toAppError(cause, "Fotoğraf taslağı kaydedilemedi.").message);
      setAnalysisStarting(false);
    }
  }

  async function continueManual() {
    if (!draft.companyId || analysisStarting) return;
    setAnalysisStarting(true);
    setError("");
    try {
      await saveAiCapaDraft({ ...draft, entryMode: "manual" });
      router.push(`/(app)/dof/ai-olustur/onizleme?draftId=${draft.id}` as never);
    } catch (cause) {
      setError(toAppError(cause, "Manuel DÖF taslağı kaydedilemedi.").message);
      setAnalysisStarting(false);
    }
  }

  function openDraft(saved: AiCapaDraft) {
    if (saved.suggestions.length) router.push(`/(app)/dof/ai-olustur/onizleme?draftId=${saved.id}` as never);
    else router.push(`/(app)/dof/ai-olustur?draftId=${saved.id}` as never);
  }

  useEffect(() => {
    if (!ready || requestedDraftId || requestedMode !== "manual" || quickStartHandled.current) return;
    quickStartHandled.current = true;
    void startManual();
    // startManual intentionally consumes the freshly loaded company and draft state once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, requestedDraftId, requestedMode]);

  if (!ready && !error) return <Screen><StatusView loading title="DÖF ekranı hazırlanıyor" /></Screen>;

  return <Screen>
    <Title subtitle="Fotoğraf çekin, önerileri kontrol edin ve sorumluya atayın.">DÖF Oluştur</Title>

    <View style={styles.actions}>
      <ActionButton primary icon={<Camera color="#fff" size={23} />} title="Kamera ile oluştur" disabled={photoBusy} onPress={() => void choosePhoto("camera")} />
      <ActionButton icon={<ImagePlus color={colors.primary} size={22} />} title="Galeriden fotoğraf seç" disabled={photoBusy} onPress={() => void choosePhoto("gallery")} />
      <ActionButton icon={<FilePenLine color={colors.primary} size={22} />} title="Manuel DÖF gir" onPress={() => void startManual()} />
    </View>

    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel="Firma seç" onPress={() => setCompanyPicker(true)} style={styles.companyRow}>
        <View style={styles.grow}>
          <Text style={[styles.label, { color: colors.muted }]}>Firma</Text>
          <Text style={[styles.companyName, { color: colors.text }]} numberOfLines={2}>{draft.companyName || "Firma seçin"}</Text>
        </View>
        <ChevronRight color={colors.muted} />
      </Pressable>
      <TextInput
        accessibilityLabel="Bölüm veya saha"
        value={draft.location}
        onChangeText={(location) => setDraft((current) => ({ ...current, location }))}
        placeholder="Bölüm / saha (isteğe bağlı)"
        placeholderTextColor={colors.muted}
        maxLength={300}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}
      />
    </Card>

    {draft.entryMode === "manual" ? <Card>
      <Text style={[styles.companyName, { color: colors.text }]}>Kanıt fotoğrafı</Text>
      <Text style={{ color: colors.muted }}>İsteğe bağlı olarak kamera veya galeriden fotoğraf ekleyin.</Text>
      {!draft.photo ? <View style={styles.photoActions}>
        <PrimaryButton title="Kamera" disabled={photoBusy} onPress={() => void pickPhoto("camera", "manual")} />
        <PrimaryButton title="Galeriden seç" disabled={photoBusy} onPress={() => void pickPhoto("gallery", "manual")} />
      </View> : null}
      {draft.photo ? <>
        <Image accessibilityLabel="Manuel DÖF kanıt fotoğrafı" source={{ uri: draft.photo.localUri }} resizeMode="cover" style={styles.photo} />
        <View style={styles.photoActions}>
          <PrimaryButton title="Değiştir" disabled={photoBusy} onPress={() => void pickPhoto("gallery", "manual")} />
          <Pressable accessibilityRole="button" accessibilityLabel="Fotoğrafı kaldır" onPress={() => void removePhoto()} style={[styles.removeButton, { borderColor: colors.border }]}>
            <Trash2 color={colors.danger} size={20} />
            <Text style={{ color: colors.danger, fontWeight: "800" }}>Kaldır</Text>
          </Pressable>
        </View>
      </> : null}
      <PrimaryButton title="Manuel DÖF formuna devam et" loading={analysisStarting} disabled={!draft.companyId || photoBusy || analysisStarting} onPress={() => void continueManual()} />
    </Card> : draft.photo ? <Card>
      <Image accessibilityLabel="DÖF kaynak fotoğrafı" source={{ uri: draft.photo.localUri }} resizeMode="cover" style={styles.photo} />
      <View style={styles.photoActions}>
        <PrimaryButton title="Yeniden çek" disabled={photoBusy} onPress={() => void choosePhoto("camera")} />
        <Pressable accessibilityRole="button" accessibilityLabel="Fotoğrafı kaldır" onPress={() => void removePhoto()} style={[styles.removeButton, { borderColor: colors.border }]}>
          <Trash2 color={colors.danger} size={20} />
          <Text style={{ color: colors.danger, fontWeight: "800" }}>Kaldır</Text>
        </Pressable>
      </View>
      <PrimaryButton
        title="AI ile analiz et"
        loading={analysisStarting}
        disabled={!draft.companyId || photoBusy || analysisStarting}
        onPress={() => void startAnalysis()}
      />
    </Card> : null}

    {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontWeight: "700" }}>{error}</Text> : null}

    <SectionTitle>Devam eden taslaklar</SectionTitle>
    {drafts.length ? drafts.map((saved) => <Pressable key={saved.id} onPress={() => openDraft(saved)} style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <View style={styles.grow}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>{saved.companyName || companies.find((item) => item.id === saved.companyId)?.name || "Firma seçilmedi"}</Text>
        <Text style={{ color: colors.muted }}>{saved.entryMode === "manual" ? "Manuel" : saved.suggestions.length ? `${saved.suggestions.length} bulgu` : saved.photo ? "Fotoğraf hazır" : "Başlanmadı"} · {new Date(saved.updatedAt).toLocaleDateString("tr-TR")}</Text>
      </View>
      <ChevronRight color={colors.muted} />
    </Pressable>) : <Text style={{ color: colors.muted }}>Devam eden taslak yok.</Text>}

    <SectionTitle>Son oluşturulan DÖF’ler</SectionTitle>
    {recent.length ? recent.map((item) => <Pressable key={item.id} onPress={() => router.push(`/(app)/dof/${item.id}` as never)} style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <View style={styles.grow}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.non_conformity}</Text>
        <Text style={{ color: colors.muted }}>{item.status} · {item.priority}</Text>
      </View>
      <ChevronRight color={colors.muted} />
    </Pressable>) : <Text style={{ color: colors.muted }}>Henüz gösterilecek DÖF yok.</Text>}

    <Text style={[styles.quota, { color: colors.muted, backgroundColor: colors.surfaceMuted }]}>{auth.billing?.planName || "Plan"} · {quota}</Text>

    <CompanySheet
      visible={companyPicker}
      companies={filteredCompanies}
      search={companySearch}
      onSearch={setCompanySearch}
      onClose={() => { setCompanyPicker(false); setPendingSource(null); }}
      onSelect={selectCompany}
    />
  </Screen>;
}

function ActionButton({ icon, title, primary, disabled, onPress }: { icon: ReactNode; title: string; primary?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useTheme();
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={title}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [styles.actionButton, { backgroundColor: primary ? colors.primary : colors.surface, borderColor: primary ? colors.primary : colors.border, opacity: disabled ? 0.5 : pressed ? 0.78 : 1 }]}
  >
    {icon}<Text style={[styles.actionText, { color: primary ? "#fff" : colors.text }]}>{title}</Text><ChevronRight color={primary ? "#fff" : colors.muted} />
  </Pressable>;
}

function SectionTitle({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={[styles.sectionTitle, { color: colors.text }]}>{children}</Text>;
}

function CompanySheet({ visible, companies, search, onSearch, onClose, onSelect }: { visible: boolean; companies: AiCapaCompany[]; search: string; onSearch: (value: string) => void; onClose: () => void; onSelect: (company: AiCapaCompany) => void }) {
  const colors = useTheme();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.modalBackdrop}>
      <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.sheetHeader}><Text style={[styles.sheetTitle, { color: colors.text }]}>Firma seç</Text><Pressable accessibilityRole="button" accessibilityLabel="Firma seçimini kapat" onPress={onClose} style={styles.iconButton}><X color={colors.text} /></Pressable></View>
        <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}><Search color={colors.muted} size={20} /><TextInput autoFocus accessibilityLabel="Firma ara" value={search} onChangeText={onSearch} placeholder="Firma ara" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} /></View>
        <FlatList
          data={companies}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={{ color: colors.muted, paddingVertical: 24, textAlign: "center" }}>Firma bulunamadı.</Text>}
          renderItem={({ item }) => <Pressable onPress={() => onSelect(item)} style={[styles.companyOption, { borderBottomColor: colors.border }]}><Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.name}</Text><ChevronRight color={colors.muted} /></Pressable>}
        />
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  actions: { gap: 10 },
  actionButton: { minHeight: 58, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  actionText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "800" },
  companyRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  label: { fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  companyName: { fontSize: 17, fontWeight: "800", marginTop: 3 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, fontSize: 16 },
  photo: { width: "100%", height: 250, borderRadius: radius.md },
  photoActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  removeButton: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, flexGrow: 1 },
  sectionTitle: { fontSize: 18, fontWeight: "900", marginTop: 6 },
  listRow: { minHeight: 64, borderWidth: 1, borderRadius: radius.md, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  rowTitle: { fontSize: 15, fontWeight: "800" },
  quota: { borderRadius: radius.md, padding: 12, fontSize: 13, lineHeight: 19, textAlign: "center" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(2,6,23,0.58)", justifyContent: "flex-end" },
  sheet: { maxHeight: "78%", borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 },
  sheetHeader: { flexDirection: "row", alignItems: "center" },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: "900" },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16 },
  companyOption: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
