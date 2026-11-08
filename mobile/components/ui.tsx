import type { PropsWithChildren, ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type PressableProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AlertTriangle, ArrowLeft, Inbox } from "lucide-react-native";
import { radius, spacing, useTheme } from "@/constants/theme";

export function Screen({ children, scroll = true }: PropsWithChildren<{ scroll?: boolean }>) {
  const colors = useTheme();
  const content = scroll
    ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={[styles.content, { flex: 1 }]}>{children}</View>;
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>{content}</SafeAreaView>;
}

export function Title({ children, subtitle }: PropsWithChildren<{ subtitle?: string }>) {
  const colors = useTheme();
  return <View style={styles.titleWrap}><Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{children}</Text>{subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}</View>;
}

export function Card({ children }: PropsWithChildren) {
  const colors = useTheme();
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>;
}

export function PrimaryButton({ title, loading, disabled, ...props }: PressableProps & { title: string; loading?: boolean }) {
  const colors = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading} style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, opacity: disabled || loading ? 0.55 : pressed ? 0.8 : 1 }]} {...props}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{title}</Text>}</Pressable>;
}

export function BackButton({ label = "Geri", fallback = "/(app)/(tabs)" }: { label?: string; fallback?: string }) {
  const colors = useTheme();
  const router = useRouter();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback as never);
  };
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label} ekranına dön`} onPress={goBack} hitSlop={8} style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.65 : 1 }]}><ArrowLeft color={colors.primary} size={22} /><Text style={[styles.backButtonText, { color: colors.primary }]} numberOfLines={1}>{label}</Text></Pressable>;
}

export function StatusView({ title, message, action, loading, icon }: { title: string; message?: string; action?: ReactNode; loading?: boolean; icon?: "error" | "empty" }) {
  const colors = useTheme();
  return <View style={styles.status}>{loading ? <ActivityIndicator size="large" color={colors.primary} /> : icon === "empty" ? <Inbox color={colors.muted} size={34} /> : <AlertTriangle color={colors.warning} size={34} />}<Text style={[styles.statusTitle, { color: colors.text }]}>{title}</Text>{message ? <Text style={[styles.statusMessage, { color: colors.muted }]}>{message}</Text> : null}{action}</View>;
}

export function LabelValue({ label, value }: { label: string; value?: string | null }) {
  const colors = useTheme();
  return <View style={styles.row}><Text style={[styles.label, { color: colors.muted }]}>{label}</Text><Text style={[styles.value, { color: colors.text }]} numberOfLines={2}>{value || "—"}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { padding: spacing.md, gap: spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" },
  titleWrap: { gap: 6, marginVertical: spacing.sm }, title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5 }, subtitle: { fontSize: 15, lineHeight: 22 },
  card: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 12, overflow: "hidden" },
  button: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }, buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  backButton: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, paddingRight: spacing.sm }, backButtonText: { fontSize: 16, fontWeight: "800", maxWidth: 240 },
  status: { flex: 1, minHeight: 280, alignItems: "center", justifyContent: "center", gap: 12, padding: spacing.lg }, statusTitle: { fontSize: 20, fontWeight: "800", textAlign: "center" }, statusMessage: { fontSize: 15, lineHeight: 22, textAlign: "center", maxWidth: 420 },
  row: { minHeight: 44, gap: 3, justifyContent: "center" }, label: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 }, value: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
});
