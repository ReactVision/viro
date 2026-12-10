import React from "react";
import { Place } from "../internal/layout";
import { TEXT_SCALE, TEXT_W } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";
import { textHeight, type TextProps, ViroUIText } from "./ViroUIText";

const TITLE_SIZE = 60;

export type ViroUITitleProps = {
  text: string; x?: number; y?: number; width?: number; lines?: number; align?: "left" | "center" | "right";
};

/** A card's title: 60, bold, white. */
export function ViroUITitle({ text, x = 0, y = 0, width = TEXT_W, lines, align = "left" }: ViroUITitleProps) {
  const { colors } = useTheme();
  // Placed by its node, not by Text's x and y, so the scene check can read where its text is.
  return (
    <Place x={x} y={y}>
      <ViroUIText text={text} width={width} lines={lines} fontSize={TITLE_SIZE} color={colors.text} bold align={align} />
    </Place>
  );
}
Object.assign(ViroUITitle, {
  fills: true,
  size: (p: TextProps) => [p.width ?? TEXT_W, textHeight({ ...p, fontSize: TITLE_SIZE, bold: true }) * TEXT_SCALE],
});
