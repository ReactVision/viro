/**
 * Template: a HUD card in the world, styled like a Meta Horizon OS dialog: a rounded dark card, a bold
 * title over grey detail text, a progress bar, a step counter and a blue pill button that lights up
 * under the pointer. Sized to be read from about 2.2 m: fontSize x scale is at least 2.3 times the
 * distance in metres.
 */
import React, { useState } from "react";
import {
  ViroARScene,
  ViroNode,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIProgressBar,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

const GOAL = 5;

export function HudCard({ title, detail, progress, step, button, onPress }: {
  title: string;
  detail: string;
  progress: number;
  step: string;
  button: string;
  onPress: () => void;
}) {
  // No height: the card stacks its parts top to bottom and grows to fit them.
  return (
    <ViroUICard>
      <ViroUITitle text={title} />
      <ViroUIText text={detail} />
      <ViroUIProgressBar progress={progress} />
      <ViroUIRow>
        <ViroUIText text={step} />
        <ViroUIButton label={button} width={ViroUI.BUTTON_W} onPress={onPress} />
      </ViroUIRow>
    </ViroUICard>
  );
}

export default function HudPanelTemplate() {
  const [count, setCount] = useState(0);
  const done = count >= GOAL;
  return (
    <ViroARScene>
      <ViroUILightRig />
      {/* At eye height, facing the camera. */}
      <ViroNode position={[0, -0.05, -2.2]}>
        <HudCard
          title={done ? "All collected" : "Collect the stars"}
          detail={done ? "Start again whenever you like." : "Each one fills the bar a little."}
          progress={count / GOAL}
          step={`${count} of ${GOAL}`}
          button={done ? "Reset" : "Add one"}
          onPress={() => setCount((c) => (c >= GOAL ? 0 : c + 1))}
        />
      </ViroNode>
    </ViroARScene>
  );
}
