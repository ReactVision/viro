import { ViroAnimations } from "../Animation/ViroAnimations";
import { ViroMaterials } from "../Material/ViroMaterials";
import { flat, hit } from "./internal/shapes";
import { pngUri } from "./surfaces/png";

/** The palette: change a colour here to restyle every card and control. White text keeps 4.5:1 on every face, lit ones included. */
export const THEME = {
  card: "#1C1E21",
  panel: "#242526",
  control: "#3A3B3C",
  controlLit: "#4C4D4F",
  primary: "#0B66E4",
  primaryLit: "#1A6FEE",
  success: "#2E7D32",
  successLit: "#33873A",
  warning: "#A15C00",
  warningLit: "#AE6400",
  danger: "#C5221F",
  dangerLit: "#D6332B",
  text: "#FFFFFF",
  secondaryText: "#B0B3B8",
  disabledText: "#A2A5A9",
};
// Black, from 0.45 opacity at u 0 to clear at u 1, easing out.
function shadowFade() {
  const px = new Uint8Array(64 * 4 * 4);
  for (let i = 0; i < 64 * 4; i++) px[i * 4 + 3] = Math.round(255 * 0.45 * (1 - (i % 64) / 63) ** 2);
  return { uri: pngUri(64, px, 4, 4) };
}
ViroMaterials.createMaterials({
  viroUICard: flat(THEME.card),
  viroUIPanel: flat(THEME.panel),
  viroUIButton: flat(THEME.primary),
  viroUIButtonLit: flat(THEME.primaryLit),
  viroUIButtonOff: flat(THEME.control),
  viroUIControl: flat(THEME.control),
  viroUIControlLit: flat(THEME.controlLit),
  viroUISuccess: flat(THEME.success),
  viroUISuccessLit: flat(THEME.successLit),
  viroUIWarning: flat(THEME.warning),
  viroUIWarningLit: flat(THEME.warningLit),
  viroUIDanger: flat(THEME.danger),
  viroUIDangerLit: flat(THEME.dangerLit),
  viroUITrack: flat(THEME.control),
  viroUIFill: flat(THEME.primary),
  viroUIInk: flat(THEME.text),
  viroUIInkDim: flat(THEME.secondaryText),
  viroUIInkOff: flat(THEME.disabledText),
  viroUIHit: hit,
  // The lit card: rough and non-metallic so the face stays dark under any light, keeping white text at 4.5:1.
  viroUICardLit: { lightingModel: "PBR", diffuseColor: THEME.card, roughness: 0.8, metalness: 0, cullMode: "None" },
  viroUIShadow: { lightingModel: "Constant", diffuseTexture: shadowFade(), writesToDepthBuffer: false, cullMode: "None", blendMode: "Alpha" },
});
ViroAnimations.registerAnimations({
  viroUIPressDown: { properties: { scaleX: 0.94, scaleY: 0.94 }, duration: 70, easing: "EaseOut" },
  viroUIPressUp: { properties: { scaleX: 1, scaleY: 1 }, duration: 160, easing: "Bounce" },
  viroUIPress: [["viroUIPressDown", "viroUIPressUp"]],
});

/** The face materials of each tone, unlit and under the pointer. */
export const TONE = {
  primary: ["viroUIButton", "viroUIButtonLit"],
  secondary: ["viroUIControl", "viroUIControlLit"],
  success: ["viroUISuccess", "viroUISuccessLit"],
  warning: ["viroUIWarning", "viroUIWarningLit"],
  danger: ["viroUIDanger", "viroUIDangerLit"],
} as const;
export type ViroUITone = keyof typeof TONE;
