import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, ShieldCheck } from "lucide-react-native";
import { PrimaryButton, Screen, Title } from "@/components/ui";
import { radius, useTheme } from "@/constants/theme";
import { useAuth } from "@/providers/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loginSchema } from "@/lib/validation";

type Form = { email: string; password: string };

export default function LoginScreen() {
  const colors = useTheme(); const auth = useAuth(); const [show, setShow] = useState(false); const [message, setMessage] = useState<string | null>(null);
  const { control, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const submit = handleSubmit(async (values) => { setMessage(null); try { await auth.signIn(values.email, values.password); } catch (error) { setMessage(error instanceof Error ? error.message : "Giriş yapılamadı."); } });
  const forgot = async () => { const parsed = loginSchema.shape.email.safeParse(getValues("email")); if (!parsed.success) { setMessage("Şifre sıfırlama için geçerli e-posta adresinizi yazın."); return; } const { error } = await supabase.auth.resetPasswordForEmail(parsed.data); setMessage(error ? "Şifre sıfırlama isteği gönderilemedi." : "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi."); };
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}><Screen><View style={styles.brand}><View style={[styles.logo, { backgroundColor: colors.primary }]}><ShieldCheck color="#fff" size={30} /></View><Title subtitle="İş sağlığı ve güvenliği çalışma alanınıza güvenle erişin.">İSGVizyon</Title></View>
    <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Controller control={control} name="email" render={({ field: { onChange, onBlur, value } }) => <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>E-posta</Text><TextInput accessibilityLabel="E-posta" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={value} onBlur={onBlur} onChangeText={onChange} style={[styles.input, { color: colors.text, borderColor: errors.email ? colors.danger : colors.border, backgroundColor: colors.background }]} /><Text style={[styles.error, { color: colors.danger }]}>{errors.email?.message || " "}</Text></View>} />
      <Controller control={control} name="password" render={({ field: { onChange, onBlur, value } }) => <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Şifre</Text><View style={[styles.password, { borderColor: errors.password ? colors.danger : colors.border, backgroundColor: colors.background }]}><TextInput accessibilityLabel="Şifre" autoComplete="current-password" secureTextEntry={!show} value={value} onBlur={onBlur} onChangeText={onChange} style={[styles.passwordInput, { color: colors.text }]} /><Pressable accessibilityRole="button" accessibilityLabel={show ? "Şifreyi gizle" : "Şifreyi göster"} hitSlop={8} onPress={() => setShow((v) => !v)} style={styles.eye}>{show ? <EyeOff color={colors.muted} /> : <Eye color={colors.muted} />}</Pressable></View><Text style={[styles.error, { color: colors.danger }]}>{errors.password?.message || " "}</Text></View>} />
      {message ? <Text accessibilityRole="alert" style={[styles.message, { color: colors.danger }]}>{message}</Text> : null}<PrimaryButton title="Giriş Yap" loading={isSubmitting} disabled={isSubmitting} onPress={() => void submit()} /><Pressable accessibilityRole="button" accessibilityLabel="Şifremi unuttum" onPress={() => void forgot()} style={styles.link}><Text style={{ color: colors.primary, fontWeight: "700" }}>Şifremi unuttum</Text></Pressable>
    </View></Screen></KeyboardAvoidingView>;
}
const styles = StyleSheet.create({ brand: { alignItems: "center", marginTop: 36 }, logo: { width: 60, height: 60, borderRadius: 18, alignItems: "center", justifyContent: "center" }, form: { width: "100%", borderWidth: 1, borderRadius: 24, padding: 18, gap: 4 }, field: { width: "100%" }, label: { fontWeight: "700", marginBottom: 7 }, input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 16 }, password: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center" }, passwordInput: { flex: 1, minWidth: 0, paddingHorizontal: 14, fontSize: 16 }, eye: { width: 48, height: 48, alignItems: "center", justifyContent: "center" }, error: { minHeight: 20, fontSize: 12, paddingTop: 3 }, message: { textAlign: "center", lineHeight: 20, marginBottom: 4 }, link: { minHeight: 44, alignItems: "center", justifyContent: "center" } });
