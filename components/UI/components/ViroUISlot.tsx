import React from "react";
import { AreaContext } from "../internal/layout";

export type ViroUISlotProps = { width?: number; height: number; children?: React.ReactNode };

/** Gives a part the kit cannot measure (a model, a bare Viro component) its size in a stack or row. */
export function ViroUISlot({ children }: ViroUISlotProps) {
  return <AreaContext.Provider value={null}>{children}</AreaContext.Provider>;
}
Object.assign(ViroUISlot, { size: (p: { width?: number; height: number }) => [p.width ?? 0, p.height] });
