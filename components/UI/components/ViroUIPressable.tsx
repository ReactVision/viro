import React, { useState } from "react";
import { ViroNode } from "../../ViroNode";
import { AreaContext } from "../internal/layout";

export type ViroUIPressableProps = {
  x?: number; y?: number; width?: number; height?: number; disabled?: boolean; onPress: () => void; onHover?: (on: boolean) => void;
  children?: React.ReactNode;
};

/**
 * Takes the tap with the kit's press dip, for a scene's own control (a list row, a tile, a swatch): put its
 * face and label inside. `onHover` gives the lit state. In a stack or row, give it `width` and `height`.
 */
export function ViroUIPressable({ x = 0, y = 0, disabled = false, onPress, onHover, children }: ViroUIPressableProps) {
  const [pressed, setPressed] = useState(false);
  // The face sits inside the node that takes the tap: a tap on text with no handler never reaches a sibling.
  return (
    <ViroNode position={[x, y, 0.002]} onHover={onHover} onClick={() => {
      if (disabled) return;
      // A second tap while the first still animates counts too; only the shrink is not replayed.
      setPressed(true);
      onPress();
    }}>
      {/* The animation sets scale outright, so it runs on a node at scale 1, never on the scaled-down text. */}
      <ViroNode animation={{ name: "viroUIPress", run: pressed, loop: false, onFinish: () => setPressed(false) }}>
        <AreaContext.Provider value={null}>{children}</AreaContext.Provider>
      </ViroNode>
    </ViroNode>
  );
}
Object.assign(ViroUIPressable, {
  size: (p: { width?: number; height?: number }): [number, number] | undefined =>
    p.width !== undefined && p.height !== undefined ? [p.width, p.height] : undefined,
});
