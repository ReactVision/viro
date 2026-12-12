/**
 * Template: a settings card built from the UI kit's controls: a close button, a panel of rows with a toggle,
 * a slider and a dropdown, and a picture with a play button. Closing it leaves a strip with an Open button.
 * Copy from list_assets: great-wave
 */
import React, { useState } from "react";
import {
  ViroARScene,
  ViroUIButton,
  ViroUICard,
  ViroUIColumn,
  ViroUIDropdown,
  ViroUIIconButton,
  ViroUIImage,
  ViroUILightRig,
  ViroUIPanel,
  ViroUIRow,
  ViroUISlider,
  ViroUIText,
  ViroUITitle,
  ViroUIToggle,
} from "@reactvision/react-viro";

const ROOMS = ["Living room", "Office", "Workshop"];

export default function SettingsPanelTemplate() {
  const [open, setOpen] = useState(true);
  const [shadows, setShadows] = useState(true);
  const [volume, setVolume] = useState(0.5);
  const [room, setRoom] = useState(ROOMS[0]!);
  const [playing, setPlaying] = useState(false);
  return (
    <ViroARScene>
      <ViroUILightRig />
      {open ? (
        <ViroUICard position={[0, -0.05, -2.2]}>
          <ViroUIRow>
            <ViroUITitle text="Settings" />
            <ViroUIIconButton icon="close" onPress={() => setOpen(false)} />
          </ViroUIRow>
          <ViroUIPanel>
            <ViroUIRow>
              <ViroUIText text={`Shadows: ${shadows ? "On" : "Off"}`} />
              <ViroUIToggle value={shadows} onChange={setShadows} />
            </ViroUIRow>
            <ViroUIRow>
              <ViroUIText text={`Volume: ${Math.round(volume * 100)}%`} />
              <ViroUISlider value={volume} onChange={setVolume} />
            </ViroUIRow>
            <ViroUIRow>
              <ViroUIText text="Room" />
              <ViroUIDropdown width={0.46} options={ROOMS} value={room} onChange={setRoom} />
            </ViroUIRow>
          </ViroUIPanel>
          <ViroUIRow>
            <ViroUIImage source={require("./assets/images/great-wave.jpg")} width={0.24} height={0.16} />
            <ViroUIColumn>
              <ViroUIText text="The Great Wave" color="#FFFFFF" bold />
              <ViroUIText text={playing ? "Playing" : "Paused"} />
            </ViroUIColumn>
            <ViroUIIconButton icon={playing ? "pause" : "play"} tone="primary" onPress={() => setPlaying((p) => !p)} />
          </ViroUIRow>
        </ViroUICard>
      ) : (
        <ViroUICard position={[0, -0.05, -2.2]}>
          <ViroUIRow>
            <ViroUIColumn>
              <ViroUITitle text="Settings closed" />
              <ViroUIText text={`${room}, volume ${Math.round(volume * 100)}%`} />
            </ViroUIColumn>
            <ViroUIButton label="Open" width={0.26} onPress={() => setOpen(true)} />
          </ViroUIRow>
        </ViroUICard>
      )}
    </ViroARScene>
  );
}
