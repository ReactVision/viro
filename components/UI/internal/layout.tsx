import React, { createContext, useContext, useEffect } from "react";
import { ViroNode } from "../../ViroNode";
import { ORDER } from "../ViroUIConstants";

// The area a part may fill, inside its card's or panel's padding, in the part's own coordinates, and the
// card's own top and bottom edges in the same coordinates.
type Area = { left: number; right: number; bottom: number; top: number; owner: string; pad: number; cardTop: number; cardBottom: number };
export const AreaContext = createContext<Area | null>(null);
export const warned = new Set<string>();

/** The draw order a part's faces and text take: a card's, a scroll view's rows' or an open dropdown's. */
export type Layer = { card: number; highlight: number; text: number };
export const LayerContext = createContext<Layer>({ card: ORDER.card, highlight: ORDER.highlight, text: ORDER.text });
export const useLayer = () => useContext(LayerContext);

// A text box is usually wider than its letters, so text is let reach the edge sideways.
export function useFits(name: string, x: number, y: number, w: number, h: number, text = false) {
  const area = useContext(AreaContext);
  useEffect(() => {
    if (!area) return;
    const over: [string, number][] = [
      ["left", area.left - (x - w / 2)], ["right", x + w / 2 - area.right],
      ["bottom", area.bottom - (y - h / 2)], ["top", y + h / 2 - area.top],
    ];
    // A part may use half the padding: a text box includes its line spacing.
    const room = (side: string) => (text && (side === "left" || side === "right") ? area.pad : area.pad / 2);
    const [side, by] = over.sort((a, b) => b[1] - room(b[0]) - (a[1] - room(a[0])))[0]!;
    if (by <= room(side)) return;
    const where = by > area.pad ? `sticks out ${(by - area.pad).toFixed(3)} m past` : `is only ${(area.pad - by).toFixed(3)} m from`;
    const message = `[Viro kit] ${name} ${where} the ${area.owner}'s ${side} edge. Leave the ${area.owner}'s height out so it stacks its parts, or move this one inside.`;
    // Keyed without the part's text and the distance, which can change every frame.
    const key = `${name.replace(/ "[^]*"$/, "")} ${area.owner} ${side}`;
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(message);
  }, [area, name, x, y, w, h, text]);
}

// Places a child in a stack or row, with the area moved into the child's coordinates.
export function Place({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  const area = useContext(AreaContext);
  const moved = area && {
    ...area, left: area.left - x, right: area.right - x, bottom: area.bottom - y, top: area.top - y, cardTop: area.cardTop - y, cardBottom: area.cardBottom - y,
  };
  return (
    <ViroNode position={[x, y, 0]}>
      <AreaContext.Provider value={moved}>{children}</AreaContext.Provider>
    </ViroNode>
  );
}

// A part's [width, height] in metres from its props, so a stack or row can lay it out. With no width set,
// `fills` parts take a stack's whole width and share a row's space left; `shares` parts (buttons) only share
// it with other parts in a row whose `justify` is "between".
type Sized = { size?: (props: any) => [number, number] | undefined; fills?: boolean | ((props: any) => boolean); shares?: boolean; inset?: number };
type Item = React.ReactElement<any>;

// toArray numbers each fragment's children from .0 again, so they take the fragment's key as a prefix.
export function flatten(children: React.ReactNode, prefix = ""): Item[] {
  return React.Children.toArray(children).flatMap((c) => {
    if (!React.isValidElement(c)) return [];
    const key = prefix + c.key;
    if (c.type === React.Fragment) return flatten((c as Item).props.children, `${key}:`);
    return [prefix ? React.cloneElement(c as Item, { key }) : (c as Item)];
  });
}

export function sizeOf(item: Item, owner: string): [number, number] {
  const size = (item.type as Sized).size?.(item.props);
  if (size) return size;
  const name = typeof item.type === "string" ? item.type : (item.type as any).displayName ?? (item.type as any).name ?? "part";
  const message = `[Viro kit] A ${owner} cannot measure <${name}> to lay it out: wrap it in <ViroUISlot width={...} height={...}>.`;
  if (!warned.has(message)) { warned.add(message); console.warn(message); }
  return [0, 0];
}

const fills = (item: Item): boolean => {
  const f = (item.type as Sized).fills;
  return typeof f === "function" ? f(item.props) : !!f;
};
export const flexible = (item: Item, share: boolean): boolean =>
  item.props.width === undefined && (fills(item) || (share && !!(item.type as Sized).shares));
export const fill = (item: Item, width: number, share = false): Item =>
  flexible(item, share) ? React.cloneElement(item, { width: width - ((item.type as Sized).inset ?? 0) }) : item;

/** Lays children out top to bottom across `width`; `place` draws them from `top` down. */
export function stack(children: React.ReactNode, width: number, gap: number, owner: string) {
  const items = flatten(children).map((c) => fill(c, width));
  const sizes = items.map((c) => sizeOf(c, owner));
  const height = sizes.reduce((sum, [, h]) => sum + h, 0) + gap * Math.max(0, items.length - 1);
  const place = (top: number) => {
    let y = top;
    return items.map((c, i) => {
      const h = sizes[i]![1];
      y -= h;
      const node = <Place key={c.key ?? i} x={0} y={y + h / 2}>{c}</Place>;
      y -= gap;
      return node;
    });
  };
  return { height, place };
}

/** A kit element's [width, height] in metres as a stack would lay it out, such as a Card's grown height. */
export function measure(element: React.ReactElement<any>): [number, number] {
  return sizeOf(element, "measure");
}
