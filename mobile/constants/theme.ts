import { useColorScheme } from "react-native";

const light = {
  background: "#F7FBFF", surface: "#FFFFFF", surfaceMuted: "#EAF0F8",
  text: "#0F172A", muted: "#64748B", border: "#DCE5F0",
  primary: "#2563EB", primaryDark: "#1D4ED8", accent: "#06B6D4",
  success: "#059669", warning: "#D97706", danger: "#DC2626",
};

const dark = {
  background: "#07111F", surface: "#0F1C30", surfaceMuted: "#14243C",
  text: "#F8FAFC", muted: "#94A3B8", border: "#263A55",
  primary: "#60A5FA", primaryDark: "#3B82F6", accent: "#22D3EE",
  success: "#34D399", warning: "#FBBF24", danger: "#FB7185",
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 24 } as const;
export function useTheme() { return useColorScheme() === "dark" ? dark : light; }
