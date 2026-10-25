import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Bell, Check } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, StatusView, Title } from "@/components/ui";
import { useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { useNotifications } from "@/hooks/useNotifications";

export default function NotificationsScreen() {
  const colors = useTheme(); const auth = useAuth(); const data = useNotifications(auth.user!.id, auth.activeWorkspace!.workspace_id!);
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "left", "right"]}><FlatList contentContainerStyle={styles.list} data={data.data ?? []} keyExtractor={(item) => item.id} refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={() => void data.refetch()} tintColor={colors.primary} />} ListHeaderComponent={<Title subtitle={`${data.unreadCount} okunmamış bildirim`}>Bildirimler</Title>} ListEmptyComponent={<StatusView icon="empty" loading={data.isLoading} title={data.isError ? "Bildirimler yüklenemedi" : "Bildirim bulunmuyor"} message={data.isError ? "Bağlantınızı kontrol edip aşağı çekerek tekrar deneyin." : "Yeni bildirimler burada görünecek."} />} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${item.is_read ? "okundu" : "okunmadı"}`} onPress={() => !item.is_read && void data.markRead(item.id)}><Card><View style={styles.row}><View style={[styles.dot, { backgroundColor: item.is_read ? colors.surfaceMuted : colors.primary }]}>{item.is_read ? <Check color={colors.success} size={16} /> : <Bell color="#fff" size={16} />}</View><View style={styles.body}><Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text><Text style={{ color: colors.muted, lineHeight: 20 }} numberOfLines={4}>{item.message}</Text><Text style={[styles.date, { color: colors.muted }]}>{item.created_at ? new Date(item.created_at).toLocaleString("tr-TR") : ""}</Text></View></View></Card></Pressable>} /></SafeAreaView>;
}
const styles = StyleSheet.create({ list: { padding: 16, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center", flexGrow: 1 }, row: { flexDirection: "row", gap: 12 }, dot: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" }, body: { flex: 1, minWidth: 0, gap: 5 }, itemTitle: { fontSize: 16, fontWeight: "800" }, date: { fontSize: 12 } });
