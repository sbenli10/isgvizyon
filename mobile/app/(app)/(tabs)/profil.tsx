import { Alert, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Building2, LogOut, UserRound } from "lucide-react-native";
import { Card, LabelValue, PrimaryButton, Screen, Title } from "@/components/ui";
import { useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";

export default function ProfileScreen() {
  const colors = useTheme(); const auth = useAuth(); const user = auth.user!;
  const logout = () => Alert.alert("Çıkış yapılsın mı?", "Bu cihazdaki güvenli oturum ve geçici mobil veriler temizlenecek.", [{ text: "Vazgeç", style: "cancel" }, { text: "Çıkış Yap", style: "destructive", onPress: () => void auth.signOut() }]);
  return <Screen><Title subtitle="Hesap bilgileriniz yalnızca görüntülenir.">Profil</Title><Card><View style={styles.identity}><UserRound color={colors.primary} size={32} /><Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{auth.profile?.full_name || "İSGVizyon Kullanıcısı"}</Text></View><LabelValue label="E-posta" value={auth.profile?.email || user.email} /><LabelValue label="Telefon" value={auth.profile?.phone || user.phone} /><LabelValue label="Telefon doğrulama" value={user.phone_confirmed_at ? "Doğrulandı" : "Doğrulanmadı"} /><LabelValue label="Kullanıcı rolü" value={auth.profile?.role} /></Card><Card><View style={styles.identity}><Building2 color={colors.accent} /><Text style={[styles.section, { color: colors.text }]}>Çalışma alanı</Text></View><LabelValue label="Aktif organizasyon" value={auth.activeWorkspace?.workspace_name} /><LabelValue label="Organizasyon rolü" value={auth.activeWorkspace?.role} /><LabelValue label="Mevcut paket" value={auth.billing?.planName || auth.billing?.planCode} /><PrimaryButton title="Organizasyon Değiştir" onPress={() => router.replace("/(app)/organizasyon-sec" as never)} /></Card><Card><LabelValue label="Uygulama sürümü" value={Constants.expoConfig?.version || "1.0.0"} /></Card><PrimaryButton title="Çıkış Yap" onPress={logout} /><View style={styles.logout}><LogOut color={colors.muted} size={16} /><Text style={{ color: colors.muted }}>Çıkış sonrası korumalı ekran geçmişi temizlenir.</Text></View></Screen>;
}
const styles = StyleSheet.create({ identity: { flexDirection: "row", gap: 12, alignItems: "center", minHeight: 44 }, name: { flex: 1, minWidth: 0, fontSize: 20, fontWeight: "800" }, section: { fontSize: 17, fontWeight: "800" }, logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingBottom: 12 } });
