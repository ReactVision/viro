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
import { useEffect, useRef, useState } from "react";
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
const MIN_DISTANCE = 0.4;
const MAX_DISTANCE = 3;
const GAP = 0.15;

// Markers in mount order, so a second print stands beside the first instead of on it.
const mounted: string[] = [];
let nextMarkerId = 1;

function slotOffset(slot: number, width: number): number {
  // 0, then right, left, further right, ...
  if (slot === 0) return 0;
  const step = Math.ceil(slot / 2) * (width + GAP);
  return slot % 2 === 1 ? step : -step;
}

export function ViroARImageMarker(props: Props) {
  const { virtual } = useViroAR();
  const id = useRef(`image-marker-${nextMarkerId++}`).current;
  const [slot, setSlot] = useState(0);
  const [found, setFound] = useState(false);

  useEffect(() => {
    mounted.push(id);
    setSlot(mounted.indexOf(id));
    return () => {
      mounted.splice(mounted.indexOf(id), 1);
    };
  }, [id]);

  const target = props.target ? ViroARTrackingTargets.getTarget(props.target) : undefined;
  const width: number = target?.physicalWidth ?? 0.2;
  const distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, width * METRES_AWAY_PER_METRE_WIDE));
  const position: Vec3 = [slotOffset(slot, width), 0, -distance];

  const node = useViroNode({
    ...props,
    position,
    rotation: FACING_CAMERA,
    scale: [1, 1, 1],
    visible: virtual && !!target ? props.visible ?? true : false,
  });

  const propsRef = useRef(props);
  propsRef.current = props;
  useEffect(() => {
    if (!found) return;
    propsRef.current.onAnchorFound?.({ anchorId: id, type: "image", position, rotation: FACING_CAMERA, scale: [1, 1, 1] });
    // Once, when the print is found: it does not move afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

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
