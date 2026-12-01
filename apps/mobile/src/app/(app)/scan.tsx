import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@takeitback/api";
import { colors } from "@takeitback/ui-tokens";
import { supabase } from "@/lib/supabase";
import { callServer } from "@/lib/server";
import { track } from "@/lib/analytics";
import { Button, Card, Muted, Pills, Title, styles } from "@/components/ui";

// Scan a letter: pick what it is, add photos, we save them to a new case and the AI reads it.
// Same steps as the website's scan page; health-data consent (naming Anthropic) is asked first.
const KINDS = [
  { id: "medical", label: "Medical bill" },
  { id: "insurance", label: "Insurance denial" },
  { id: "landlord", label: "Landlord" },
  { id: "debt", label: "Debt collector" },
  { id: "other", label: "Not sure" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

export default function Scan() {
  const qc = useQueryClient();
  const [consented, setConsented] = useState<boolean | null>(null);
  const [kind, setKind] = useState<Kind>("medical");
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase.from("profiles").select("health_consent_at").eq("id", u.user.id).maybeSingle();
      setConsented(Boolean(data?.health_consent_at));
    })();
  }, []);

  async function add(from: "camera" | "library") {
    setError(null);
    const perm = from === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError(from === "camera" ? "Allow the camera in Settings to take a photo." : "Allow photos in Settings to pick one.");
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, allowsMultipleSelection: from === "library", selectionLimit: 8 };
    const r = from === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled) setPhotos((p) => [...p, ...r.assets].slice(0, 8));
  }

  async function submit() {
    if (!photos.length) return setError("Add a photo of the letter first.");
    setError(null);
    const { data: u } = await supabase.auth.getUser();
    const userId = u.user?.id;
    if (!userId) return setError("Please sign in again.");
    let caseId: string | null = null;
    try {
      setBusy("Saving your document…");
      const title = KINDS.find((k) => k.id === kind)?.label ?? "New case";
      const { data: c, error: ce } = await supabase.from("cases").insert({ user_id: userId, category: kind, title, status: "analyzing" }).select("id").single();
      if (ce || !c) throw new Error(ce?.message.includes("free_limit") ? "Free includes 1 scan a month. Upgrade in Account for more." : "We couldn't save your case. Please try again.");
      caseId = c.id;
      for (const [i, p] of photos.entries()) {
        const body = await (await fetch(p.uri)).arrayBuffer();
        const path = `${userId}/${c.id}/${Date.now()}-${i}-page.jpg`;
        const { error: ue } = await supabase.storage.from("case-files").upload(path, body, { contentType: p.mimeType ?? "image/jpeg" });
        if (ue) throw new Error("A photo didn't upload. Check your connection and try again.");
        await supabase.from("documents").insert({ case_id: c.id, user_id: userId, kind: "original", storage_path: path, file_name: `page-${i + 1}.jpg`, mime_type: p.mimeType ?? "image/jpeg", label: photos.length > 1 ? `Page ${i + 1}` : "Original document" });
      }
      setBusy("Reading it… this takes about a minute.");
      await callServer("/api/analyze", { caseId: c.id });
      track("key_action", { action: "scan" });
      await qc.invalidateQueries({ queryKey: queryKeys.cases() });
      router.replace(`/cases/${c.id}`);
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      if (caseId) router.replace(`/cases/${caseId}`);
    }
  }

  if (consented === false) {
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.body}>
          <Title sub="Medical bills and insurance letters can include health information.">Before you scan</Title>
          <Card>
            <Muted>To read your papers and write your letters, we send the pages to Anthropic, the company that makes the Claude AI models. Anthropic processes them only for us and doesn&apos;t use them to train its models. Only you and helpers you invite see your cases.</Muted>
            <Button label="I agree" onPress={async () => { await supabase.rpc("set_health_consent", { p_on: true }); setConsented(true); }} />
            <Button label="Not now" kind="quiet" onPress={() => router.back()} />
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <Button label="Back" kind="quiet" onPress={() => router.back()} style={{ alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 0 }} />
        <Title sub="Take a clear photo of each page.">Scan a letter</Title>
        <Pills items={KINDS.map((k) => ({ id: k.id, label: k.label }))} value={kind} onChange={setKind} />
        <Card>
          {photos.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {photos.map((p, i) => (
                <Pressable key={p.uri} accessibilityLabel={`Remove page ${i + 1}`} onPress={() => setPhotos(photos.filter((x) => x.uri !== p.uri))}>
                  <Image source={{ uri: p.uri }} style={{ width: 72, height: 96, borderRadius: 8, backgroundColor: colors.graySoft }} />
                </Pressable>
              ))}
            </View>
          ) : <Muted>No pages yet.</Muted>}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button label="Take photo" kind="secondary" style={{ flex: 1 }} onPress={() => add("camera")} />
            <Button label="Choose photos" kind="secondary" style={{ flex: 1 }} onPress={() => add("library")} />
          </View>
        </Card>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.orangeInk, fontSize: 15 }}>{error}</Text> : null}
        {busy ? (
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><ActivityIndicator color={colors.orange} /><Muted>{busy}</Muted></View>
        ) : (
          <Button label="Read my letter" onPress={submit} disabled={!photos.length || consented === null} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
