import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { z } from "zod";
import { colors } from "@takeitback/ui-tokens";
import { supabase } from "@/lib/supabase";
import { track } from "@/lib/analytics";
import { Button, Card, Muted, Pills, Title, styles } from "@/components/ui";

const Form = z.object({ email: z.string().trim().email(), password: z.string().min(8) });

export default function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit() {
    setMsg(null);
    const f = Form.safeParse({ email, password });
    if (!f.success) return setMsg("Enter your email and a password of at least 8 characters.");
    if (mode === "up" && !adult) return setMsg("Please confirm you're 18 or older.");
    setBusy(true);
    const { error } = mode === "in"
      ? await supabase.auth.signInWithPassword(f.data)
      : await supabase.auth.signUp({ ...f.data, options: { data: { age_confirmed_at: new Date().toISOString() }, emailRedirectTo: "https://www.takeitback.app/auth/callback?next=/app" } });
    setBusy(false);
    if (error) return setMsg(error.message.includes("Invalid") ? "That email and password don't match." : "That didn't work. Please try again.");
    if (mode === "up") { track("signed_up"); setMsg("Check your email to confirm your account, then sign in."); }
  }

  const input = { backgroundColor: colors.graySoft, borderRadius: 12, padding: 14, fontSize: 16, color: colors.ink };
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.body}>
        <Title sub="Fight unfair bills and letters.">Take it back</Title>
        <Pills items={[{ id: "in", label: "Sign in" }, { id: "up", label: "Create account" }]} value={mode} onChange={setMode} />
        <Card>
          <TextInput accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={input} />
          <TextInput accessibilityLabel="Password" placeholder="Password" secureTextEntry autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChangeText={setPassword} style={input} />
          {mode === "up" ? (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: adult }} onPress={() => setAdult(!adult)} style={{ flexDirection: "row", gap: 10, paddingVertical: 8 }}>
              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: adult ? colors.orange : "#B9BCC2", backgroundColor: adult ? colors.orange : "#fff" }} />
              <Text style={{ flex: 1, fontSize: 15, color: colors.ink }}>I&apos;m 18 or older and agree to the Terms and Privacy Policy.</Text>
            </Pressable>
          ) : null}
          {msg ? <Text accessibilityLiveRegion="polite" style={{ color: colors.orangeInk, fontSize: 15 }}>{msg}</Text> : null}
          <Button label={busy ? "One moment…" : mode === "in" ? "Sign in" : "Create account"} onPress={submit} disabled={busy} />
        </Card>
        <Muted>Take it back gives information and self-help tools, not legal advice.</Muted>
        <Link href="https://www.takeitback.app/terms" style={{ color: colors.orangeInk }}>Terms and privacy</Link>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
