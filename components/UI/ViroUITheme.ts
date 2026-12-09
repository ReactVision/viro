import { ViroAnimations } from "../Animation/ViroAnimations";
import { ViroMaterials } from "../Material/ViroMaterials";
import { flat } from "./internal/shapes";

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
  // Takes taps and draws nothing.
  viroUIHit: { lightingModel: "Constant", diffuseColor: "#000000", colorWriteMask: ["None"], writesToDepthBuffer: false },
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
