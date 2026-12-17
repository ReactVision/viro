/**
 * Web implementation of ViroARImageMarker.
 *
 * The web tracker finds planes only, so with a live camera this renders nothing,
 * as before. Under the navigator's virtualCamera (a preview with no camera) there
 * is no real print to find either, so the marker stands one in: it draws the
 * target's picture at its physicalWidth, upright and facing the starting camera,
 * reports it found once the picture has loaded, and places its children on it in
 * the anchor's space, the same space a device gives them: the picture in the XZ
 * plane, +Y out of its face, its top toward -Z. A print is never lost there, so
 * onAnchorRemoved does not fire.
 */
import * as React from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useViroAR, ViroParentNodeContext } from "../Web/ViroWebContext";
import { useViroNode, type ViroWebNodeProps } from "../Web/useViroNode";
import { warnOnce } from "../Web/viroWarnOnce";
import { ViroImage } from "../ViroImage.web";
import { ViroNode } from "../ViroNode.web";
import { ViroARTrackingTargets } from "./ViroARTrackingTargets.web";

type Vec3 = [number, number, number];

type Props = ViroWebNodeProps & {
  target?: string;
  onAnchorFound?: (anchor: ViroWebImageAnchor) => void;
  onAnchorUpdated?: (anchor: ViroWebImageAnchor) => void;
  onAnchorRemoved?: () => void;
  pauseUpdates?: boolean;
  children?: React.ReactNode;
  [key: string]: any;
};

export type ViroWebImageAnchor = {
  anchorId: string;
  type: "image";
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

// Upright, facing the starting camera: the anchor's +Y (out of the picture) turned to +Z.
const FACING_CAMERA: Vec3 = [90, 0, 0];
// Far enough that the print fills about half a portrait phone's width, which sees
// about 0.6 m across for each metre away.
const METRES_AWAY_PER_METRE_WIDE = 2.8;
const VIEW_WIDTH_PER_METRE = 0.6;
// The share of the view width a row of several prints may fill.
const ROW_FILL = 0.85;
const MIN_DISTANCE = 0.4;
const MAX_DISTANCE = 3;

// Every mounted marker's print width and whether the print is shown, in mount order.
// The shown prints stand side by side in one row, centred, at one distance that keeps
// the whole row in the starting view; a hidden one, or one with nothing to show, takes
// no place in it.
const widths = new Map<string, { width: number; shown: boolean }>();
const listeners = new Set<() => void>();
let layoutVersion = 0;
let nextMarkerId = 1;

function layoutChanged() {
  layoutVersion++;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const getLayoutVersion = () => layoutVersion;

function placeInRow(id: string, ownWidth: number): { x: number; distance: number } {
  const shownRow = [...widths.entries()].filter(([, m]) => m.shown).map(([key, m]) => [key, m.width] as [string, number]);
  const all = shownRow.some(([key]) => key === id) ? shownRow : [[id, ownWidth] as [string, number]];
  const widest = Math.max(...all.map(([, w]) => w));
  const gap = widest / 4;
  const row = all.reduce((sum, [, w]) => sum + w, 0) + gap * (all.length - 1);
  const distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, widest * METRES_AWAY_PER_METRE_WIDE,
    all.length > 1 ? row / (VIEW_WIDTH_PER_METRE * ROW_FILL) : 0));
  let left = -row / 2;
  for (const [key, w] of all) {
    if (key === id) return { x: left + w / 2, distance };
    left += w + gap;
  }
  return { x: 0, distance };
}

export function ViroARImageMarker(props: Props) {
  const { virtual } = useViroAR();
  const id = useRef(`image-marker-${nextMarkerId++}`).current;
  const [found, setFound] = useState(false);
  useSyncExternalStore(subscribe, getLayoutVersion);

  const target = props.target ? ViroARTrackingTargets.getTarget(props.target) : undefined;
  const width: number = target?.physicalWidth ?? 0.2;
  const shown = !!virtual && !!target && target.type !== "Object" && (props.visible ?? true);
  useEffect(() => {
    // Set again on a change: a Map keeps a key's place, so the print keeps its place in the row.
    widths.set(id, { width, shown });
    layoutChanged();
  }, [id, width, shown]);
  useEffect(() => () => {
    widths.delete(id);
    layoutChanged();
  }, [id]);

  const { x, distance } = placeInRow(id, width);
  const position: Vec3 = [x, 0, -distance];

  const node = useViroNode({
    ...props,
    position,
    rotation: FACING_CAMERA,
    scale: [1, 1, 1],
    visible: shown,
  });

  const propsRef = useRef(props);
  propsRef.current = props;
  const announced = useRef(false);
  useEffect(() => {
    // A hidden print is not found: it reports once it is shown.
    if (!found || !shown) return;
    const anchor: ViroWebImageAnchor = { anchorId: id, type: "image", position, rotation: FACING_CAMERA, scale: [1, 1, 1] };
    // Found once; a print added or removed later moves the others in the row, as an update.
    if (!announced.current) {
      announced.current = true;
      propsRef.current.onAnchorFound?.(anchor);
    } else {
      propsRef.current.onAnchorUpdated?.(anchor);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, shown, x, distance]);

  if (!virtual) {
    warnOnce("image-marker", "ViroARImageMarker tracks images on iOS and Android only; on the web it shows nothing with a live camera.");
    return null;
  }
  if (!target) {
    warnOnce(`image-marker-target:${props.target}`, `ViroARImageMarker: no target "${props.target}". Create it with ViroARTrackingTargets.createTargets first.`);
    return null;
  }
  if (target.type === "Object") {
    warnOnce("image-marker-object", "ViroARImageMarker: an Object target is tracked on iOS only and is not shown on the web.");
    return null;
  }

  return (
    <ViroParentNodeContext.Provider value={node}>
      {/* The print itself, which a device would see in the room. Sized by its
          width; the tall box with ScaleToFit takes its height from the picture. */}
      <ViroImage
        source={target.source}
        width={width}
        height={width * 10}
        resizeMode="ScaleToFit"
        rotation={[-90, 0, 0]}
        onLoadEnd={() => setFound(true)}
      />
      <ViroNode visible={found}>{props.children}</ViroNode>
    </ViroParentNodeContext.Provider>
  );
}
