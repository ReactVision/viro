import { measure } from "./internal/layout";
import { flat, pbr, roundedRect } from "./internal/shapes";
import { sky } from "./surfaces/sky";
import { surface } from "./surfaces/surfaces";
import { BAR_H, BUTTON_H, BUTTON_W, CARD_W, GAP, ORDER, PAD, PANEL_PAD, TEXT_SCALE, TEXT_W, textStyle } from "./ViroUIConstants";
import { THEME } from "./ViroUITheme";

/** The kit's sizes, theme, draw order and material helpers. */
export const ViroUI = {
  flat,
  pbr,
  surface,
  sky,
  THEME,
  roundedRect,
  CARD_W,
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
