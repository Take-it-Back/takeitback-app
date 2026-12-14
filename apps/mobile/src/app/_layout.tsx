import "@/lib/sentry";
import { useEffect, useState } from "react";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { Sentry } from "@/lib/sentry";
import { supabase } from "@/lib/supabase";
import { identify, resetAnalytics, track } from "@/lib/analytics";
import { updateRequired } from "@/lib/updateGate";
import UpdateScreen from "@/components/UpdateScreen";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [mustUpdate, setMustUpdate] = useState(false);
  const segments = useSegments();

  useEffect(() => {
    void updateRequired().then(setMustUpdate);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (s?.user) identify(s.user.id);
      if (event === "SIGNED_IN") track("signed_in");
      if (event === "SIGNED_OUT") { resetAnalytics(); queryClient.clear(); }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const inAuth = segments[0] === "(auth)";
    if (!session && !inAuth) router.replace("/sign-in");
    if (session && inAuth) router.replace("/");
  }, [session, segments]);

  if (mustUpdate) return <UpdateScreen />;
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F6F6F4" }, animation: "fade" }} />
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
