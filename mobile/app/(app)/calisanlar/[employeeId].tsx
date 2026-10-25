import { Linking, Pressable, StyleSheet, Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Mail, Phone } from "lucide-react-native";
import { Card, LabelValue, PrimaryButton, Screen, StatusView, Title } from "@/components/ui";
import { StatusBadge } from "@/components/directory";
import { useTheme } from "@/constants/theme";
import { useEmployee } from "@/hooks/useDirectory";
import { EMPLOYEE_FEATURE_KEY, canReadFeature, displayDate, personName } from "@/lib/directory";
import { useAuth } from "@/providers/AuthProvider";

export default function EmployeeDetailScreen() {
  const colors = useTheme(); const auth = useAuth(); const params = useLocalSearchParams<{ employeeId?: string | string[] }>();
  const employeeId = Array.isArray(params.employeeId) ? params.employeeId[0] ?? "" : params.employeeId ?? "";
  const access = canReadFeature(auth.billing, EMPLOYEE_FEATURE_KEY);
  const query = useEmployee(auth.user!.id, auth.activeWorkspace!.workspace_id!, employeeId, access);
  if (!access) return <Screen scroll={false}><StatusView title="Çalışan erişimi kullanılamıyor" message="Bu route mevcut paketinizde etkin değil." /></Screen>;
  if (query.isLoading) return <Screen scroll={false}><StatusView loading title="Çalışan yükleniyor" /></Screen>;
  if (query.isError || !query.data) return <Screen scroll={false}><StatusView title="Çalışan açılamadı" message={query.error instanceof Error ? query.error.message : "Kayıt bulunamadı veya erişim yetkiniz yok."} action={<PrimaryButton title="Yeniden Dene" onPress={() => void query.refetch()} />} /></Screen>;
  const employee = query.data; const open = (url: string) => void Linking.openURL(url);
  return <Screen><Pressable accessibilityRole="button" accessibilityLabel="Çalışan listesine dön" onPress={() => router.back()} style={styles.back}><ArrowLeft color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: "800" }}>Çalışanlar</Text></Pressable><Title subtitle={employee.company_name}>{personName(employee.first_name, employee.last_name, employee.full_name)}</Title><Card><StatusBadge active={employee.is_active} /><LabelValue label="Firma" value={employee.company_name} /><LabelValue label="Unvan" value={employee.job_title} /><LabelValue label="Departman / Birim" value={employee.department} /><LabelValue label="Çalışma türü" value={employee.employment_type} /><LabelValue label="İşe giriş" value={displayDate(employee.start_date)} />{employee.end_date ? <LabelValue label="İşten ayrılış" value={displayDate(employee.end_date)} /> : null}</Card>{employee.phone || employee.email ? <Card><Text style={[styles.section, { color: colors.text }]}>Temel iletişim</Text>{employee.phone ? <Pressable accessibilityRole="link" onPress={() => open(`tel:${employee.phone}`)} style={styles.link}><Phone color={colors.primary} size={20} /><Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={2}>{employee.phone}</Text></Pressable> : null}{employee.email ? <Pressable accessibilityRole="link" onPress={() => open(`mailto:${employee.email}`)} style={styles.link}><Mail color={colors.primary} size={20} /><Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={2}>{employee.email}</Text></Pressable> : null}</Card> : null}<Card><LabelValue label="Oluşturulma" value={displayDate(employee.created_at)} /><LabelValue label="Son güncelleme" value={displayDate(employee.updated_at, true)} /></Card></Screen>;
}
const styles = StyleSheet.create({ back: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }, section: { fontSize: 17, fontWeight: "800" }, link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }, linkText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "700" } });
