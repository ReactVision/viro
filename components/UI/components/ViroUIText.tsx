import React from "react";
import { ViroText } from "../../ViroText";
import { useFits, useLayer } from "../internal/layout";
import { linesFor } from "../internal/textMetrics";
import { TEXT_SCALE, TEXT_W, textStyle } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";

export type TextProps = { text: string; width?: number; fontSize?: number; lines?: number; bold?: boolean };
export const textHeight = (p: TextProps) => (p.fontSize ?? 48) * 0.013 * (p.lines ?? linesFor(p.text, p.width, p.fontSize, p.bold));

export type ViroUITextProps = {
  text: string; x?: number; y?: number; width?: number; fontSize?: number; lines?: number; color?: string; bold?: boolean;
  align?: "left" | "center" | "right"; order?: number;
};

/**
 * Text on a card: 48 grey by default; a card's title is the kit's Title. It wraps at spaces and takes the lines it
 * needs, estimated from its length; give `lines` to reserve a fixed number, as for a value whose length changes.
 */
export function ViroUIText({ text, x = 0, y = 0, width = TEXT_W, fontSize = 48, lines, color, bold = false, align = "left", order }: ViroUITextProps) {
  const { colors } = useTheme();
  const layer = useLayer();
  const height = textHeight({ text, width, fontSize, lines, bold });
  useFits(`ViroUIText "${text}"`, x, y, width, height * TEXT_SCALE, true);
  return (
    <ViroText text={text} position={[x, y, 0.004]} scale={[TEXT_SCALE, TEXT_SCALE, TEXT_SCALE]} width={width / TEXT_SCALE}
      height={height} textClipMode="None" renderingOrder={order ?? layer.text} shadowCastingBitMask={0}
      style={{ ...textStyle, fontSize, color: color ?? colors.secondaryText, fontWeight: bold ? "bold" : "normal", textAlign: align }} />
  );
}
Object.assign(ViroUIText, {
  fills: true,
  size: (p: TextProps) => [p.width ?? TEXT_W, textHeight(p) * TEXT_SCALE],
});
