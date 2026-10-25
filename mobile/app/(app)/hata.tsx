import { PrimaryButton, Screen, StatusView } from "@/components/ui";
import { useAuth } from "@/providers/AuthProvider";
export default function ErrorScreen() { const auth = useAuth(); return <Screen scroll={false}><StatusView title="Veriler yüklenemedi" message={auth.error || "Sunucuya ulaşılamadı."} action={<PrimaryButton title="Tekrar Dene" onPress={() => void auth.refresh()} />} /></Screen>; }
