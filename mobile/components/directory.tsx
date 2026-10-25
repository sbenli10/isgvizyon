import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Search } from "lucide-react-native";
import { radius, spacing, useTheme } from "@/constants/theme";
import type { RecordStatus } from "@/types/directory";

export function DirectoryFilters({ search, onSearch, status, onStatus }: { search: string; onSearch: (value: string) => void; status: RecordStatus; onStatus: (value: RecordStatus) => void }) {
  const colors = useTheme();
  const options: Array<[RecordStatus, string]> = [["all", "Tümü"], ["active", "Aktif"], ["inactive", "Pasif"]];
  return <View style={styles.filters}><View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}><Search size={19} color={colors.muted} /><TextInput accessibilityLabel="Ada göre ara" value={search} onChangeText={onSearch} placeholder="Ada göre ara" placeholderTextColor={colors.muted} returnKeyType="search" autoCapitalize="words" style={[styles.input, { color: colors.text }]} /></View><View style={styles.chips}>{options.map(([value, label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: status === value }} onPress={() => onStatus(value)} style={[styles.chip, { borderColor: status === value ? colors.primary : colors.border, backgroundColor: status === value ? colors.surfaceMuted : colors.surface }]}><Text style={{ color: status === value ? colors.primary : colors.muted, fontWeight: "700" }}>{label}</Text></Pressable>)}</View></View>;
}

export function ListSkeleton({ count = 5 }: { count?: number }) {
  const colors = useTheme();
  return <View accessibilityLabel="Yükleniyor" style={styles.skeletonList}>{Array.from({ length: count }, (_, index) => <View key={index} style={[styles.skeleton, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.skeletonTitle, { backgroundColor: colors.surfaceMuted }]} /><View style={[styles.skeletonLine, { backgroundColor: colors.surfaceMuted }]} /></View>)}</View>;
}

export function StatusBadge({ active }: { active: boolean | null }) {
  const colors = useTheme();
  const enabled = active !== false;
  return <View style={[styles.badge, { backgroundColor: enabled ? `${colors.success}18` : `${colors.muted}18` }]}><Text style={{ color: enabled ? colors.success : colors.muted, fontSize: 12, fontWeight: "800" }}>{enabled ? "Aktif" : "Pasif"}</Text></View>;
}

const styles = StyleSheet.create({
  filters: { gap: spacing.sm }, search: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 }, input: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16 },
  chips: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }, chip: { minHeight: 44, minWidth: 72, borderWidth: 1, borderRadius: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  skeletonList: { gap: 12 }, skeleton: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 12, minHeight: 92 }, skeletonTitle: { height: 18, width: "65%", borderRadius: 7 }, skeletonLine: { height: 13, width: "42%", borderRadius: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, alignSelf: "flex-start" },
});
