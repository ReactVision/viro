/**
 * Quest exit validation. See README.md.
 *
 *   adb logcat -s ReactNativeJS VRLauncher
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import {
  exitVRScene,
  ViroAmbientLight,
  ViroScene,
  ViroText,
  ViroXRSceneNavigator,
} from "@reactvision/react-viro";

const TAG = "[QuestExitValidation]";

// Set to "direct" to try the route that skips Horizon Home.
const PANEL_ROUTE: "home" | "direct" = "home";

let exits = 0;
let mounts = 0;

function ExitScene() {
  React.useEffect(() => {
    console.log(TAG, "scene mounted, now", ++mounts);
    return () => console.log(TAG, "scene unmounted, now", --mounts);
  }, []);

  const exit = () => {
    const n = ++exits;
    console.log(TAG, "exit", n, "asked, route", PANEL_ROUTE);
    exitVRScene({ panel: PANEL_ROUTE }).then((result) =>
      console.log(TAG, "exit", n, "result", JSON.stringify(result))
    );
  };

  return (
    <ViroScene>
      <ViroAmbientLight color="#ffffff" intensity={800} />
      <ViroText
        text="Exit"
        position={[0, 0, -2]}
        width={2}
        height={1}
        style={{ fontSize: 40, color: "#ffffff", textAlign: "center" }}
        onClick={exit}
      />
    </ViroScene>
  );
}

export function QuestExitValidation() {
  return (
    <ViroXRSceneNavigator
      initialScene={{ scene: ExitScene }}
      renderQuestPanel={(enter) => (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 18, marginBottom: 16 }}>Exits so far: {exits}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              console.log(TAG, "enter pressed");
              enter();
            }}
            style={{ padding: 16, borderRadius: 24, backgroundColor: "#222222" }}
          >
            <Text style={{ fontSize: 18, color: "#ffffff" }}>Enter immersive view</Text>
          </Pressable>
        </View>
      )}
    />
  );
}
