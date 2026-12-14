import { Pressable, StyleSheet, Text, View, type PressableProps, type ViewProps } from "react-native";
import { colors, radius, space, type } from "@takeitback/ui-tokens";

// The app's few building blocks: a page title, a row of pills under it, rounded cards and one primary button per screen.

export function Title({ children, sub }: { children: string; sub?: string }) {
  return (
    <View style={{ gap: 4, paddingTop: space.md }}>
      <Text accessibilityRole="header" style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function Pills<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {items.map((i) => {
        const on = i.id === value;
        return (
          <Pressable key={i.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(i.id)}
            style={[styles.pill, on && styles.pillOn]}>
            <Text style={[styles.pillText, on && styles.pillTextOn]}>{i.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const Card = ({ style, ...p }: ViewProps) => <View {...p} style={[styles.card, style]} />;

export function Button({ label, kind = "primary", ...p }: PressableProps & { label: string; kind?: "primary" | "secondary" | "quiet" }) {
  return (
    <Pressable accessibilityRole="button" {...p} style={({ pressed }) => [styles.btn, styles[kind], pressed && { opacity: 0.85 }, p.disabled && { opacity: 0.5 }]}>
      <Text style={[styles.btnText, kind !== "primary" && { color: colors.ink, fontWeight: "500" }]}>{label}</Text>
    </Pressable>
  );
}

export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={styles.sub}>{children}</Text>;

export const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: "700", color: colors.ink, letterSpacing: -0.4 },
  sub: { fontSize: type.small + 1, color: colors.muted, lineHeight: 21 },
  pill: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.graySoft, minHeight: 40, justifyContent: "center" },
  pillOn: { backgroundColor: colors.orangeSoft },
  pillText: { fontSize: type.small, fontWeight: "500", color: "#40454D" },
  pillTextOn: { color: colors.orangeInk, fontWeight: "600" },
  card: { backgroundColor: colors.bg, borderRadius: 20, padding: space.xl, gap: space.sm },
  btn: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: colors.orange },
  secondary: { backgroundColor: colors.graySoft },
  quiet: { backgroundColor: "transparent" },
  btnText: { color: "#fff", fontSize: type.body, fontWeight: "600" },
  page: { flex: 1, backgroundColor: "#F6F6F4" },
  body: { padding: space.lg, gap: space.lg },
});
