# House style for templates and samples

Every template and sample in this folder follows this, so a builder who copies two of them gets one look. The shared pieces are viro's UI kit (`components/UI`), which every one imports from `@reactvision/react-viro`: `ViroUICard`, `ViroUIPanel`, `ViroUIRow`, `ViroUIColumn`, `ViroUISlot`, `ViroUITitle`, `ViroUIText`, `ViroUIButton`, `ViroUIIconButton`, `ViroUIIcon`, `ViroUIImage`, `ViroUIToggle`, `ViroUISlider`, `ViroUIDropdown`, `ViroUIProgressBar`, `ViroUIScrollView`, `ViroUIPressable`, `ViroUILightRig`, `ViroUI.THEME`, `ViroUI.setTheme`, `ViroUI.useTheme`, `ViroUI.useLayer`, `ViroUI.measure`, `ViroUI.sprite`, `ViroUI.planet`, `ViroUI.roundedRect`, `ViroUI.circle`, `ViroUI.ring`, `ViroUI.flat`, `ViroUI.lit`, `ViroUI.hit`, `ViroUI.surface`, `ViroUI.sky`, `ViroUI.pbr` and the layout constants. None redefines them; change the look there, once. Agreed on 2026-12-07 from what most of them did, with four choices made by hand: shared text and button components (now `ViroUIText` and `ViroUIButton`), a disabled pill instead of a removed one, lit PBR for annotations in the world, and 0.135 m pills.

### Card
- Always the kit's `<ViroUICard position={...}>` with its labels and pills as children: `ViroUI.roundedRect(w, h, 0.06)` in the kit's `viroUICard` (`ViroUI.flat("#1C1E21")`), opaque, no border.
- `lit` makes it a 3 cm slab in PBR #1C1E21 (roughness 0.8, metalness 0) that takes the rig's light and casts its shadows, with a soft shadow under it. Use it where the card is the scene's main object (a menu, a product card); with no lights it renders black.
- Leave `height` out: the card stacks its children top to bottom, `ViroUI.GAP` (0.04) apart inside `ViroUI.PAD`, and grows to fit them. `ViroUIRow` puts parts side by side; a `ViroUITitle`, `ViroUIText`, `ViroUIProgressBar` (not a vertical one), `ViroUISlider`, `ViroUIColumn`, `ViroUIPanel`, `ViroUIScrollView` or nested `ViroUIRow` with no `width` shares the row's space left, and so does a `ViroUIButton` or `ViroUIDropdown` in a row of several (`justify="between"`, the default). `ViroUIColumn` stacks parts with no background. A part the kit cannot measure (a scene's own component, a bare Viro element) goes in `<ViroUISlot width height>`. Every card here is built this way, hud-panel first. A `ViroUIRow` centres parts of different heights; `align="top"` or `"bottom"` lines them up at an edge instead. `ViroUI.measure(<ViroUICard>...</ViroUICard>)` gives a stacked card's size, for whatever must match it (gaze-dwell's highlight ring and gaze targets).
- Each kit part checks itself against its card and logs a `[Viro kit]` warning when it sticks out; `test:examples` fails on one. A `height` turns the stack off and each child is placed by hand with `x` and `y`: none does that any more.
- A full card is **1.1 m** wide (the default), drawn for a reader about **2.2 m** away. A small tile may set `width` and `pad` (gaze-dwell). `ViroUI.PAD = 0.07`, `ViroUI.TEXT_W = ViroUI.CARD_W - 2 * ViroUI.PAD = 0.96`.
- A card read from much nearer or farther keeps these internals: give `ViroUICard` `readFrom={metres}` (it scales by readFrom / 2.2), or scale it with its `scale` or a parent node by `CARD_SCALE` (image-marker uses 0.5 at about 1 m). Do not redraw it at another size or change TEXT_SCALE.
- `movable` adds a grab bar that drags the card, and `resizable` adds corner handles.
- `anchor` is the edge the card's node holds as it grows: `"top"` for a strip at the top of the view, `"bottom"` for a card above content or one whose lines come and go above a button row, so the buttons stay under the finger. The node's position is then that edge, not the centre.
- `billboard` turns a card to face the camera every frame (`"y"` keeps it upright): for a card the person walks around, such as one above placed content.
- **Status strip** (grab-and-throw): `<ViroUICard anchor="top">` holding `<ViroUIRow><ViroUIColumn>` title and detail `</ViroUIColumn><ViroUIButton width={0.26} /></ViroUIRow>`. With no button, the title and detail go straight in the card.
- **Full card** (hud-panel, model-viewer): title, detail lines, then a bottom `ViroUIRow`: status text beside a `ViroUIButton` of `ViroUI.BUTTON_W`, two buttons, or `justify="end"` for a lone button at the right.
- **World tag** (measure's length tag): 0.4 x 0.14. It is an annotation, not a card.

### Button
- Always the kit's `ViroUIButton` (a pill): one `ViroNode` takes `onClick` and `onHover` and holds the face and the label.
- Height `ViroUI.BUTTON_H = 0.135` (the guide's 6 cm per metre at 2.2 m), radius `ViroUI.BUTTON_H / 2`.
- With no `width` it is as wide as its label needs, and never under `ViroUI.BUTTON_W` (0.3). A status strip's button is 0.26. A label too long for a given width logs a `[Viro kit]` warning.
- Colours: face `ViroUI.flat("#0B66E4")`, lit `ViroUI.flat("#1A6FEE")`, the kit's `viroUIButton` / `viroUIButtonLit`. White text keeps 4.5:1 on every face, lit ones included.
- `tone`: `"primary"` (default), `"secondary"` grey for a lesser action or an unselected choice (a row of choices is `primary` for the chosen one and `secondary` for the rest), `"success"` for a done state ("Added"), `"warning"`, `"danger"` for a destructive action. Never a colour of the scene's own.
- `icon` puts an `ViroUIIcon` before the label.
- Hover state lives in the Button component.
- Its text: 48, bold, #FFFFFF, centred.
- An action that is not available yet is a disabled pill, never removed: face `ViroUI.flat("#3A3B3C")` (`viroUIButtonOff`), label #A2A5A9, tap ignored, no lit state.

### Progress bar
- Always the kit's `<ViroUIProgressBar y={...} width={...} progress={0..1} />`. `tone` colours the fill (`"success"`, `"warning"`, `"danger"` for a timer running low); `vertical` stands it up, `height` tall, filling from the bottom, for a gauge. It draws:
- Track `ViroUI.roundedRect(width, 0.04, 0.02)` in `ViroUI.flat("#3A3B3C")` at ORDER.highlight.
- Fill `ViroUI.roundedRect(fill, 0.04, 0.02)` in `ViroUI.flat("#0B66E4")` at ORDER.highlight, z +0.001 over the track.
- `fill = Math.max(0.04, progress * width)`, centre at `-width / 2 + fill / 2`, drawn only when `progress > 0`. Materials `viroUITrack` and `viroUIFill`.

### Controls
- Every colour comes from the kit's `ViroUI.THEME`, which `ViroUI.setTheme` changes; a scene's own part reads colours and material names from `ViroUI.useTheme()`. The default values: card #1C1E21, panel #242526, control #3A3B3C (lit #4C4D4F), primary #0B66E4 (lit #1A6FEE), success #2E7D32, warning #A15C00, danger #C5221F (each with a lit shade), text #FFFFFF, #B0B3B8 and #A2A5A9.
- `ViroUIPanel`: a #242526 rounded area (radius 0.04) inside a card that groups rows; with no `height` it stacks them like a card, inside `ViroUI.PANEL_PAD` (0.03). Each row is a `ViroUIRow` of a label `ViroUIText` and its control (settings-panel).
- `ViroUIIconButton`: round, `ViroUI.BUTTON_H` across, grey (`tone`, `"primary"` for blue), the icon 0.45 of its size. A close button is `icon="close"` at the card's top right corner, level with the title. Media controls are icon buttons (video-screen). `ViroUIButton` and `ViroUIIconButton` shrink to 0.94 and spring back on each press.
- `ViroUIIcon`: line icons drawn from polygons (plus, minus, close, check, chevrons, arrows, play, pause, volume, mute, undo, refresh, settings, info, trash), white, grey, disabled grey or blue. A status dot is `name="dot"` with `tone` success, warning or danger, `size` its width.
- `ViroUIToggle`: 0.24 x `ViroUI.BUTTON_H`, blue when on, grey when off, with a `ViroUIText` beside it naming what it switches and its state. It dips when pressed, like a button.
- `ViroUISlider`: a progress bar with a white knob that snaps to `steps` stops (10 by default) from `min` to `max` (0 to 1 by default). `format` shows the value at its right end, so it needs no `ViroUIText` of its own; `onChangeEnd` gets the value on release. Taps land on an invisible target drawn on the text layer, since a tap goes to what is drawn last.
- `ViroUIDropdown`: a grey field (radius 0.04) with the value and a chevron; open, its list draws over the card on `ViroUI.ORDER.popup` and `ViroUI.ORDER.popupText`, 2 cm nearer the camera, rows 0.13 m, the chosen row blue. It opens upward when its card has more room above. While it is open, a tap anywhere else only closes it.
- `ViroUIImage`: a picture on a card at the highlight layer.
- `ViroUIPressable`: a scene's own tappable (list-menu's rows, air-paint's swatches) puts its face and label inside it and gets the kit's press dip; `onHover` gives the lit state. In a stack it takes `width` and `height`.
- `ViroUIScrollView`: a window `height` tall onto a stack of rows that may be taller, with a scrollbar at its right edge; swipe the rows, drag the thumb or tap the bar. Rows past its edges are cut off and take no taps. It has no background of its own, so it sits on a card or in a Panel. A scene's own part in a row takes its draw order from `ViroUI.useLayer()`, or it is not cut off, and a scroll view inside another is not cut off. A row that scrolls out is unmounted, so a row's state lives in the scene.
- Left out of the kit, since Viro cannot do them well: text input (no keyboard in the scene) and an overlay locked to the view (HUDs stay in the world).

### Selection
- List row: `ViroUI.roundedRect(ViroUI.TEXT_W - 2 * ViroUI.PANEL_PAD, 0.13, 0.03)` inside a `ViroUIPressable`, in a `ViroUISlot` inside a `ViroUIPanel` (0.13 m, the guide's smallest target at 2.2 m). Unselected #3A3B3C, hover #4C4D4F; selected #0B66E4, lit #1A6FEE, with a bold white label.
- Ring around a selected item: `ViroUI.roundedRect(w + 0.03, h + 0.03, r + 0.015)` with `holes={[ViroUI.roundedRect(w, h, r)]}`, at ORDER.highlight. For r 0.06 the ring radius is 0.075. Never use a filled polygon behind the item on an extra render layer.
- Ring colour is #0B66E4. It is white only where the items are themselves coloured (air-paint swatches).
- Round ring or disc (a placement ring, a reticle): `<ViroPolygon {...ViroUI.ring(outer, inner)} />`, or `vertices={ViroUI.circle(r)}`.

### Layering
- The kit's `ViroUI.ORDER`: shadow (a lit card's), card, highlight, text, then a scroll view's clip and three row layers, then popup, popupText and an open dropdown's own clip and row layers. A scene's part takes its layer from `ViroUI.useLayer()` or `ViroUI.ORDER`, never a literal number.
- Every card piece, text, receiver, invisible floor and pad, particle and video sets `shadowCastingBitMask={0}` on the element itself. World objects that should cast shadows set no bitmask; floors, flat world polygons and the portal window set it to 0.

### Type
- `ViroUI.TEXT_SCALE` is 0.115 and `ViroUI.textStyle` is `{ fontFamily: "sans-serif", textAlignVertical: "center" }`. textStyle has no `textAlign`; alignment is set per text.
- Card and button text is always the kit's `ViroUIText`, which sets the scale, `textClipMode="None"`, `renderingOrder={ViroUI.ORDER.text}`, `shadowCastingBitMask={0}` and z 0.004 over its card. A bare ViroText is only for text in the world that is not on a card.
- Title: the kit's `ViroUITitle` (60, bold, #FFFFFF, left).
- Body, detail, status and live values: 48, normal weight, #B0B3B8, left. A `ViroUIText` wraps at spaces and takes the lines it needs, estimated from its length; give `lines` to hold a fixed number for a value whose length changes.
- Button labels: 48, bold, #FFFFFF, center. Disabled label: #A2A5A9.
- Bold is for titles, pill labels, a selected row, the name of an item (a tile, a picture, a measured length) and model-viewer's dimension readout. White is also used for list row labels and control values.
- Text box size in the text's own units: `width = metres / ViroUI.TEXT_SCALE`, `height = fontSize * 0.013` (one line: 0.78 at 60, 0.62 at 48).
- Copy budget, at 0.6 x fontSize / 100 units per character (an estimate: a line the picture shows on one line is fine):
  - 0.62 m box: 14 characters at 60, 18 at 48.
  - 0.96 m box: 23 characters at 60, 28 at 48.
- Text colours allowed: #FFFFFF, #B0B3B8, #A2A5A9. #0B66E4 / #1C1E21 only on the light plinth (shader-materials), and #3D8BFF only for model-viewer's dimension readout.

### Light rig (every scene, UI-only ones included)
- Always the kit's `<ViroUILightRig shadowsAt={contentPoint} />` (`wall` for wall content; no `shadowsAt` in a scene with no world content). `brightness` and `color` change the mood (a night scene), `direction` aims the key, and `shadowSize` / `shadowOpacity` cover larger content; the values below are the defaults. It draws:
- `<ViroAmbientLight color="#FFFFFF" intensity={250} />`
- Key, with its props in this order, wrapped to stay within the line limit: `<ViroDirectionalLight color="#FFFFFF" direction={[0.6, -1, 0.4]} intensity={900} castsShadow` then `shadowOrthographicPosition={...} shadowOrthographicSize={4} shadowMapSize={2048} shadowNearZ={0.5} shadowFarZ={8} shadowOpacity={0.7} />`.
  - Wall content uses `direction={[0.3, -0.8, -0.6]}` with the same values.
  - In a scene with no world content, drop `castsShadow` and the shadow props.
- Fill: `<ViroDirectionalLight color="#FFFFFF" direction={[-0.4, -0.5, -1]} intensity={300} />`.
- `shadowOrthographicPosition` is the content point minus 3 m along the unit light direction: content + (-1.46, 2.43, -0.97) for the floor key, content + (-0.86, 2.30, 1.72) for the wall key.
- Shadow receiver: `<ViroQuad ... arShadowReceiver shadowCastingBitMask={0} />`, lying flat at `rotation={[-90, 0, 0]}` on the floor, or upright just behind wall content.
- No `ViroLightingEnvironment`: the asset pack has no HDRIs, so GLB models (model-viewer, portal, reticle-place, vr-room) are lit by the rig alone.

### Sound
- No audio files: every sound is `ViroSynth` from viro, made in code.
- The kit plays no sound: its controls are silent.
- A scene's own events use one preset each, played in the handler that causes them: "tap" for a minor action such as a reset, "pop" when something is placed or dropped, "success" when something completes or is found, "whoosh" for passing through or moving across space, "error" for a refused action.

### Materials
- The kit's `ViroUI.flat` for every UI piece. The kit registers the card, pill and bar materials; a scene's own `ViroMaterials.createMaterials` holds only its own.
- Constant is otherwise used only for invisible floors and pads (the kit's `viroUIHit`, `ViroUI.hit`: `colorWriteMask: ["None"], writesToDepthBuffer: false`), the portal window and a video.
- Textured surfaces use the kit's `ViroUI.surface(name)`, whose colour, normal and ARM maps are drawn in code, even for a single textured material. `ViroUI.pbr(color, normal, arm)` is only for a project's own texture files. Metal surfaces stop at metalness 0.4, since there is no lighting environment to reflect.
- Untextured lit pieces:
  - Small glossy pieces (balls, orbs, ink, lines): PBR, roughness 0.25 to 0.4, metalness 0.1 (`ViroUI.lit(color, roughness)`).
  - Annotations in the world (a placement ring, a marker frame, a dimension or measuring line) are lit too: PBR #3D8BFF, roughness 0.4, metalness 0.1 (`ViroUI.lit("#3D8BFF")`), never Constant.
  - A plinth is a main surface, so it takes a surface (`ViroUI.surface("marble")`); shader-materials' light plinth is the exception, so its dark labels read.
- A scene's own material names are `<prefix><Thing>`, the prefix short and unique across the folder. `viroUI` is the kit's.

### Layout
- Viro Live's camera sits at the origin looking down -Z. In AR the floor is y = -1; in VR it is y = -1.6.
- Every card is one `ViroNode` centred at x = 0, not rotated, at **z = -2.2**, holding the card polygon, its text and its pills.
- Card height:
  - The status strip of a floor flow is `anchor="top"` at y = 0.41 (its top edge); a wall flow's card (gaze-dwell, image-marker's prompt) is centred at y = 0.25.
  - A card-only scene centres its card at y -0.05.
  - A card above raised content keeps its bottom edge 0.22 to 0.3 m above the content's top, at the content's z.
- The card is never between the content and the camera. Its width fills about 80% of the view at its distance (1.1 m at 2.2 m).
- Floor content sits at z -2.2 to -2.5, under one node. A fixed-floor layout carries this note: `{/* The floor is at y = -1 in AR. To stand it on a detected surface, place this node the way placed-content does. */}`
- Play area: under 1 m wide.
- Justified exceptions:
  - VR cards sit nearer, at about 1.55 m.
  - video-screen's controls sit under the picture.
  - image-marker's card is half scale in marker space.
  - air-paint's card sits at z -1.5 at scale 0.68, on its stand.
  - portal's cards sit at the door (scale 1.25) and inside the meadow (scale 0.85).

### Code conventions
- File order: header `/** Template: ... */` or `/** Sample: ... */` (a template shows one capability and is listed in `TEMPLATES` in reactviro-mcp's `src/tools/examples.ts`; anything else is a sample) (with ` * Copy from list_assets: <ids>` when assets are required), imports, one `createMaterials` for the scene's own materials, animations, module constants, components, default export.
  - Header lines wrap at about 100 characters.
- Imports: `import React, { ... } from "react";`, then one `@reactvision/react-viro` import, one name per line, the kit's names included, sorted case-insensitively with Viro3DObject first.
- Module constants are UPPER_SNAKE, placed after `createMaterials` and the animations:
  - Data tables first.
  - Then the scene's own sizes (`ROW_H`, `CARD_SCALE`). `ViroUI.CARD_W`, `ViroUI.PAD`, `ViroUI.TEXT_W`, `ViroUI.BUTTON_W`, `ViroUI.BUTTON_H`, `ViroUI.BAR_H`, `ViroUI.TEXT_SCALE`, `ViroUI.ORDER`, `ViroUI.textStyle` come from the kit, and positions are typed `Viro3DPoint`.
- Default export: `export default function <PascalName>Template()` or `<PascalName>Sample()`.
- State and handlers:
  - State pairs are `[x, setX]`, with the functional update form for updates that read the old value.
  - Ids come from `useRef(0)` with `next.current++`.
  - Named handlers are `const verb = () => {...}`.
  - Reset remounts physics bodies through a `round` key.
- Comments: sparse full sentences ending in a period, placed above the line, never trailing.
- Code lines stay at 160 characters or less.

### The kit

`components/UI` is the one copy of the shared code: one file per component in `components/`, the colours and the kit's materials in `ViroUITheme.ts`, sizes and draw order in `ViroUIConstants.ts`, and layout, text metrics, icons and the drawn surfaces in `internal/` and `surfaces/`. Changing it changes all of these scenes. reactviro-mcp serves them through `list_examples` and `get_example` from a copy (`npm run vendor:examples` there) and checks each in Viro Live with `npm run test:examples`, which needs `npm run vendor:harness` first to pick up a kit change.
