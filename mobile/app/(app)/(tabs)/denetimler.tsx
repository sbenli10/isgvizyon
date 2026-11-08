import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { ChevronRight, ClipboardCheck, Files, Search } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, PrimaryButton, StatusView, Title } from "@/components/ui";
import { ListSkeleton } from "@/components/directory";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useInspections, useInspectionSetup } from "@/hooks/useInspections";
import { canReadFeature, displayDate } from "@/lib/directory";
import { INSPECTION_FEATURE_KEY } from "@/lib/inspectionRules";
import { useAuth } from "@/providers/AuthProvider";
import { spacing, useTheme } from "@/constants/theme";
import type { InspectionStatus } from "@/types/inspection";

const STATUS_OPTIONS: Array<{ value: InspectionStatus | "all"; label: string }> = [
  { value: "all", label: "Tümü" },
  { value: "draft", label: "Taslak" },
  { value: "in_progress", label: "Devam ediyor" },
  { value: "completed", label: "Tamamlandı" },
  { value: "cancelled", label: "İptal" },
];

export default function InspectionsScreen() {
  const colors = useTheme();
  const auth = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InspectionStatus | "all">("all");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const access = canReadFeature(auth.billing, INSPECTION_FEATURE_KEY);
  const filters = { search: useDebouncedValue(search), status, companyId };
  const query = useInspections(auth.user!.id, auth.activeWorkspace!.workspace_id!, filters, access);
  const setup = useInspectionSetup(auth.user!.id, auth.activeWorkspace!.workspace_id!, access);

  if (!access) {
    return <StatusView title="Denetim erişimi yok" message="Mevcut paketinizde saha denetimi etkin değil." />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>
      <FlatList
        data={query.items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
          />
        }
        onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && void query.fetchNextPage()}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title subtitle={`${query.total} kayıt`}>Denetimler</Title>
            <View style={styles.actions}>
              <PrimaryButton title="Yeni Denetim" onPress={() => router.push("/(app)/denetimler/yeni" as never)} />
              <Pressable
                accessibilityRole="button"
                style={styles.drafts}
                onPress={() => router.push("/(app)/denetimler/taslaklar" as never)}
              >
                <Files color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: "800" }}>Taslaklar</Text>
              </Pressable>
            </View>
            <View style={[styles.searchBox, { borderColor: colors.border }]}>
              <Search color={colors.muted} size={20} />
              <TextInput
                accessibilityLabel="Denetim ara"
                placeholder="Ad veya denetim numarası ara"
                placeholderTextColor={colors.muted}
                value={search}
                onChangeText={setSearch}
                style={[styles.searchInput, { color: colors.text }]}
                returnKeyType="search"
              />
            </View>
            <View style={styles.filterRow}>
              {STATUS_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: status === option.value }}
                  style={[
                    styles.pill,
                    {
                      borderColor: status === option.value ? colors.primary : colors.border,
                      backgroundColor: status === option.value ? colors.surface : "transparent",
                    },
                  ]}
                  onPress={() => setStatus(option.value)}
                >
                  <Text style={{ color: colors.text }} numberOfLines={1}>{option.label}</Text>
                </Pressable>
              ))}
            </View>
            <CompanyFilters
              companies={setup.data?.companies ?? []}
              selected={companyId}
              setSelected={setCompanyId}
            />
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ListSkeleton />
          ) : (
            <StatusView
              icon={query.isError ? "error" : "empty"}
              title={query.isError ? "Denetimler yüklenemedi" : "Denetim bulunamadı"}
              action={query.isError ? <PrimaryButton title="Yeniden Dene" onPress={() => void query.refetch()} /> : undefined}
            />
          )
        }
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator /> : undefined}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/(app)/denetimler/${item.id}` as never)}>
            <Card>
              <View style={styles.row}>
                <ClipboardCheck color={colors.primary} />
                <View style={styles.body}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
                    {item.inspection_number || item.location_name}
                  </Text>
                  <Text style={{ color: colors.muted }} numberOfLines={2}>
                    {item.company_name || "Firma bilgisi yok"} · {item.template_title || item.equipment_category || "Genel denetim"}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {displayDate(item.inspection_date || item.created_at)} · {item.inspector_name || "Sorumlu bilgisi yok"} · {item.status}
                  </Text>
                </View>
                <ChevronRight color={colors.muted} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

function CompanyFilters({
  companies,
  selected,
  setSelected,
}: {
  companies: Array<{ id: string; name: string }>;
  selected: string | null;
  setSelected: (value: string | null) => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.filterRow}>
      <Pressable
        style={[styles.pill, { borderColor: !selected ? colors.primary : colors.border }]}
        onPress={() => setSelected(null)}
      >
        <Text style={{ color: colors.text }}>Tüm firmalar</Text>
      </Pressable>
      {companies.map((company) => (
        <Pressable
          key={company.id}
          style={[styles.pill, { borderColor: selected === company.id ? colors.primary : colors.border }]}
          onPress={() => setSelected(company.id)}
        >
          <Text style={{ color: colors.text }} numberOfLines={1}>{company.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  list: { padding: spacing.md, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center", flexGrow: 1 },
  header: { gap: spacing.md },
  actions: { gap: 8 },
  drafts: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  searchBox: { minHeight: 48, borderWidth: 1, borderRadius: 14, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10 },
  filterRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: { minHeight: 44, maxWidth: "100%", borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: "center" },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  body: { flex: 1, minWidth: 0, gap: 5 },
  name: { fontSize: 17, fontWeight: "800" },
});
