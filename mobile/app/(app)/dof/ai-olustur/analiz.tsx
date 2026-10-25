import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { CheckCircle2, Circle } from "lucide-react-native";
import { Card, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { useNetwork } from "@/providers/NetworkProvider";
import { getAiCapaDraft, saveAiCapaDraft } from "@/services/aiCapaDraftService";
import { uploadAiCapaPhoto } from "@/services/aiCapaPhotoService";
import { analyzeAiCapaDraft } from "@/services/aiCapaService";
import { toAppError } from "@/lib/errors";
import type { AiCapaDraft } from "@/types/aiCapa";

type Phase = "idle" | "preparing" | "analyzing" | "suggestions" | "done" | "failed";
const phases: Array<{ key: Phase; label: string }> = [
  { key: "preparing", label: "Fotoğraf güvenli şekilde hazırlanıyor" },
  { key: "analyzing", label: "Saha koşulları analiz ediliyor" },
  { key: "suggestions", label: "DÖF önerileri hazırlanıyor" },
];

export default function AiCapaAnalyze() {
  const colors = useTheme();
  const auth = useAuth();
  const network = useNetwork();
  const params = useLocalSearchParams<{ draftId?: string | string[] }>();
  const id = Array.isArray(params.draftId) ? params.draftId[0] ?? "" : params.draftId ?? "";
  const [draft, setDraft] = useState<AiCapaDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const started = useRef(false);
  const running = useRef(false);

  const run = useCallback(async (current: AiCapaDraft) => {
    if (!current.photo || !network.online || running.current) return;
    running.current = true;
    setError("");
    try {
      setPhase("preparing");
      const path = await uploadAiCapaPhoto(current.photo, current.userId, current.workspaceId, current.analysisId);
      const withPath = { ...current, photo: { ...current.photo, uploadedPath: path } };
      await saveAiCapaDraft(withPath);
      setDraft(withPath);
      setPhase("analyzing");
      const result = await analyzeAiCapaDraft(withPath, path);
      setPhase("suggestions");
      const next: AiCapaDraft = {
        ...withPath,
        modelVersion: result.modelVersion,
        analyzedAt: result.analyzedAt,
        suggestions: result.suggestions.map((suggestion) => ({ ...suggestion, selected: true, assignedUserId: "", deadline: "" })),
      };
      await saveAiCapaDraft(next);
      setDraft(next);
      setPhase("done");
      router.replace(`/(app)/dof/ai-olustur/onizleme?draftId=${current.id}` as never);
    } catch (cause) {
      setError(toAppError(cause).message);
      setPhase("failed");
    } finally {
      running.current = false;
    }
  }, [network.online]);

  const continueManually = useCallback(async () => {
    if (!draft) return;
    const path = draft.photo?.uploadedPath ?? "manual-entry";
    const next: AiCapaDraft = {
      ...draft,
      entryMode: "manual",
      suggestions: [{
        suggestionId: randomUUID(),
        findingDescription: "",
        riskDescription: "",
        correctiveAction: "",
        suggestedPriority: "Orta",
        confidence: 0,
        sourcePhotoPath: path,
        warnings: [],
        selected: true,
        assignedUserId: "",
        deadline: "",
        isManual: true,
      }],
    };
    try {
      await saveAiCapaDraft(next);
      router.replace(`/(app)/dof/ai-olustur/onizleme?draftId=${next.id}` as never);
    } catch (cause) {
      setError(toAppError(cause, "Manuel DÖF taslağı kaydedilemedi.").message);
    }
  }, [draft]);

  useEffect(() => {
    let active = true;
    void getAiCapaDraft(id, auth.user!.id, auth.activeWorkspace!.workspace_id!).then((value) => {
      if (!active) return;
      setDraft(value);
      setLoading(false);
      if (value?.suggestions.length) {
        router.replace(`/(app)/dof/ai-olustur/onizleme?draftId=${value.id}` as never);
        return;
      }
      if (value?.photo && network.online && !started.current) {
        started.current = true;
        void run(value);
      }
    }).catch((cause) => {
      setLoading(false);
      setError(toAppError(cause).message);
      setPhase("failed");
    });
    return () => { active = false; };
  }, [auth.activeWorkspace, auth.user, id, network.online, run]);

  if (loading) return <Screen><StatusView loading title="Taslak yükleniyor" /></Screen>;
  if (!draft?.photo) return <Screen><StatusView title="Fotoğraf bulunamadı" action={<PrimaryButton title="Fotoğraf seçimine dön" onPress={() => router.replace(`/(app)/dof/ai-olustur?draftId=${id}` as never)} />} /></Screen>;

  const activeIndex = phases.findIndex((item) => item.key === phase);
  return <Screen>
    <Title subtitle={draft.companyName || "Seçili firma"}>AI Analizi</Title>
    <Card>
      {phases.map((item, index) => {
        const complete = phase === "done" || activeIndex > index;
        const current = item.key === phase;
        return <View key={item.key} style={styles.phaseRow}>
          {complete ? <CheckCircle2 color={colors.success} size={24} /> : current ? <ActivityIndicator color={colors.primary} /> : <Circle color={colors.border} size={24} />}
          <Text style={[styles.phaseText, { color: complete || current ? colors.text : colors.muted }]}>{item.label}</Text>
        </View>;
      })}
    </Card>

    {!network.online ? <Text style={{ color: colors.warning, fontWeight: "700" }}>Bağlantı geldiğinde analiz edebilirsiniz. Fotoğraf ve firma seçiminiz taslakta korunuyor.</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontWeight: "700" }}>{error}</Text> : null}

    {phase === "failed" || !network.online ? <View style={styles.actions}>
      <PrimaryButton title="Tekrar dene" disabled={!network.online} onPress={() => { started.current = true; void run(draft); }} />
      <PrimaryButton title="Manuel devam et" onPress={() => void continueManually()} />
      <PrimaryButton title="Fotoğrafı değiştir" onPress={() => router.replace(`/(app)/dof/ai-olustur?draftId=${id}` as never)} />
    </View> : null}

    <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>AI önerileri kesin tespit değildir. Kaydetmeden önce her bulguyu siz doğrularsınız.</Text>
  </Screen>;
}

const styles = StyleSheet.create({
  phaseRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
  phaseText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "700" },
  actions: { gap: 10 },
});
