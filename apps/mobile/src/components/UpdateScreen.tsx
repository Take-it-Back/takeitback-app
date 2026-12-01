import { Linking, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Muted, Title, styles } from "@/components/ui";

const STORE = Platform.OS === "android" ? "https://play.google.com/store/apps/details?id=app.takeitback" : "https://apps.apple.com/app/id0000000000";

/** Shown when this version is older than the minimum we still support (app_settings). */
export default function UpdateScreen() {
  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.body}>
        <Title sub="This version of Take it back is out of date.">Update the app</Title>
        <Card>
          <Muted>Install the latest version to keep your cases and deadlines working.</Muted>
          <Button label="Update now" onPress={() => Linking.openURL(STORE)} />
        </Card>
      </View>
    </SafeAreaView>
  );
}
