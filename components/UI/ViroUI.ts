import { measure, useLayer } from "./internal/layout";
import { circle, flat, hit, lit, pbr, ring, roundedRect } from "./internal/shapes";
import { sky } from "./surfaces/sky";
import { planet, sprite } from "./surfaces/sprites";
import { surface } from "./surfaces/surfaces";
import { BAR_H, BUTTON_H, BUTTON_W, CARD_W, GAP, ORDER, PAD, PANEL_PAD, READ_AT, TEXT_SCALE, TEXT_W, textStyle } from "./ViroUIConstants";
import { setTheme, THEME, THEMES, useTheme } from "./ViroUITheme";

/** The kit's sizes, theme, draw order and material helpers. */
export const ViroUI = {
  flat,
  lit,
  pbr,
  hit,
  surface,
  sky,
  sprite,
  planet,
  THEME,
  THEMES,
  setTheme,
  useTheme,
  useLayer,
  roundedRect,
  circle,
  ring,
  CARD_W,
  READ_AT,
  PAD,
  TEXT_W,
  BUTTON_W,
  BUTTON_H,
  BAR_H,
  TEXT_SCALE,
  ORDER,
  textStyle,
  GAP,
  PANEL_PAD,
  measure,
};
