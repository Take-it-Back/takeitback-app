import type { SupabaseClient } from "@supabase/supabase-js";
import type { MediaInput } from "./ai";
import { MAX_FILES_PER_SCAN, validateUploadBuffer } from "./uploadSafety";

/** Downloads the user's files from private storage, validates size/type/page count on the server, and returns base64 blocks for the model. */
export async function loadMedia(supabase: SupabaseClient, paths: { storage_path: string; mime_type: string | null }[]) {
  const out: MediaInput[] = [];
  for (const p of paths.slice(0, MAX_FILES_PER_SCAN)) {
    const { data, error } = await supabase.storage.from("case-files").download(p.storage_path);
    if (error || !data) continue;
    const buf = Buffer.from(await data.arrayBuffer());
    const checked = await validateUploadBuffer(buf);
    if (!checked.ok) continue;
    out.push({ mime: checked.mime, base64: buf.toString("base64") });
  }
  return out;
}
