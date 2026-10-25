import { Pressable, StyleSheet, Text, View } from "react-native";
import { Building2, CheckCircle2 } from "lucide-react-native";
import { Card, Screen, StatusView, Title } from "@/components/ui";
import { useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { router } from "expo-router";

export default function OrganizationSelect() {
  const colors = useTheme(); const auth = useAuth();
  if (auth.workspaces.length === 0) return <Screen><Title>Organizasyon seçimi</Title><StatusView icon="empty" title="Aktif organizasyon üyeliği bulunamadı" message="Mobil erişim için mevcut web uygulamasından bir organizasyona katılın veya organizasyon yöneticinizden davet isteyin." /></Screen>;
  const select = async (id: string) => { await auth.selectWorkspace(id); router.replace("/(app)/(tabs)" as never); };
  return <Screen><Title subtitle="Yalnızca backend tarafından doğrulanan aktif üyelikler listelenir.">Organizasyon seçin</Title>{auth.workspaces.map((workspace) => <Pressable key={workspace.workspace_id} accessibilityRole="button" accessibilityLabel={`${workspace.workspace_name} organizasyonunu seç`} onPress={() => void select(workspace.workspace_id!)}><Card><View style={styles.row}><Building2 color={colors.primary} /><View style={styles.body}><Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{workspace.workspace_name}</Text><Text style={{ color: colors.muted }}>Rol: {workspace.role} · Üyelik: Aktif</Text></View>{workspace.is_current ? <CheckCircle2 color={colors.success} /> : null}</View></Card></Pressable>)}</Screen>;
}
const styles = StyleSheet.create({ row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 }, body: { flex: 1, minWidth: 0, gap: 4 }, name: { fontSize: 17, fontWeight: "800" } });
