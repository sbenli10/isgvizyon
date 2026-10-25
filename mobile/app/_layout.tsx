import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProviders } from "@/providers/AppProviders";
import { resolveProtectedDestination, useAuth } from "@/providers/AuthProvider";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { ConnectivityBanner } from "@/components/ConnectivityBanner";
import { Screen, StatusView } from "@/components/ui";
import { environmentError } from "@/lib/supabase";
import { SafeAreaProvider } from "react-native-safe-area-context";

function RouteGate() {
  const auth = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const target = resolveProtectedDestination(auth.phase);
  const root = segments[0];
  const leaf = segments[segments.length - 1];
  const correct = auth.phase === "unauthenticated" ? root === "(auth)"
    : auth.phase === "ready" ? root === "(app)" && !["yetkisiz", "hesap-beklemede", "hata"].includes(String(leaf))
    : target ? String(leaf) === target.split("/").pop() : false;
  useEffect(() => { if (target && !correct) router.replace(target as never); }, [correct, router, target]);
  if (["initializing", "profile_loading", "active"].includes(auth.phase) || (target && !correct))
    return <Screen scroll={false}><StatusView loading title="Oturum doğrulanıyor" message="Profil ve organizasyon erişiminiz güvenli biçimde kontrol ediliyor." /></Screen>;
  return <><ConnectivityBanner /><Stack screenOptions={{ headerShown: false, animation: "fade" }} /></>;
}

export default function RootLayout() {
  if (environmentError) return <SafeAreaProvider><Screen scroll={false}><StatusView title="Geliştirme ortamı hazır değil" message={environmentError} /></Screen></SafeAreaProvider>;
  return <AppErrorBoundary><AppProviders><StatusBar style="auto" /><RouteGate /></AppProviders></AppErrorBoundary>;
}
