import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Mail, Phone, UsersRound } from "lucide-react-native";
import { Card, LabelValue, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { StatusBadge } from "@/components/directory";
import { useTheme } from "@/constants/theme";
import { useCompany } from "@/hooks/useDirectory";
import { COMPANY_FEATURE_KEY, canReadFeature, displayDate } from "@/lib/directory";
import { useAuth } from "@/providers/AuthProvider";

export default function CompanyDetailScreen() {
  const colors = useTheme(); const auth = useAuth(); const params = useLocalSearchParams<{ companyId?: string | string[] }>();
  const companyId = Array.isArray(params.companyId) ? params.companyId[0] ?? "" : params.companyId ?? "";
  const access = canReadFeature(auth.billing, COMPANY_FEATURE_KEY);
  const query = useCompany(auth.user!.id, auth.activeWorkspace!.workspace_id!, companyId, access);
  if (!access) return <Screen scroll={false}><StatusView title="Firma erişimi kullanılamıyor" message="Bu route mevcut paketinizde etkin değil." /></Screen>;
  if (query.isLoading) return <Screen scroll={false}><StatusView loading title="Firma yükleniyor" /></Screen>;
  if (query.isError || !query.data) return <Screen scroll={false}><StatusView title="Firma açılamadı" message={query.error instanceof Error ? query.error.message : "Kayıt bulunamadı veya erişim yetkiniz yok."} action={<PrimaryButton title="Yeniden Dene" onPress={() => void query.refetch()} />} /></Screen>;
  const company = query.data; const open = (url: string) => void Linking.openURL(url);
  return <Screen><Pressable accessibilityRole="button" accessibilityLabel="Firmalara dön" onPress={() => router.back()} style={styles.back}><ArrowLeft color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: "800" }}>Firmalar</Text></Pressable><Title subtitle={auth.activeWorkspace?.workspace_name}>{company.name}</Title><Card><View style={styles.statusRow}><StatusBadge active={company.is_active} /><Text style={{ color: colors.muted }}>{company.employee_count ?? 0} çalışan</Text></View><LabelValue label="Sektör" value={company.industry_sector || company.industry} /><LabelValue label="NACE / Tehlike sınıfı" value={[company.industry, company.hazard_class].filter(Boolean).join(" · ") || null} />{company.city ? <LabelValue label="Şehir" value={company.city} /> : null}{company.address ? <LabelValue label="Adres" value={company.address} /> : null}</Card>{company.phone || company.email ? <Card><Text style={[styles.section, { color: colors.text }]}>İletişim</Text>{company.phone ? <Pressable accessibilityRole="link" onPress={() => open(`tel:${company.phone}`)} style={styles.link}><Phone color={colors.primary} size={20} /><Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={2}>{company.phone}</Text></Pressable> : null}{company.email ? <Pressable accessibilityRole="link" onPress={() => open(`mailto:${company.email}`)} style={styles.link}><Mail color={colors.primary} size={20} /><Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={2}>{company.email}</Text></Pressable> : null}</Card> : null}<Card><LabelValue label="Oluşturulma" value={displayDate(company.created_at)} /><LabelValue label="Son güncelleme" value={displayDate(company.updated_at, true)} /></Card><PrimaryButton title="Çalışanları Görüntüle" onPress={() => router.push(`/(app)/firmalar/${company.id}/calisanlar` as never)} /><View style={styles.hint}><UsersRound color={colors.muted} size={17} /><Text style={{ color: colors.muted, flex: 1 }}>Çalışan kayıtları bu firmaya ve aktif organizasyona göre doğrulanır.</Text></View></Screen>;
}
const styles = StyleSheet.create({ back: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }, statusRow: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }, section: { fontSize: 17, fontWeight: "800" }, link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }, linkText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "700" }, hint: { flexDirection: "row", gap: 8, alignItems: "center", paddingBottom: 12 } });
