import { PrimaryButton, Screen, StatusView } from "@/components/ui";
import { useAuth } from "@/providers/AuthProvider";
export default function Unauthorized() { const auth = useAuth(); return <Screen scroll={false}><StatusView title="Hesap askıya alınmış" message="Bu hesap şu anda İSGVizyon mobil uygulamasına erişemiyor. Organizasyon yöneticinizle iletişime geçin." action={<PrimaryButton title="Çıkış Yap" onPress={() => void auth.signOut()} />} /></Screen>; }
