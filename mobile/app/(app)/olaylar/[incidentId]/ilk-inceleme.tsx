import { Text } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Card, LabelValue, Screen, StatusView, Title } from "@/components/ui";
import { useIncident } from "@/hooks/useIncidents";
import { useAuth } from "@/providers/AuthProvider";
import { useTheme } from "@/constants/theme";

export default function InitialReviewScreen() {
  const colors = useTheme(); const auth = useAuth(); const { incidentId } = useLocalSearchParams<{ incidentId: string }>();
  const query = useIncident(auth.user!.id, auth.activeWorkspace!.workspace_id!, incidentId ?? "", true);
  if (query.isLoading) return <StatusView title="İlk kayıt yükleniyor" loading/>;
  if (!query.data) return <StatusView title="İlk inceleme açılamadı" message="Kayıt bulunamadı veya erişim yetkiniz yok."/>;
  const value = query.data;
  return <Screen><Title subtitle="Salt okunur ilk olay özeti">İlk İnceleme</Title><Card><LabelValue label="Olay" value={`${value.incident_number} · ${value.title}`}/><LabelValue label="Olay anlatımı" value={value.description}/><LabelValue label="İlk müdahale" value={value.immediate_action}/><LabelValue label="Önerilen önlem" value={value.corrective_action}/></Card><Card><Text style={{ color: colors.muted }}>Bu faz yalnızca ilk bildirim ve takip altyapısını oluşturur. Kök neden, resmî bildirim ve kapsamlı inceleme işlemleri bu ekrandan yapılmaz.</Text></Card></Screen>;
}
