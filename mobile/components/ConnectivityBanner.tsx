import { StyleSheet, Text, View } from "react-native";
import { WifiOff } from "lucide-react-native";
import { useNetwork } from "@/providers/NetworkProvider";

export function ConnectivityBanner() {
  const { online } = useNetwork();
  if (online) return null;
  return <View accessibilityRole="alert" style={styles.banner}><WifiOff size={16} color="#92400E" /><Text style={styles.text}>Çevrimdışısınız. Gösterilen bilgiler güncel olmayabilir.</Text></View>;
}
const styles = StyleSheet.create({ banner: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12, backgroundColor: "#FEF3C7" }, text: { color: "#78350F", fontSize: 13, fontWeight: "600", flexShrink: 1 } });
