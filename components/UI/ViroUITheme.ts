import { useSyncExternalStore } from "react";
import { ViroAnimations } from "../Animation/ViroAnimations";
import { ViroMaterials } from "../Material/ViroMaterials";
import { flat, hit } from "./internal/shapes";
import { pngUri } from "./surfaces/png";

export type ViroUIPalette = {
  card: string; panel: string; control: string; controlLit: string; primary: string; primaryLit: string;
  success: string; successLit: string; warning: string; warningLit: string; danger: string; dangerLit: string;
  track: string; fill: string; text: string; secondaryText: string; disabledText: string;
};

/** The default palette. White text keeps 4.5:1 on every face, lit ones included. */
const DARK: ViroUIPalette = {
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
  track: "#3A3B3C",
  fill: "#0B66E4",
  text: "#FFFFFF",
  secondaryText: "#B0B3B8",
  disabledText: "#A2A5A9",
};

/**
 * Black cards and white text: 17:1 or more on cards and panels, 5.3:1 or more on every control, controls and
 * buttons at 3:1 against the card, and a progress fill at 4:1 against its track.
 */
const HIGH_CONTRAST: ViroUIPalette = {
  card: "#000000",
  panel: "#1A1A1A",
  control: "#595959",
  controlLit: "#616161",
  primary: "#0057D9",
  primaryLit: "#0A5EE0",
  success: "#1D7424",
  successLit: "#227B29",
  warning: "#965200",
  warningLit: "#9E5800",
  danger: "#C21A17",
  dangerLit: "#CB211D",
  track: "#333333",
  fill: "#4D9BFF",
  text: "#FFFFFF",
  secondaryText: "#FFFFFF",
  disabledText: "#D0D0D0",
};

export const THEMES = { dark: DARK, highContrast: HIGH_CONTRAST };
export type ViroUIThemeName = keyof typeof THEMES;

/** The palette in use. setTheme changes it in place, so this always holds the current colours. */
export const THEME: ViroUIPalette = { ...DARK };

const ROLES = {
  card: (p: ViroUIPalette) => flat(p.card),
  panel: (p: ViroUIPalette) => flat(p.panel),
  button: (p: ViroUIPalette) => flat(p.primary),
  buttonLit: (p: ViroUIPalette) => flat(p.primaryLit),
  buttonOff: (p: ViroUIPalette) => flat(p.control),
  control: (p: ViroUIPalette) => flat(p.control),
  controlLit: (p: ViroUIPalette) => flat(p.controlLit),
  success: (p: ViroUIPalette) => flat(p.success),
  successLit: (p: ViroUIPalette) => flat(p.successLit),
  warning: (p: ViroUIPalette) => flat(p.warning),
  warningLit: (p: ViroUIPalette) => flat(p.warningLit),
  danger: (p: ViroUIPalette) => flat(p.danger),
  dangerLit: (p: ViroUIPalette) => flat(p.dangerLit),
  track: (p: ViroUIPalette) => flat(p.track),
  fill: (p: ViroUIPalette) => flat(p.fill),
  ink: (p: ViroUIPalette) => flat(p.text),
  inkDim: (p: ViroUIPalette) => flat(p.secondaryText),
  inkOff: (p: ViroUIPalette) => flat(p.disabledText),
  // The lit card: rough and non-metallic so the face stays dark under any light, keeping white text at 4.5:1.
  cardLit: (p: ViroUIPalette) => ({ lightingModel: "PBR" as const, diffuseColor: p.card, roughness: 0.8, metalness: 0, cullMode: "None" as const }),
};
export type ViroUIMaterialRole = keyof typeof ROLES;
export type ViroUIMaterials = Record<ViroUIMaterialRole, string>;

const nameOf = (role: string) => `viroUI${role[0]!.toUpperCase()}${role.slice(1)}`;

// A palette's materials are registered under names of their own, and the default palette's keep the plain names
// (viroUICard). Registering a material again under a name that nodes already use does not reach those nodes on
// every platform (the web renderer keeps its first handle), so a theme change switches names instead.
const registered = new Map<string, ViroUIMaterials>();
function materialsFor(palette: ViroUIPalette): ViroUIMaterials {
  const key = (Object.keys(DARK) as (keyof ViroUIPalette)[]).map((k) => palette[k]).join();
  const known = registered.get(key);
  if (known) return known;
  const suffix = registered.size === 0 ? "" : `_${registered.size}`;
  const names = {} as ViroUIMaterials;
  const defs: Record<string, object> = {};
  for (const role of Object.keys(ROLES) as ViroUIMaterialRole[]) {
    names[role] = nameOf(role) + suffix;
    defs[names[role]] = ROLES[role](palette);
  }
  ViroMaterials.createMaterials(defs);
  registered.set(key, names);
  return names;
}

// Black, from 0.45 opacity at u 0 to clear at u 1, easing out.
function shadowFade() {
  const px = new Uint8Array(64 * 4 * 4);
  for (let i = 0; i < 64 * 4; i++) px[i * 4 + 3] = Math.round(255 * 0.45 * (1 - (i % 64) / 63) ** 2);
  return { uri: pngUri(64, px, 4, 4) };
}
ViroMaterials.createMaterials({
  viroUIHit: hit,
  // A scroll view's clip strips: draw nothing, but hide the rows drawn after them behind their depth.
  viroUIClip: { lightingModel: "Constant", diffuseColor: "#000000", colorWriteMask: ["None"], writesToDepthBuffer: true, readsFromDepthBuffer: true, cullMode: "None" },
  viroUIShadow: { lightingModel: "Constant", diffuseTexture: shadowFade(), writesToDepthBuffer: false, cullMode: "None", blendMode: "Alpha" },
});
ViroAnimations.registerAnimations({
  viroUIPressDown: { properties: { scaleX: 0.94, scaleY: 0.94 }, duration: 70, easing: "EaseOut" },
  viroUIPressUp: { properties: { scaleX: 1, scaleY: 1 }, duration: 160, easing: "Bounce" },
  viroUIPress: [["viroUIPressDown", "viroUIPressUp"]],
});

export type ViroUIThemeState = { colors: ViroUIPalette; materials: ViroUIMaterials };
let current: ViroUIThemeState = { colors: { ...DARK }, materials: materialsFor(DARK) };
const listeners = new Set<() => void>();

/**
 * Swaps the palette of every kit part on screen: a preset's name ("dark", "highContrast"), or colours to change
 * on the current palette, such as `{ primary: "#7B1FA2", primaryLit: "#8E24AA" }`.
 */
export function setTheme(theme: ViroUIThemeName | Partial<ViroUIPalette>) {
  if (typeof theme === "string" && !(theme in THEMES)) {
    console.warn(`[Viro kit] ViroUI.setTheme: no theme "${theme}". The themes are ${Object.keys(THEMES).join(", ")}.`);
    return;
  }
  const next: ViroUIPalette = { ...THEME };
  for (const [k, v] of Object.entries(typeof theme === "string" ? THEMES[theme] : theme)) {
    if (k in DARK) next[k as keyof ViroUIPalette] = v;
    else console.warn(`[Viro kit] ViroUI.setTheme: "${k}" is not a palette colour. The colours are ${Object.keys(DARK).join(", ")}.`);
  }
  Object.assign(THEME, next);
  current = { colors: { ...THEME }, materials: materialsFor(THEME) };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};
/** The current palette and the names of its materials, for a scene's own parts: re-renders when the theme changes. */
export function useTheme(): ViroUIThemeState {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** The face materials of each tone, unlit and under the pointer. */
export const TONE = {
  primary: ["button", "buttonLit"],
  secondary: ["control", "controlLit"],
  success: ["success", "successLit"],
  warning: ["warning", "warningLit"],
  danger: ["danger", "dangerLit"],
} as const;
export type ViroUITone = keyof typeof TONE;
