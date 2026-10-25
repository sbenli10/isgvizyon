import type { PropsWithChildren } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@/lib/query";
import { NetworkProvider } from "./NetworkProvider";
import { AuthProvider } from "./AuthProvider";

export function AppProviders({ children }: PropsWithChildren) {
  return <SafeAreaProvider><QueryClientProvider client={queryClient}><NetworkProvider><AuthProvider>{children}</AuthProvider></NetworkProvider></QueryClientProvider></SafeAreaProvider>;
}
