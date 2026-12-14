// Code shared by the web app and the phone app. Pure TypeScript: no React, no Next, no Supabase client.
export { isOlder } from "./version";
export * from "./events";
export * from "./constants";
export * from "./schemas";
export type { Database, Json, Tables, TablesInsert, TablesUpdate } from "./database.types";
