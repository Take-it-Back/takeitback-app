import { Stack } from "expo-router";
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#F6F6F4" }, animation: "fade" }} />;
}
