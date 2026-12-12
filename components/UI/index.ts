/**
 * The UI kit: card, panel, text, buttons, controls, scroll view, progress bar and light rig components (ViroUI*),
 * and the ViroUI object with the kit's sizes, theme, draw order and material helpers. surface(), sky(), sprite() and planet() draw their
 * textures in code, so a scene needs no texture files. A ViroUICard or ViroUIPanel with no height stacks its
 * children top to bottom and grows to fit them; a ViroUIRow puts parts side by side and a ViroUIColumn stacks
 * them with no background. A ViroUIScrollView shows a window onto rows taller than it, scrolled by a swipe or its scrollbar. A part
 * that sticks out of its card logs a "[Viro kit]" warning. A scene's own control gets the buttons' press dip from
 * ViroUIPressable. A `lit` ViroUICard is a PBR slab with a soft shadow, for scenes with lights; `readFrom` scales
 * a card for the distance it is read from, `movable` gives it a grab bar and `resizable` corner handles. The kit plays no sound.
 *
 * Importing viro registers the kit's materials and animations, all named viroUI* (ViroUITheme.ts).
 * ViroUI.setTheme swaps the palette; each palette's materials have names of their own, so a scene's own part
 * takes its material names and colours from ViroUI.useTheme() and its draw order from ViroUI.useLayer().
 * reactviro-mcp's validate_scene reads these files to size text: keep each text component's fontSize a
 * destructured parameter or a literal, and its x and y defaults literal, and ViroUICard's readFrom a scale of
 * readFrom / READ_AT.
 */
export { ViroUIRow } from "./components/ViroUIRow";
export type { ViroUIRowProps } from "./components/ViroUIRow";
export { ViroUISlot } from "./components/ViroUISlot";
export type { ViroUISlotProps } from "./components/ViroUISlot";
export { ViroUIColumn } from "./components/ViroUIColumn";
export type { ViroUIColumnProps } from "./components/ViroUIColumn";
export { ViroUIText } from "./components/ViroUIText";
export type { ViroUITextProps } from "./components/ViroUIText";
export { ViroUITitle } from "./components/ViroUITitle";
export type { ViroUITitleProps } from "./components/ViroUITitle";
export { ViroUIPressable } from "./components/ViroUIPressable";
export type { ViroUIPressableProps } from "./components/ViroUIPressable";
export { ViroUIButton } from "./components/ViroUIButton";
export type { ViroUIButtonProps } from "./components/ViroUIButton";
export { ViroUICard } from "./components/ViroUICard";
export type { ViroUICardProps } from "./components/ViroUICard";
export { ViroUIPanel } from "./components/ViroUIPanel";
export type { ViroUIPanelProps } from "./components/ViroUIPanel";
export { ViroUIImage } from "./components/ViroUIImage";
export type { ViroUIImageProps } from "./components/ViroUIImage";
export { ViroUIIcon } from "./components/ViroUIIcon";
export type { ViroUIIconProps } from "./components/ViroUIIcon";
export { ViroUIIconButton } from "./components/ViroUIIconButton";
export type { ViroUIIconButtonProps } from "./components/ViroUIIconButton";
export { ViroUIToggle } from "./components/ViroUIToggle";
export type { ViroUIToggleProps } from "./components/ViroUIToggle";
export { ViroUIProgressBar } from "./components/ViroUIProgressBar";
export type { ViroUIProgressBarProps } from "./components/ViroUIProgressBar";
export { ViroUISlider } from "./components/ViroUISlider";
export type { ViroUISliderProps } from "./components/ViroUISlider";
export { ViroUIDropdown } from "./components/ViroUIDropdown";
export type { ViroUIDropdownProps } from "./components/ViroUIDropdown";
export { ViroUIScrollView } from "./components/ViroUIScrollView";
export type { ViroUIScrollViewProps } from "./components/ViroUIScrollView";
export { ViroUILightRig } from "./components/ViroUILightRig";
export type { ViroUILightRigProps } from "./components/ViroUILightRig";
export { ViroUI } from "./ViroUI";
export type { ViroUIMaterialRole, ViroUIMaterials, ViroUIPalette, ViroUIThemeName, ViroUIThemeState, ViroUITone } from "./ViroUITheme";
export type { ViroUIIconName } from "./internal/icons";
export type { ViroUISurfaceName } from "./surfaces/surfaces";
export type { ViroUIPlanetName, ViroUISpriteName } from "./surfaces/sprites";
