import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { supabase } from "./supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks for permission and saves this phone's push token (Apple or Firebase, the same ones the server sends to). */
export async function enablePush(): Promise<boolean> {
  if (!Device.isDevice) return false;
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? "granted" : (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return false;
  const { data: token } = await Notifications.getDevicePushTokenAsync();
  const { error } = await supabase.rpc("claim_device_token", { p_token: String(token), p_platform: Platform.OS === "android" ? "android" : "ios" });
  return !error;
}
