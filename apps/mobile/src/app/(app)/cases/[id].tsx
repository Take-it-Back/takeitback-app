import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCase, useDeadlines, useLetters } from "@takeitback/api/react";
import { colors } from "@takeitback/ui-tokens";
import { api } from "@/lib/supabase";
import { Button, Card, Muted, Pills, Title, styles } from "@/components/ui";

type Tab = "overview" | "letter" | "deadlines";

export default function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("overview");
  const c = useCase(api, id);
  const dates = useDeadlines(api, id);
  const letters = useLetters(api, id);
  const kase = c.data;
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <Button label="Back" kind="quiet" onPress={() => router.back()} style={{ alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 0 }} />
        <Title sub={kase?.counterparty ?? undefined}>{kase?.title ?? "Case"}</Title>
        <Pills items={[{ id: "overview", label: "Overview" }, { id: "letter", label: "Letter" }, { id: "deadlines", label: "Deadlines" }]} value={tab} onChange={setTab} />
        {tab === "overview" ? (
          <Card>
            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.orangeInk }}>{kase?.status === "your_move" ? "Your move" : "Status"}</Text>
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.ink }}>{kase?.summary ?? "We're still reading this case."}</Text>
          </Card>
        ) : null}
        {tab === "letter" ? (
          <Card>
            {(letters.data ?? []).length ? (letters.data ?? []).map((l) => (
              <View key={l.id} style={{ gap: 2, paddingVertical: 6 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: colors.ink }}>{l.subject || "Your letter"}</Text>
                <Muted>{l.sent_at ? `Sent ${new Date(l.sent_at).toLocaleDateString()}` : "Draft"}</Muted>
              </View>
            )) : <Muted>No letter yet. Write one from this case on the website.</Muted>}
            <Button label="Open letter" onPress={() => WebBrowser.openBrowserAsync(`https://app.takeitback.app/app/cases/${id}/letter`)} />
          </Card>
        ) : null}
        {tab === "deadlines" ? (
          <Card>
            {(dates.data ?? []).length ? (dates.data ?? []).map((d) => (
              <View key={d.id} style={{ gap: 2, paddingVertical: 6 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: d.done ? colors.muted : colors.ink }}>{d.title}</Text>
                <Muted>{d.due_date}{d.done ? " · Done" : ""}</Muted>
              </View>
            )) : <Muted>No dates on this case yet.</Muted>}
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
