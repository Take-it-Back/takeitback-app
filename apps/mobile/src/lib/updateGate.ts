import { Platform } from "react-native";
import * as Application from "expo-application";
import { isOlder } from "@takeitback/shared";
import { supabase } from "./supabase";

/** True when this build is older than min_supported_version_<platform> in app_settings. Errors never lock anyone out. */
export async function updateRequired(): Promise<boolean> {
  try {
    const key = `min_supported_version_${Platform.OS === "android" ? "android" : "ios"}`;
    const { data } = await supabase.from("app_settings").select("value").eq("key", key).maybeSingle();
    return Boolean(data?.value && isOlder(Application.nativeApplicationVersion ?? "0.0.0", data.value));
  } catch {
    return false;
  }
}
