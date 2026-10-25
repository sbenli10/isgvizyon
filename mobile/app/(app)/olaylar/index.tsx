import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, ChevronRight, Search } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, PrimaryButton, StatusView, Title } from "@/components/ui";
import { ListSkeleton } from "@/components/directory";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useIncidents } from "@/hooks/useIncidents";
import { useAuth } from "@/providers/AuthProvider";
import { spacing, useTheme } from "@/constants/theme";
import type { IncidentStatus, IncidentType } from "@/types/incident";

const types: Array<IncidentType | "all"> = ["all", "near_miss", "work_accident"];
const statuses: Array<IncidentStatus | "all"> = ["all", "open", "investigating", "action_required", "closed"];
const labels: Record<IncidentType | IncidentStatus | "all", string> = { all: "Tümü", near_miss: "Ramak kala", work_accident: "İş kazası", open: "Açık", investigating: "İnceleniyor", action_required: "Aksiyon gerekli", closed: "Kapalı" };

export default function IncidentListScreen() {
  const colors = useTheme();
  const auth = useAuth();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<IncidentType | "all">("all");
  const [status, setStatus] = useState<IncidentStatus | "all">("all");
  const debounced = useDebouncedValue(search);
  const filters = useMemo(() => ({ search: debounced, type, status, companyId: null, from: null, to: null }), [debounced, status, type]);
  const query = useIncidents(auth.user!.id, auth.activeWorkspace!.workspace_id!, filters, true);
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>
    <FlatList data={query.items} keyExtractor={(item) => item.id} contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && void query.fetchNextPage()}
      ListHeaderComponent={<View style={styles.header}><Title subtitle={`${query.total} olay kaydı`}>Olay Kayıtları</Title><View style={styles.actions}><PrimaryButton title="Ramak kala bildir" onPress={() => router.push("/(app)/olaylar/yeni?tur=near_miss" as never)} /><PrimaryButton title="İş kazası bildir" onPress={() => router.push("/(app)/olaylar/yeni?tur=work_accident" as never)} /></View><View style={[styles.search, { borderColor: colors.border }]}><Search size={19} color={colors.muted}/><TextInput accessibilityLabel="Olay ara" value={search} onChangeText={setSearch} placeholder="Numara, başlık veya firma ara" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text }]}/></View><View style={styles.filters}>{types.map((value) => <Chip key={value} label={labels[value]} active={type === value} onPress={() => setType(value)} />)}</View><View style={styles.filters}>{statuses.map((value) => <Chip key={value} label={labels[value]} active={status === value} onPress={() => setStatus(value)} />)}</View></View>}
      ListEmptyComponent={query.isLoading ? <ListSkeleton/> : <StatusView title={query.isError ? "Olay kayıtları yüklenemedi" : "Olay kaydı bulunamadı"} action={query.isError ? <PrimaryButton title="Yeniden dene" onPress={() => void query.refetch()}/> : undefined}/>} renderItem={({ item }) => <Pressable onPress={() => router.push(`/(app)/olaylar/${item.id}` as never)}><Card><View style={styles.row}><AlertTriangle color={item.incident_type === "work_accident" ? colors.danger : colors.warning}/><View style={styles.grow}><Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{item.incident_number} · {item.title}</Text><Text style={{ color: colors.muted }} numberOfLines={1}>{item.company_name} · {labels[item.incident_type]}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{new Date(item.incident_date).toLocaleString("tr-TR")} · {labels[item.status]}</Text>{item.requires_notification ? <Text style={{ color: colors.warning, fontSize: 12 }}>Resmî bildirim yapılmadı · takip hatırlatması</Text> : null}</View><ChevronRight color={colors.muted}/></View></Card></Pressable>} />
  </SafeAreaView>;
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { const colors = useTheme(); return <Pressable accessibilityRole="button" style={[styles.chip, { borderColor: active ? colors.primary : colors.border }]} onPress={onPress}><Text style={{ color: colors.text, fontSize: 12 }}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({ safe: { flex: 1 }, list: { padding: spacing.md, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center", flexGrow: 1 }, header: { gap: 12 }, actions: { gap: 8 }, search: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8 }, input: { flex: 1, minWidth: 0 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, chip: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: "center" }, row: { flexDirection: "row", alignItems: "center", gap: 12 }, grow: { flex: 1, minWidth: 0, gap: 4 }, name: { fontWeight: "800", fontSize: 16 } });

