import { useEffect, useState } from "react";
import { Alert, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { purchaseErrorListener, purchaseUpdatedListener } from "expo-iap";
import { useProfile } from "@takeitback/api/react";
import { colors } from "@takeitback/ui-tokens";
import { api, supabase } from "@/lib/supabase";
import { callServer } from "@/lib/server";
import { buyPremium, confirmPurchase, restorePurchases } from "@/lib/billing";
import { enablePush } from "@/lib/push";
import { track } from "@/lib/analytics";
import { Button, Card, Muted, Pills, Title, styles } from "@/components/ui";

type Tab = "plan" | "alerts" | "account";

export default function Account() {
  const [tab, setTab] = useState<Tab>("plan");
  const [userId, setUserId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const profile = useProfile(api, userId);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
    const ok = purchaseUpdatedListener(async (p) => {
      const premium = await confirmPurchase(p).catch(() => false);
      if (premium) { track("subscribed"); setNote("Premium is on. Thank you."); void profile.refetch(); }
      else setNote("We couldn't confirm that purchase. Try Restore purchases.");
    });
    const err = purchaseErrorListener(() => setNote("The purchase didn't go through. You weren't charged."));
    return () => { ok.remove(); err.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const premium = profile.data?.plan === "premium" && ["active", "trialing", "past_due"].includes(profile.data?.plan_status ?? "");

  function confirmDelete() {
    Alert.alert("Delete your account?", "This removes your account, every case, letter, document and date. It can't be undone.", [
      { text: "Keep my account", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        try {
          await callServer("/api/account/delete", { confirm: "DELETE" });
          track("account_deleted");
          await supabase.auth.signOut();
        } catch (e) {
          Alert.alert("Not deleted", e instanceof Error ? e.message : "Please try again.");
        }
      } },
    ]);
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <Button label="Back" kind="quiet" onPress={() => router.back()} style={{ alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 0 }} />
        <Title sub={profile.data?.full_name ?? undefined}>Account</Title>
        <Pills items={[{ id: "plan", label: "Plan" }, { id: "alerts", label: "Alerts" }, { id: "account", label: "Account" }]} value={tab} onChange={(t) => { setTab(t); if (t === "plan") track("paywall_viewed"); }} />
        {note ? <Card><Text style={{ color: colors.ink, fontSize: 15 }}>{note}</Text></Card> : null}
        {tab === "plan" ? (
          <Card>
            <Text style={{ fontSize: 17, fontWeight: "600", color: colors.ink }}>{premium ? "Premium" : "Free"}</Text>
            <Muted>{premium ? "Every case, letter and reminder is unlocked." : "Premium unlocks letters, reminders and every case."}</Muted>
            {!premium ? (
              <>
                <Button label="Premium yearly" onPress={() => buyPremium("yearly", userId).catch((e) => setNote(e.message))} />
                <Button label="Premium monthly" kind="secondary" onPress={() => buyPremium("monthly", userId).catch((e) => setNote(e.message))} />
              </>
            ) : null}
            <Button label="Restore purchases" kind="quiet" onPress={() => restorePurchases().then((p) => setNote(p ? "Premium is on." : "No active purchase found."))} />
          </Card>
        ) : null}
        {tab === "alerts" ? (
          <Card>
            <Muted>Get a phone alert before a deadline. Alerts never include case names or health details.</Muted>
            <Button label="Turn on alerts" onPress={async () => setNote((await enablePush()) ? "Alerts are on." : "Alerts are off. You can allow them in Settings.")} />
          </Card>
        ) : null}
        {tab === "account" ? (
          <Card>
            <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
            <Button label="Delete account" kind="quiet" onPress={confirmDelete} />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
