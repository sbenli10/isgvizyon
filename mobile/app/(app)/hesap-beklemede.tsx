import { PrimaryButton, Screen, StatusView } from "@/components/ui";
import { useAuth } from "@/providers/AuthProvider";
export default function PendingAccount() { const auth = useAuth(); return <Screen scroll={false}><StatusView title="Hesap hazırlanıyor" message="Oturumunuz doğrulandı ancak profil kaydınız henüz hazır değil. Bir süre sonra tekrar deneyin." action={<PrimaryButton title="Tekrar Dene" onPress={() => void auth.refresh()} />} /><PrimaryButton title="Çıkış Yap" onPress={() => void auth.signOut()} /></Screen>; }
