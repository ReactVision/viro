/**
 * Sample: three procedural materials made only with shaderModifiers, no image files: wood grain on a block,
 * stripes on a sphere and value noise on a cube, side by side on a plinth with a label under each. A card
 * names the one in front; "Next" moves the next one forward on the plinth and "Turn" spins it an eighth of a
 * turn so the light moves across the pattern. The surface modifier sets the colour and a faint specular;
 * the lights shade it (Blinn).
 */
import React, { useState } from "react";
import {
  ViroAnimations,
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroSphere,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

// Each body runs in the surface entry point and writes _surface.diffuse_color from the UV; Blinn lighting shades it.
// No uniforms and no time: the pattern is fixed, and the turn animation moves the light across it.
// Blinn, not PBR: in viro 3.4.0 and earlier, PBR drops the colour a surface modifier sets.
// specular_color is zero unless a body sets it, so each body sets its own and shininess then shapes a visible highlight.
const surface = (body: string, shininess: number) => ({ lightingModel: "Blinn" as const, diffuseColor: "#FFFFFF", shininess, shaderModifiers: { surface: { body } } });
ViroMaterials.createMaterials({
  smPlinth: { lightingModel: "PBR", diffuseColor: "#ECEFF1", roughness: 0.6, metalness: 0 },
  smWood: surface(`
    highp vec2 p = _surface.diffuse_texcoord;
    highp float rings = 0.5 + 0.5 * sin((p.x * 9.0 + 0.6 * sin(p.y * 6.0 + p.x * 4.0)) * 6.2832);
    highp float fibre = 0.5 + 0.5 * sin(p.x * 140.0 + sin(p.y * 18.0) * 3.0);
    highp float t = rings * rings * 0.75 + fibre * 0.25;
    _surface.diffuse_color = vec4(mix(vec3(0.42, 0.24, 0.11), vec3(0.82, 0.60, 0.36), t), 1.0);
    _surface.specular_color = vec3(0.1);
  `, 8),
  smStripes: surface(`
    highp vec2 p = _surface.diffuse_texcoord;
    highp float band = smoothstep(0.2, 0.28, abs(fract(p.y * 6.0 + p.x * 3.0) - 0.5));
    _surface.diffuse_color = vec4(mix(vec3(0.96, 0.93, 0.86), vec3(0.04, 0.45, 0.55), band), 1.0);
    _surface.specular_color = vec3(0.45);
  `, 40),
  smNoise: surface(`
    highp vec2 q = _surface.diffuse_texcoord * vec2(8.0, 8.0);
    highp vec2 i = floor(q);
    highp vec2 f = fract(q);
    f = f * f * (3.0 - 2.0 * f);
    highp vec2 c1 = i + vec2(1.0, 0.0);
    highp vec2 c2 = i + vec2(0.0, 1.0);
    highp vec2 c3 = i + vec2(1.0, 1.0);
    highp vec3 h0 = fract(vec3(i.xyx) * 0.1031);
    h0 += dot(h0, h0.yzx + 33.33);
    highp vec3 h1 = fract(vec3(c1.xyx) * 0.1031);
    h1 += dot(h1, h1.yzx + 33.33);
    highp vec3 h2 = fract(vec3(c2.xyx) * 0.1031);
    h2 += dot(h2, h2.yzx + 33.33);
    highp vec3 h3 = fract(vec3(c3.xyx) * 0.1031);
    h3 += dot(h3, h3.yzx + 33.33);
    highp float a = fract((h0.x + h0.y) * h0.z);
    highp float b = fract((h1.x + h1.y) * h1.z);
    highp float c = fract((h2.x + h2.y) * h2.z);
    highp float d = fract((h3.x + h3.y) * h3.z);
    highp float n = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    _surface.diffuse_color = vec4(mix(vec3(0.16, 0.18, 0.47), vec3(0.95, 0.72, 0.29), n), 1.0);
    _surface.specular_color = vec3(0.25);
  `, 20),
});
// "+=45" turns from wherever the node is, so the node's own rotation prop is never set.
ViroAnimations.registerAnimations({
  smTurn: { properties: { rotateY: "+=45" }, duration: 600, easing: "EaseInEaseOut" },
});

const ITEMS = [
  { name: "Wood grain", detail: "Rings and fibres from sine waves", material: "smWood", x: -0.3 },
  { name: "Stripes", detail: "Bands from fract and smoothstep", material: "smStripes", x: 0 },
  { name: "Value noise", detail: "Hashed cells, smoothly blended", material: "smNoise", x: 0.3 },
];
const PLINTH_H = 0.12;

function Shape({ index, material, run, onDone }: { index: number; material: string; run: boolean; onDone: () => void }) {
  const animation = { name: "smTurn", run, loop: false, onFinish: onDone };
  if (index === 0) {
    return <ViroBox position={[0, 0.15, 0]} width={0.16} height={0.3} length={0.16} materials={[material]} animation={animation} />;
  }
  if (index === 1) {
    return <ViroSphere position={[0, 0.13, 0]} radius={0.13} widthSegmentCount={48} heightSegmentCount={48} materials={[material]} animation={animation} />;
  }
  return <ViroBox position={[0, 0.125, 0]} width={0.25} height={0.25} length={0.25} materials={[material]} animation={animation} />;
}

export default function ShaderMaterialsSample() {
  const [selected, setSelected] = useState(0);
  const [turning, setTurning] = useState<number | null>(null);
  const [turns, setTurns] = useState([0, 0, 0]);
  const turn = () => {
    setTurns((t) => t.map((n, i) => (i === selected ? n + 1 : n)));
    setTurning(selected);
  };
  const item = ITEMS[selected];
  return (
    <ViroARScene>
      <ViroUILightRig shadowsAt={[0, -1, -2.2]} />

      {/* The floor is at y = -1 in AR. To stand it on a detected surface, place this node the way placed-content does. */}
      <ViroNode position={[0, -1, -2.2]}>
        <ViroQuad rotation={[-90, 0, 0]} width={3} height={3} arShadowReceiver shadowCastingBitMask={0} />
        <ViroBox position={[0, PLINTH_H / 2, 0]} width={1} height={PLINTH_H} length={0.4} materials={["smPlinth"]} />
        {ITEMS.map((it, i) => (
          // The selected piece steps forward on the plinth, so its shadow stays joined to its base.
          <ViroNode key={it.name} position={[it.x, PLINTH_H, i === selected ? 0.08 : -0.04]}>
            <Shape index={i} material={it.material} run={turning === i} onDone={() => setTurning(null)} />
          </ViroNode>
        ))}
        {ITEMS.map((it, i) => (
          // The node puts the label on the plinth's front face, 0.2 m in front of its centre.
          <ViroNode key={it.name} position={[0, 0, 0.198]}>
            <ViroUIText text={it.name} x={it.x} y={PLINTH_H / 2} width={0.3} color={i === selected ? "#0B66E4" : "#1C1E21"} bold align="center" />
          </ViroNode>
        ))}
      </ViroNode>

      <ViroUICard position={[0, -0.31, -2.2]} anchor="bottom">
        <ViroUITitle text="Shader materials" />
        <ViroUIText text={`Showing ${item.name}`} />
        <ViroUIText text={item.detail} />
        <ViroUIText text={`Facing ${(turns[selected] * 45) % 360} deg`} />
        <ViroUIRow>
          <ViroUIButton label="Next" width={ViroUI.BUTTON_W} onPress={() => setSelected((s) => (s + 1) % ITEMS.length)} />
          <ViroUIButton label="Turn" width={ViroUI.BUTTON_W} disabled={turning !== null} onPress={turn} />
        </ViroUIRow>
      </ViroUICard>
    </ViroARScene>
  );
}
