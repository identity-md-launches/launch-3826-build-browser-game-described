// The last pass over the picture, after bloom: a vignette that settles the
// bright pipe walls at the edges (and darkens the bottom band a little more,
// where the kit's read-outs sit), a cold storm tint that rises as the flood
// closes in, a touch of colour fringing while the marble surges, and a fine
// moving film grain. The grain and fringing stand still with reduced motion.
//
// Uniforms are set through the typed `GradeUniforms` object this file owns,
// never through a pass's or material's own uniforms record.
import * as THREE from 'three';

// A type alias, not an interface, so it fits three's uniform record without a cast.
export type GradeUniforms = {
  tDiffuse: { value: THREE.Texture | null };
  /** Seconds, for the grain. */
  time: { value: number };
  /** 0 to 1: the flood's closeness, for the cold tint. */
  flood: { value: number };
  /** 0 to 1: colour fringing at the edges (surge). */
  fringe: { value: number };
  /** Grain strength; 0 with reduced motion. */
  grain: { value: number };
};

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float time;
uniform float flood;
uniform float fringe;
uniform float grain;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 c = vUv - 0.5;
  vec2 shift = c * fringe * 0.012;
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 col = base.rgb;
  if (fringe > 0.001) {
    col.r = texture2D(tDiffuse, vUv + shift).r;
    col.b = texture2D(tDiffuse, vUv - shift).b;
  }
  // Vignette, with a little extra weight along the bottom.
  float d = length(c * vec2(1.0, 1.15)) * 1.42;
  float vig = smoothstep(0.55, 1.25, d);
  float bottom = smoothstep(0.28, 0.0, vUv.y);
  col *= 1.0 - 0.55 * vig - 0.32 * bottom;
  // Bright highlights near the edges are pulled down harder, so read-outs stay legible.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, col * (0.6 / max(lum, 0.6)), clamp(vig * 0.9 + bottom * 0.8, 0.0, 1.0) * step(0.6, lum));
  // The storm's cold tint as the flood closes in.
  col = mix(col, col * vec3(0.72, 1.02, 1.18) + vec3(0.0, 0.015, 0.03), flood * 0.6);
  // Film grain.
  float n = hash(vUv * vec2(1931.0, 1171.0) + fract(time * 7.13)) - 0.5;
  col += n * grain * (0.6 + 0.4 * (1.0 - lum));
  gl_FragColor = vec4(max(col, 0.0), base.a);
}
`;

export function makeGrade(): { material: THREE.ShaderMaterial; uniforms: GradeUniforms } {
  const uniforms: GradeUniforms = {
    tDiffuse: { value: null },
    time: { value: 0 },
    flood: { value: 0 },
    fringe: { value: 0 },
    grain: { value: 0.035 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  return { material, uniforms };
}
