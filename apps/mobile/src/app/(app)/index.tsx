import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useCases, useDeadlines, useToggleDeadline } from "@takeitback/api/react";
import { colors } from "@takeitback/ui-tokens";
import { api } from "@/lib/supabase";
import { Button, Card, Muted, Pills, Title, styles } from "@/components/ui";

type Tab = "cases" | "dates" | "account";

// Home: the title, then pills for Cases, Dates and Account. One primary action per pill.
export default function Home() {
  const [tab, setTab] = useState<Tab>("cases");
  return (
    <SafeAreaView style={styles.page}>
      <View style={[styles.body, { flex: 1 }]}>
        <Title>{tab === "cases" ? "Your cases" : tab === "dates" ? "Deadlines" : "Account"}</Title>
        <Pills items={[{ id: "cases", label: "Cases" }, { id: "dates", label: "Deadlines" }, { id: "account", label: "Account" }]} value={tab} onChange={setTab} />
        {tab === "cases" ? <Cases /> : tab === "dates" ? <Dates /> : <AccountLink />}
      </View>
    </SafeAreaView>
  );
}

function Cases() {
  const q = useCases(api);
  const scan = <Button label="Scan a letter" onPress={() => router.push("/scan")} />;
  if (q.isError) return <Card><Muted>We couldn&apos;t load your cases. Pull down to try again.</Muted></Card>;
  return (
    <FlatList
      data={q.data ?? []}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { void q.refetch(); }} />}
      contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
      ListEmptyComponent={q.isLoading ? undefined : (
        <Card>
          <Text style={{ fontSize: 17, fontWeight: "600", color: colors.ink }}>No cases yet</Text>
          <Muted>Scan a bill, an insurance denial, or a letter from a landlord or debt collector. We&apos;ll explain it and help you answer.</Muted>
          {scan}
        </Card>
      )}
      ListHeaderComponent={q.data?.length ? scan : undefined}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/cases/${item.id}`)}>
          <Card>
            <Text style={{ fontSize: 16, fontWeight: "600", color: colors.ink }}>{item.title}</Text>
            <Muted>{[item.counterparty, item.status === "your_move" ? "Your move" : item.status.replace(/_/g, " ")].filter(Boolean).join(" · ")}</Muted>
          </Card>
        </Pressable>
      )}
    />
  );
}

function Dates() {
  const q = useDeadlines(api);
  const toggle = useToggleDeadline(api);
  const open = (q.data ?? []).filter((d) => !d.done);
  return (
    <FlatList
      data={open}
      keyExtractor={(d) => d.id}
      contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
      ListEmptyComponent={q.isLoading ? undefined : <Card><Muted>Nothing due. Dates from your cases show up here.</Muted></Card>}
      renderItem={({ item }) => (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${item.title} done`} accessibilityState={{ checked: false }}
            onPress={() => toggle.mutate({ id: item.id, done: true })} style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: "#B9BCC2" }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "500", color: colors.ink }}>{item.title}</Text>
            <Muted>{new Date(item.due_date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {item.owner === "you" ? "You" : "Them"}</Muted>
          </View>
        </Card>
      )}
    />
  );
}

function AccountLink() {
  return (
    <Card>
      <Muted>Your plan, phone alerts, sign out and account deletion.</Muted>
      <Button label="Open account" onPress={() => router.push("/account")} />
    </Card>
  );
}
