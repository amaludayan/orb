import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_STATE_PRESETS,
  DEFAULT_STATE_VOLUMES,
  ORB_KINDS,
  type OrbKindPreset,
  type OrbState,
  type OrbWrapper,
  type Shdr02Params,
  type Shdr02Volumes,
} from '../../orb/presets';

export interface Shdr02Props {
  /** Rendered diameter in CSS pixels */
  size?: number;
  /** Active behavioral state driving speed, swirl, warp, glow, and volumes */
  state?: OrbState;
  /** Parameter overrides layered on top of statePresets */
  params?: Shdr02Params;
  /** Per-state parameter presets */
  statePresets?: Partial<Record<OrbState, Partial<Shdr02Params>>>;
  /** Per-state audio/reactivity volume targets */
  stateVolumes?: Partial<Record<OrbState, Shdr02Volumes>>;
  /** Live input/output volume overrides (0..1) */
  volumes?: Shdr02Volumes;
  /** Visual frame around the circular canvas */
  wrapper?: OrbWrapper;
  /** CSS color for wrapper chrome (supports "currentColor") */
  wrapperColor?: string;
  /** Freeze frame playback */
  paused?: boolean;
  /** Pause WebGL rendering while scrolled out of the viewport */
  pauseOffscreen?: boolean;
  /** Maximum device pixel ratio for crisp rendering */
  maxDpr?: number;
  /** Accessible label for assistive technologies */
  ariaLabel?: string;
  /** Select one of the 10 shader orb kinds (0..9) */
  styleIndex?: number;
  /** Enable interactive mouse hover distortion, drag spin, and click pulse */
  interactive?: boolean;
  /** External pulse trigger counter */
  pulseToken?: number;
  /** Optional className on outer wrapper */
  className?: string;
}

const VERTEX_SHADER = /* glsl */ `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Cinema-grade raw WebGL optical orb shader featuring:
// - True 3D raymarched volumetric gyroid turbulence & @XorDev-inspired Rocaille feedback folds
// - Real-time chromatic RGB dispersion along crests and Fresnel limb
// - Soft live atmospheric bloom spilling organically outside the glass dome
// - Studio softbox speculars, deep OLED-contrast negative space, and anti-banding film grain
const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform int uStyle;
uniform float uScale;
uniform float uZoom;
uniform float uSwirl;
uniform float uWarp;
uniform float uGlow;
uniform float uHueShift;
uniform float uInput;
uniform float uOutput;
uniform float uWaveDir;
uniform vec2 uPointer;
uniform float uPointerStrength;
uniform vec2 uOrbit;
uniform float uPulseTime;
uniform float uPulseStrength;
uniform vec2 uPulseOrigin;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uColorD;
uniform float uLightBg; // 0 = dark stage, 1 = light stage

mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Fast smooth 3D trigonometric gyroid turbulence (zero hash cost, insanely organic)
float gyroid(vec3 p) {
  return dot(sin(p), cos(p.yzx));
}

float gyroidFbm(vec3 p, float t) {
  float sum = 0.0;
  float amp = 0.55;
  mat2 r = rot(0.55);
  for (int i = 0; i < 4; i++) {
    p.xz *= r;
    p.xy *= r;
    float g = abs(gyroid(p + vec3(0.0, t * 0.4, 0.0)));
    sum += g * amp;
    p = p * 2.02 + vec3(1.7, -1.2, 0.9);
    amp *= 0.48;
  }
  return sum;
}

vec3 hueRotate(vec3 col, float angle) {
  if (abs(angle) < 0.001) return col;
  const vec3 k = vec3(0.57735, 0.57735, 0.57735);
  float c = cos(angle);
  return col * c + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - c);
}

// Film-grade rich color gradient with deep dark shadows and luminous peaks
vec3 cinemaRamp(float x, vec3 a, vec3 b, vec3 c, vec3 d) {
  x = clamp(x, 0.0, 1.0);
  vec3 col = mix(a * 0.25, b, smoothstep(0.08, 0.48, x));
  col = mix(col, c, smoothstep(0.38, 0.78, x));
  col = mix(col, d, smoothstep(0.68, 0.98, x));
  // Subtle incandescent white-hot crest at very top
  col += vec3(1.0, 0.98, 0.95) * pow(max(0.0, x - 0.84) / 0.16, 2.2) * 0.65;
  return col;
}

// Core Rocaille ornate feedback fold evaluator (single sample, called with tiny RGB dispersion)
vec3 evalRocailleField(vec2 p, float t, float swirl, float warp, float energy) {
  vec2 v = p;
  float glowSum = 0.0;
  float phaseSum = 0.0;
  float ridgePeak = 0.0;
  vec2 shift = vec2(cos(t * 0.31), sin(t * 0.27)) * 0.22;

  for (float i = 1.0; i <= 9.0; i += 1.0) {
    float fi = i;
    v = rot(swirl * 0.22 + 0.07 * sin(t * 0.35 + fi * 0.4)) * v;
    v += (0.58 * warp / fi) * cos(v.yx * fi + vec2(fi * 1.15, t * (0.48 + fi * 0.04)) + shift);
    float d = length(v - sin(vec2(t * 0.55 + fi, t * 0.42 - fi * 0.6)) * 0.45);
    float ribbon = exp(-abs(d - 0.55 - 0.14 * sin(t * 0.8 + fi * 1.3) - energy * 0.14) * 7.8);
    glowSum += ribbon;
    phaseSum += ribbon * (fi / 9.0 + 0.18 * sin(v.x * 1.5 - v.y * 1.5));
    ridgePeak = max(ridgePeak, ribbon);
  }
  return vec3(glowSum, phaseSum, ridgePeak);
}

// Compute 3D volumetric orb interior for the 10 distinct shader kinds
vec3 renderOrbInterior(vec2 c, float r, float z, float t, float energy, float pulseAmt, int styleIdx) {
  vec3 rd = normalize(vec3(c.x, c.y, -z - 0.82));
  vec3 ro = vec3(0.0, 0.0, 2.35);
  vec3 normal = normalize(vec3(c.x, c.y, z));

  // Stereographic dome coordinates compress ornate detail beautifully at the rim
  vec2 dome = c / (z + 0.48);
  dome *= uScale / max(0.35, uZoom);

  // Rotate dome smoothly via drag orbit & living drift
  float rotA = uOrbit.x * 1.6 + t * (0.06 + uSwirl * 0.35);
  dome = rot(rotA) * dome;
  dome += vec2(uOrbit.x, uOrbit.y) * 0.16;

  // Interactive cursor lens attraction
  vec2 ptrOffset = uPointer * 0.62;
  vec2 toPtr = dome - ptrOffset;
  float ptrDist = length(toPtr);
  dome -= toPtr * exp(-ptrDist * 2.2) * 0.28 * uPointerStrength;

  // Expanding click shockwave distortion
  if (uPulseStrength > 0.001) {
    float pd = length(c - uPulseOrigin * 0.65);
    float front = uPulseTime * 1.45;
    float wave = sin((pd - front) * 28.0) * exp(-pow((pd - front) * 4.8, 2.0)) * exp(-uPulseTime * 1.5);
    dome += normalize(c - uPulseOrigin * 0.65 + 0.0001) * wave * 0.18 * uPulseStrength;
  }

  // Soft audio radial breath
  float breath = (uOutput * 0.065 + uInput * 0.045) * sin(r * 6.0 - t * 3.0 * uWaveDir);
  dome *= 1.0 - breath;

  vec3 col = vec3(0.0);

  if (styleIdx == 0) {
    // 0. ROCAILLE: Deep obsidian jewel with 9-step silky folded scrollwork & chromatic RGB split
    float disp = 0.022 + 0.026 * energy + 0.018 * r;
    vec2 dir = normalize(dome + 0.0001);
    vec3 fR = evalRocailleField(dome + dir * disp, t, uSwirl, uWarp, energy);
    vec3 fG = evalRocailleField(dome, t, uSwirl, uWarp, energy);
    vec3 fB = evalRocailleField(dome - dir * disp, t, uSwirl, uWarp, energy);

    float lum = (fG.x * 0.26);
    float phase = clamp(fG.y / max(0.001, fG.x), 0.0, 1.0);
    vec3 baseCol = cinemaRamp(phase * 0.72 + lum * 0.45, uColorA, uColorB, uColorC, uColorD);

    // Chromatic rim aberration across folded crests
    vec3 dispCol = vec3(
      pow(fR.x * 0.25, 1.25),
      pow(fG.x * 0.25, 1.25),
      pow(fB.x * 0.25, 1.25)
    );
    col = uColorA * 0.12 + baseCol * (lum * 1.08 + fG.z * 0.48);
    col += mix(uColorB, uColorD, phase) * dispCol * 0.58;
    // Deep sapphire vignette core occlusion for 3D glass depth
    col *= mix(0.65, 1.22, smoothstep(0.0, 0.92, lum + fG.z));
  } else if (styleIdx == 1) {
    // 1. AURORA SILK: True 3D volumetric raymarched northern-light curtains
    float accLum = 0.0;
    vec3 accCol = vec3(0.0);
    vec3 curP = ro + rd * 1.1;
    mat2 spin = rot(uOrbit.x * 1.4 + t * 0.16);
    mat2 tilt = rot(uOrbit.y * 0.9 + 0.3);
    for (int i = 0; i < 16; i++) {
      float fi = float(i) / 16.0;
      float s = 1.0 + fi * 1.85;
      vec3 q = curP + rd * (fi * 1.45);
      q.xz *= spin;
      q.yz *= tilt;
      float wave = sin(q.x * 2.4 + t * 0.55 + gyroid(q * 1.35 + vec3(0.0, t * 0.28, 0.0)) * (1.25 * uWarp));
      float curtain = exp(-abs(wave) * 4.2) * (1.0 - smoothstep(0.2, 1.35, length(q.xy)));
      float vFade = smoothstep(-1.1, 0.9, q.y + 0.15 * sin(q.x * 2.0 + t));
      float d = curtain * vFade * (0.14 + energy * 0.08);
      vec3 bandCol = cinemaRamp(fi * 0.78 + 0.25 * sin(q.x * 1.8 - t * 0.5), uColorA, uColorB, uColorC, uColorD);
      accCol += bandCol * d * (1.0 - accLum * 0.55);
      accLum += d * 0.65;
      // Add subtle flowing silk thread
      float thread = exp(-abs(q.y + sin(q.x * 3.0 + t * 0.8 + fi * 2.0) * 0.45) * 9.0) * 0.04;
      accCol += uColorD * thread / s;
    }
    col = uColorA * 0.14 + accCol * 2.45;
  } else if (styleIdx == 2) {
    // 2. SOLAR CORONA: 3D raymarched boiling star plasma with magnetic eruptions
    vec3 accCol = vec3(0.0);
    mat2 spin = rot(uOrbit.x * 1.4 + t * 0.22);
    for (int i = 0; i < 14; i++) {
      float fi = float(i) / 14.0;
      vec3 q = ro + rd * (1.15 + fi * 1.25);
      q.xz *= spin;
      q.y += t * 0.18;
      float f = gyroidFbm(q * (1.65 + uSwirl * 0.6), t * 0.95 * uWarp);
      float shell = 1.0 - smoothstep(0.0, 0.95, abs(length(q) - 0.78 - f * 0.26));
      float heat = clamp(1.0 - f * 0.78 + (1.0 - fi) * 0.25 + energy * 0.25, 0.0, 1.0);
      vec3 plasma = cinemaRamp(pow(heat, 1.55), uColorA, uColorB, uColorC, uColorD);
      accCol += plasma * shell * 0.19;
    }
    // Blazing solar limb & incandescent core flare
    float core = exp(-r * 2.4) * (0.45 + energy * 0.45);
    col = uColorA * 0.1 + accCol * 1.65 + mix(uColorC, uColorD, 0.7) * core;
  } else if (styleIdx == 3) {
    // 3. OPAL LIQUID: Smooth iridescent liquid pearl with animated 3D surface normals
    vec3 sp = vec3(c.x, c.y, z);
    sp.xz *= rot(uOrbit.x * 1.5 + t * 0.22);
    sp.yz *= rot(uOrbit.y * 1.1 + t * 0.14);
    float eps = 0.045;
    float h0 = gyroidFbm(sp * (2.1 * uScale), t * 0.75 * uWarp);
    float hx = gyroidFbm((sp + vec3(eps, 0.0, 0.0)) * (2.1 * uScale), t * 0.75 * uWarp);
    float hy = gyroidFbm((sp + vec3(0.0, eps, 0.0)) * (2.1 * uScale), t * 0.75 * uWarp);
    vec3 pn = normalize(normal + vec3(h0 - hx, h0 - hy, 0.0) * (3.6 + energy * 1.8));
    vec3 refl = reflect(-vec3(0.0, 0.0, 1.0), pn);
    float film = dot(pn, normalize(vec3(0.4, 0.7, 0.9))) * 0.65 + h0 * 0.55 + t * 0.08;
    // True thin-film iridescent rainbow shifted through Opal palette
    vec3 iri = 0.54 + 0.46 * cos(6.28318 * (film + vec3(0.0, 0.31, 0.64)));
    vec3 base = cinemaRamp(clamp(h0 * 0.62 + 0.28, 0.0, 1.0), uColorA, uColorB, uColorC, uColorD);
    float softSpec = pow(max(0.0, dot(refl, normalize(vec3(-0.6, 0.8, 0.7)))), 18.0);
    float rimSpec = pow(clamp(1.0 - dot(pn, vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 2.5);
    col = mix(base, iri * (0.75 + 0.25 * uColorC), 0.58) * (0.72 + energy * 0.28);
    col += mix(uColorD, vec3(1.0), 0.6) * (softSpec * 0.85 + rimSpec * 0.45);
  } else if (styleIdx == 4) {
    // 4. ABYSSAL JADE: Bioluminescent deep-sea rings suspended in volumetric glass
    vec3 accCol = vec3(0.0);
    mat2 spin = rot(uOrbit.x * 1.3 + t * 0.18);
    for (int i = 0; i < 14; i++) {
      float fi = float(i) / 14.0;
      vec3 q = ro + rd * (1.2 + fi * 1.45);
      q.xz *= spin;
      float warp = gyroid(q * 2.1 + vec3(t * 0.25, -t * 0.3, 0.0)) * 0.45 * uWarp;
      float rings = sin((length(q) * 11.0 + warp * 4.5) - t * (2.2 + energy * 1.8) * uWaveDir);
      float band = pow(max(0.0, rings), 6.0);
      float maskS = exp(-length(q) * 1.15);
      vec3 tint = cinemaRamp(fi * 0.55 + band * 0.5, uColorA, uColorB, uColorC, uColorD);
      accCol += tint * band * maskS * (0.28 + uInput * 0.22);
    }
    col = uColorA * 0.16 + accCol * 1.85 + uColorB * exp(-r * 2.2) * 0.32;
  } else if (styleIdx == 5) {
    // 5. ECLIPSE CHROME: Dramatic Interstellar-inspired accretion halo around obsidian core
    float tiltA = 0.28 + uOrbit.y * 0.55;
    vec2 p = rot(uOrbit.x * 1.1 - 0.18) * c;
    // Warped disk arc
    float ang = atan(p.y, p.x);
    float dDisk = length(vec2(p.x, p.y / max(0.18, abs(cos(tiltA)) * 0.42)));
    float n = gyroid(vec3(p * 4.0, t * 0.65)) * 0.06 * uWarp;
    float swirlArc = sin(ang * 5.0 - dDisk * 14.0 + t * 2.2) * 0.5 + 0.5;
    float diskGlow = exp(-pow((dDisk - 0.68 + n) * 9.5, 2.0)) * (0.65 + 0.75 * swirlArc);
    float photonRing = exp(-pow((r - 0.49 - energy * 0.05) * 24.0, 2.0)) * 1.35;
    // Subtle relativistic swirl wrapping behind upper & lower poles
    float haloWarp = exp(-pow((r - 0.58 - 0.04 * sin(ang * 2.0 + t * 0.9)) * 7.5, 2.0)) * (0.35 + 0.65 * abs(sin(ang)));
    // Dark void shadow core
    float blackHole = smoothstep(0.45, 0.51, r);
    vec3 silver = mix(uColorB, uColorC, 0.55 + 0.45 * swirlArc);
    vec3 plasma = mix(silver, uColorD, smoothstep(0.45, 1.0, diskGlow + photonRing));
    col = uColorA * 0.12 + (plasma * (diskGlow * 1.15 + haloWarp * 0.85) * blackHole) + uColorD * photonRing;
  } else if (styleIdx == 6) {
    // 6. AMBER VORTEX: Hypnotic golden logarithmic nebula spiral plunging into glowing heart
    float ang = atan(dome.y, dome.x);
    float rad = length(dome);
    vec3 accCol = vec3(0.0);
    for (float i = 0.0; i < 6.0; i += 1.0) {
      float armCount = 3.0;
      float spiral = ang * armCount + log(rad + 0.16) * (4.8 + i * 0.42) * uWarp - t * (1.25 + i * 0.08);
      float turb = gyroid(vec3(dome * (1.8 + i * 0.25), t * 0.4 + i)) * 0.65;
      float lane = pow(0.5 + 0.5 * cos(spiral + turb), 5.0);
      vec3 tint = cinemaRamp(i * 0.15 + lane * 0.62 + exp(-rad * 2.0) * 0.35, uColorA, uColorB, uColorC, uColorD);
      accCol += tint * lane * (0.34 + energy * 0.18);
    }
    float singularity = exp(-rad * 3.4) * (0.95 + energy * 0.65);
    col = uColorA * 0.1 + accCol * 1.2 + mix(uColorC, uColorD, 0.8) * singularity;
  } else if (styleIdx == 7) {
    // 7. PRISM CAUSTIC: Interlocking razor-sharp diamond water-light caustics with RGB split
    vec3 accCol = vec3(0.0);
    vec2 p = dome * 1.65;
    float disp = 0.025 + energy * 0.02;
    for (float ch = 0.0; ch < 3.0; ch += 1.0) {
      vec2 v = p * (1.0 + (ch - 1.0) * disp);
      float web = 0.0;
      for (float i = 1.0; i <= 5.0; i += 1.0) {
        v = rot(0.62 + uSwirl * 0.25) * v;
        vec2 q = v + (0.48 * uWarp) * vec2(sin(v.y * 1.8 + t * 0.68 + i), cos(v.x * 1.8 - t * 0.55 + i));
        float d = abs(sin(q.x * 2.15) * cos(q.y * 2.15));
        web += 0.038 / (d + 0.042);
      }
      if (ch < 0.5) accCol.r += web;
      else if (ch < 1.5) accCol.g += web;
      else accCol.b += web;
    }
    accCol *= 0.18;
    float lum = (accCol.r + accCol.g + accCol.b) * 0.333;
    vec3 tint = cinemaRamp(clamp(lum * 0.85, 0.0, 1.0), uColorA, uColorB, uColorC, uColorD);
    col = uColorA * 0.14 + tint * lum * 1.5 + accCol * mix(uColorB, uColorD, 0.55) * 0.55;
  } else if (styleIdx == 8) {
    // 8. SAKURA NEBULA: Lush volumetric rose/coral/plum layered silk petals
    float ang = atan(dome.y, dome.x);
    float rad = length(dome);
    vec3 accCol = vec3(0.0);
    for (float k = 0.0; k < 7.0; k += 1.0) {
      float dir = mod(k, 2.0) == 0.0 ? 1.0 : -1.0;
      float petals = 5.0 + mod(k, 2.0);
      float drift = t * (0.48 - k * 0.035) * dir;
      float shape = 0.26 + k * 0.115 + 0.17 * uWarp * sin(ang * petals + drift + sin(rad * 4.0 - t * 0.5));
      shape += 0.05 * energy * sin(t * 2.4 + k);
      float body = (1.0 - smoothstep(shape - 0.18, shape + 0.06, rad)) * 0.22;
      float rim = exp(-abs(rad - shape) * 14.0) * 0.68;
      vec3 tint = cinemaRamp(k * 0.14 + rim * 0.38, uColorA, uColorB, uColorC, uColorD);
      accCol += tint * (body + rim * 0.62);
    }
    col = uColorA * 0.18 + accCol * 0.95 + uColorD * exp(-rad * 3.8) * 0.55;
  } else {
    // 9. CRIMSON PULSAR: Whipping magnetic dipole plasma arcs across a dark obsidian sphere
    vec3 accCol = vec3(0.0);
    vec2 p = dome * 1.25;
    for (float i = 0.0; i < 7.0; i += 1.0) {
      float fi = i + 1.0;
      vec2 v = rot(i * 0.44 + t * (0.14 + fi * 0.02) + uSwirl * 0.6) * p;
      float amp = (0.34 * uWarp + 0.18 * energy) * sin(t * (1.2 + fi * 0.15) + fi);
      float arc = abs(v.y - sin(v.x * (1.8 + fi * 0.28) + t * 1.45 * uWaveDir) * amp);
      float beam = exp(-arc * 12.0) * (1.0 - smoothstep(0.2, 1.65, abs(v.x)));
      float coreHot = exp(-arc * 32.0);
      vec3 tint = cinemaRamp(i * 0.14 + coreHot * 0.55, uColorA, uColorB, uColorC, uColorD);
      accCol += tint * (beam * 0.55 + coreHot * 0.48);
    }
    col = uColorA * 0.14 + accCol * 1.15 + uColorC * exp(-r * 2.5) * (0.35 + energy * 0.35);
  }

  // Click shockwave caustic sheen
  if (uPulseStrength > 0.001) {
    float pd = length(c - uPulseOrigin * 0.65);
    float front = uPulseTime * 1.45;
    float pGlow = exp(-pow((pd - front) * 10.0, 2.0)) * exp(-uPulseTime * 1.65) * uPulseStrength;
    col += mix(uColorD, vec3(1.0), 0.6) * pGlow * 0.95;
  }

  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uResolution.xy) * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  uv.x *= aspect;

  // Give generous margin around the glass orb so REAL live shader bloom spills outside the circle!
  float orbRadius = 0.78;
  vec2 c = uv / orbRadius;
  float r = length(c);

  float energy = clamp(uOutput * 0.78 + uInput * 0.62, 0.0, 1.5);
  float aa = max(0.012, 2.2 / min(uResolution.x, uResolution.y) / orbRadius);
  float sphereMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);

  // Subtle living outer atmospheric bloom matching the exact swirling angle & palette
  float ang = atan(c.y, c.x);
  float bloomFalloff = exp(-max(0.0, r - 0.96) * (4.2 - energy * 0.9));
  float bloomSwirl = 0.62 + 0.38 * sin(ang * 3.0 + uTime * 0.75 + uOrbit.x * 2.0);
  vec3 bloomColor = mix(uColorB, uColorC, 0.45 + 0.55 * sin(ang * 2.0 - uTime * 0.5));
  bloomColor = mix(bloomColor, uColorD, (1.0 - smoothstep(0.95, 1.04, r)) * 0.45);
  float bloomStrength = bloomFalloff * (0.28 + energy * 0.22) * uGlow * bloomSwirl;
  if (uLightBg > 0.5) {
    bloomStrength *= 0.32; // Keep light gallery backdrop super refined and clean
  }

  // Acoustic outer ripple ring when speaking/hearing/alert
  float outerWave = 0.0;
  if (r > 0.99 && r < 1.32 && (uInput + uOutput) > 0.08) {
    float wavePhase = sin((r - 1.0) * 28.0 - uTime * 3.8 * uWaveDir);
    outerWave = pow(max(0.0, wavePhase), 5.0) * exp(-(r - 1.0) * 8.5) * (uInput * 0.28 + uOutput * 0.32) * (1.0 - uLightBg * 0.55);
  }

  vec3 col = bloomColor * (bloomStrength + outerWave);
  float alpha = clamp(bloomStrength * 1.15 + outerWave * 1.4, 0.0, 1.0);

  if (sphereMask > 0.001) {
    float rc = min(r, 0.9999);
    float z = sqrt(max(0.0, 1.0 - rc * rc));
    vec3 N = normalize(vec3(c.x, c.y, z));
    vec3 V = vec3(0.0, 0.0, 1.0);

    vec3 interior = renderOrbInterior(c, rc, z, uTime, energy, uPulseStrength, uStyle);

    // Acoustic listening / speaking inner iris rings
    if (abs(uWaveDir) > 0.05) {
      float iris = pow(max(0.0, sin(rc * 15.0 - uTime * 3.4 * uWaveDir)), 7.0);
      interior += mix(uColorC, uColorD, 0.5) * iris * (uInput * 0.36 + uOutput * 0.24) * smoothstep(0.18, 0.95, rc);
    }

    // Optical Fresnel glass rim with chromatic dispersion
    float fresnel = pow(clamp(1.0 - z, 0.0, 1.0), 2.75);
    vec3 rimCol = mix(uColorC, uColorD, 0.5 + 0.5 * sin(ang * 2.0 + uTime * 0.6));
    interior += rimCol * fresnel * (0.68 + energy * 0.55) * uGlow;

    // Razor-crisp optical lens edge highlight (top-left studio key softbox)
    vec3 keyL = normalize(vec3(-0.55, 0.72, 0.78));
    float specSharp = pow(max(0.0, dot(N, normalize(keyL + V))), 48.0);
    float specBroad = pow(max(0.0, dot(N, normalize(keyL + V))), 9.0);
    // Secondary cool bounce rim from lower right
    vec3 rimL = normalize(vec3(0.65, -0.58, 0.48));
    float backRim = pow(max(0.0, dot(N, rimL)), 3.2) * fresnel;

    interior += mix(vec3(1.0), uColorD, 0.25) * (specSharp * 0.65 + specBroad * 0.14);
    interior += mix(uColorB, uColorC, 0.6) * backRim * 0.55;

    // Spherical volumetric limb grounding
    float limbShade = mix(0.76, 1.08, smoothstep(-0.75, 0.85, dot(N, keyL)));
    interior *= limbShade * (0.94 + uGlow * 0.18 + energy * 0.2);

    // Optional hue shift
    interior = hueRotate(interior, uHueShift);

    // Velvety filmic ACES tone mapping
    interior = (interior * (2.48 * interior + 0.03)) / (interior * (2.40 * interior + 0.59) + 0.14);
    interior = pow(clamp(interior, 0.0, 1.0), vec3(0.96)); // Slight cinema gamma lift

    col = mix(col, interior, sphereMask);
    alpha = max(alpha, sphereMask);
  }

  // Ultra-subtle film dither to eliminate 8-bit gradient banding on dark blooms
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.006;
  col = clamp(col + dither, 0.0, 1.0);

  gl_FragColor = vec4(col, alpha);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.5, 0.5, 0.5];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create WebGL shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(info || 'Shader compilation failed.');
  }
  return shader;
}

export function Shdr02({
  size = 320,
  state = 'speaking',
  params,
  statePresets,
  stateVolumes,
  volumes,
  wrapper = 'ring',
  wrapperColor = 'currentColor',
  paused = false,
  pauseOffscreen = true,
  maxDpr = 1.5,
  ariaLabel = 'Assistant status',
  styleIndex = 0,
  interactive = true,
  pulseToken = 0,
  className = '',
}: Shdr02Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const activeKind: OrbKindPreset =
    ORB_KINDS[Math.max(0, Math.min(ORB_KINDS.length - 1, styleIndex))] ?? ORB_KINDS[0];

  // Larger internal canvas lets real WebGL atmospheric bloom spill smoothly outside the crisp glass rim
  const canvasCssSize = Math.round(size * 1.28);

  const propsRef = useRef({
    state,
    params,
    statePresets,
    stateVolumes,
    volumes,
    paused,
    maxDpr,
    styleIndex: activeKind.styleIndex,
    kind: activeKind,
    interactive,
    isVisible,
  });
  propsRef.current = {
    state,
    params,
    statePresets,
    stateVolumes,
    volumes,
    paused,
    maxDpr,
    styleIndex: activeKind.styleIndex,
    kind: activeKind,
    interactive,
    isVisible,
  };

  const pulseTriggerRef = useRef<((ox?: number, oy?: number) => void) | null>(null);

  useEffect(() => {
    if (pulseToken > 0) {
      pulseTriggerRef.current?.(0, 0);
    }
  }, [pulseToken]);

  useEffect(() => {
    if (!pauseOffscreen || !rootRef.current || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, [pauseOffscreen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, maxDpr));
    const px = Math.max(1, Math.round(canvasCssSize * dpr));
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
  }, [canvasCssSize, maxDpr]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    let program: WebGLProgram;
    let vs: WebGLShader;
    let fs: WebGLShader;
    try {
      vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram()!;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program link failed.');
      }
    } catch {
      setFallback(true);
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const locs = {
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uStyle: gl.getUniformLocation(program, 'uStyle'),
      uScale: gl.getUniformLocation(program, 'uScale'),
      uZoom: gl.getUniformLocation(program, 'uZoom'),
      uSwirl: gl.getUniformLocation(program, 'uSwirl'),
      uWarp: gl.getUniformLocation(program, 'uWarp'),
      uGlow: gl.getUniformLocation(program, 'uGlow'),
      uHueShift: gl.getUniformLocation(program, 'uHueShift'),
      uInput: gl.getUniformLocation(program, 'uInput'),
      uOutput: gl.getUniformLocation(program, 'uOutput'),
      uWaveDir: gl.getUniformLocation(program, 'uWaveDir'),
      uPointer: gl.getUniformLocation(program, 'uPointer'),
      uPointerStrength: gl.getUniformLocation(program, 'uPointerStrength'),
      uOrbit: gl.getUniformLocation(program, 'uOrbit'),
      uPulseTime: gl.getUniformLocation(program, 'uPulseTime'),
      uPulseStrength: gl.getUniformLocation(program, 'uPulseStrength'),
      uPulseOrigin: gl.getUniformLocation(program, 'uPulseOrigin'),
      uColorA: gl.getUniformLocation(program, 'uColorA'),
      uColorB: gl.getUniformLocation(program, 'uColorB'),
      uColorC: gl.getUniformLocation(program, 'uColorC'),
      uColorD: gl.getUniformLocation(program, 'uColorD'),
      uLightBg: gl.getUniformLocation(program, 'uLightBg'),
    };

    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const onContextRestored = () => {
      setFallback(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    let pointerX = 0;
    let pointerY = 0;
    let targetPtrX = 0;
    let targetPtrY = 0;
    let ptrStrength = 0;
    let targetPtrStrength = 0;

    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let orbitX = 0;
    let orbitY = 0;
    let targetOrbitX = 0;
    let targetOrbitY = 0;
    let velX = 0;
    let velY = 0;

    let pulseTime = 10;
    let pulseStrength = 0;
    let pulseOriginX = 0;
    let pulseOriginY = 0;

    pulseTriggerRef.current = (ox = 0, oy = 0) => {
      pulseOriginX = ox;
      pulseOriginY = oy;
      pulseTime = 0;
      pulseStrength = 1.0;
    };

    const getLocalCoords = (e: PointerEvent): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      return [nx, ny];
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      const [nx, ny] = getLocalCoords(e);
      targetPtrX = Math.max(-1.2, Math.min(1.2, nx));
      targetPtrY = Math.max(-1.2, Math.min(1.2, ny));
      const dist = Math.hypot(nx, ny);
      targetPtrStrength = dist < 1.25 ? Math.max(0, 1.0 - Math.max(0, dist - 0.5) * 0.9) : 0.0;

      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = dx * 0.011;
      velY = -dy * 0.011;
      targetOrbitX += velX;
      targetOrbitY = Math.max(-1.5, Math.min(1.5, targetOrbitY + velY));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging && !moved && propsRef.current.interactive) {
        const [nx, ny] = getLocalCoords(e);
        pulseTriggerRef.current?.(nx, ny);
      }
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    const onPointerLeave = () => {
      targetPtrStrength = 0;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const initKind = propsRef.current.kind;
    let curColorA = hexToRgb(initKind.colorA);
    let curColorB = hexToRgb(initKind.colorB);
    let curColorC = hexToRgb(initKind.colorC);
    let curColorD = hexToRgb(initKind.colorD);

    let curSpeed = 0.7;
    let curSwirl = 0.1;
    let curScale = initKind.defaultScale;
    let curZoom = 1.0;
    let curWarp = initKind.defaultWarp;
    let curGlow = 1.05;
    let curHueShift = 0.0;
    let curInput = 0.0;
    let curOutput = 0.5;
    let curWaveDir = 1.0;
    let curLightBg = 0.0;
    let shaderTime = 0;
    let clockTime = 0;

    let lastFrame = performance.now();
    let frameId = 0;
    let timerId = 0;
    let disposed = false;

    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastFrame) / 1000, 0.06);
      lastFrame = now;
      clockTime += dt;

      const p = propsRef.current;
      const shouldRender = p.isVisible;
      const isLight = !document.documentElement.classList.contains('dark');

      const preset = {
        ...DEFAULT_STATE_PRESETS[p.state],
        ...(p.statePresets?.[p.state] ?? {}),
        ...(p.params ?? {}),
      };
      const volTarget = {
        ...DEFAULT_STATE_VOLUMES[p.state],
        ...(p.stateVolumes?.[p.state] ?? {}),
        ...(p.volumes ?? {}),
      };

      // Add silky organic speech/listening cadence modulation so static-input states breathe cinematically
      const speechMod =
        p.state === 'speaking'
          ? 0.78 + 0.34 * Math.sin(clockTime * 3.1) * Math.sin(clockTime * 1.45 + 0.7)
          : p.state === 'hearing'
          ? 0.8 + 0.28 * Math.sin(clockTime * 2.4)
          : p.state === 'alert'
          ? 0.72 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(clockTime * 6.0), 2.0)
          : p.state === 'thinking'
          ? 0.85 + 0.22 * Math.sin(clockTime * 2.8)
          : 1.0;

      const targetWaveDir = p.state === 'hearing' ? -1.0 : p.state === 'static' ? 0.0 : 1.0;
      const targetSpeed = (preset.speed ?? 0.5) * (prefersReducedMotion ? 0.22 : 1.0);
      const targetSwirl = preset.swirl ?? 0.08;
      const targetScale = preset.scale ?? p.kind.defaultScale;
      const targetZoom = preset.zoom ?? 1.0;
      const targetWarp = (preset.warp ?? p.kind.defaultWarp) * p.kind.defaultWarp;
      const targetGlow = preset.glow ?? 1.05;
      const targetHueShift = preset.hueShift ?? 0.0;
      const targetInput = Math.max(0, Math.min(1.5, (volTarget.input ?? 0) * speechMod));
      const targetOutput = Math.max(0, Math.min(1.5, (volTarget.output ?? 0) * speechMod));

      const damp = 1 - Math.exp(-dt * 4.8);
      const fastDamp = 1 - Math.exp(-dt * 10.5);

      curSpeed += (targetSpeed - curSpeed) * damp;
      curSwirl += (targetSwirl - curSwirl) * damp;
      curScale += (targetScale - curScale) * damp;
      curZoom += (targetZoom - curZoom) * damp;
      curWarp += (targetWarp - curWarp) * damp;
      curGlow += (targetGlow - curGlow) * damp;
      curHueShift += (targetHueShift - curHueShift) * damp;
      curWaveDir += (targetWaveDir - curWaveDir) * damp;
      curInput += (targetInput - curInput) * fastDamp;
      curOutput += (targetOutput - curOutput) * fastDamp;
      curLightBg += ((isLight ? 1.0 : 0.0) - curLightBg) * damp;

      const tA = hexToRgb(p.kind.colorA);
      const tB = hexToRgb(p.kind.colorB);
      const tC = hexToRgb(p.kind.colorC);
      const tD = hexToRgb(p.kind.colorD);
      for (let i = 0; i < 3; i++) {
        curColorA[i] += (tA[i] - curColorA[i]) * damp;
        curColorB[i] += (tB[i] - curColorB[i]) * damp;
        curColorC[i] += (tC[i] - curColorC[i]) * damp;
        curColorD[i] += (tD[i] - curColorD[i]) * damp;
      }

      pointerX += (targetPtrX - pointerX) * fastDamp;
      pointerY += (targetPtrY - pointerY) * fastDamp;
      ptrStrength += (targetPtrStrength - ptrStrength) * damp;

      if (!dragging) {
        targetOrbitX += velX;
        targetOrbitY = Math.max(-1.5, Math.min(1.5, targetOrbitY + velY));
        velX *= Math.exp(-dt * 4.2);
        velY *= Math.exp(-dt * 4.2);
      }
      orbitX += (targetOrbitX - orbitX) * fastDamp;
      orbitY += (targetOrbitY - orbitY) * fastDamp;

      if (!p.paused) {
        shaderTime += dt * (curSpeed * (1.0 + curOutput * 0.42 + curInput * 0.28));
      }

      if (pulseStrength > 0.001) {
        pulseTime += dt;
        if (pulseTime > 3.0) pulseStrength = 0;
      }

      if (shouldRender && canvas.width > 0 && canvas.height > 0) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform2f(locs.uResolution, canvas.width, canvas.height);
        gl.uniform1f(locs.uTime, shaderTime);
        gl.uniform1i(locs.uStyle, p.styleIndex);
        gl.uniform1f(locs.uScale, curScale);
        gl.uniform1f(locs.uZoom, curZoom);
        gl.uniform1f(locs.uSwirl, curSwirl);
        gl.uniform1f(locs.uWarp, curWarp);
        gl.uniform1f(locs.uGlow, curGlow);
        gl.uniform1f(locs.uHueShift, curHueShift);
        gl.uniform1f(locs.uInput, curInput);
        gl.uniform1f(locs.uOutput, curOutput);
        gl.uniform1f(locs.uWaveDir, curWaveDir);
        gl.uniform2f(locs.uPointer, pointerX, pointerY);
        gl.uniform1f(locs.uPointerStrength, ptrStrength);
        gl.uniform2f(locs.uOrbit, orbitX, orbitY);
        gl.uniform1f(locs.uPulseTime, pulseTime);
        gl.uniform1f(locs.uPulseStrength, pulseStrength);
        gl.uniform2f(locs.uPulseOrigin, pulseOriginX, pulseOriginY);
        gl.uniform3f(locs.uColorA, curColorA[0], curColorA[1], curColorA[2]);
        gl.uniform3f(locs.uColorB, curColorB[0], curColorB[1], curColorB[2]);
        gl.uniform3f(locs.uColorC, curColorC[0], curColorC[1], curColorC[2]);
        gl.uniform3f(locs.uColorD, curColorD[0], curColorD[1], curColorD[2]);
        gl.uniform1f(locs.uLightBg, curLightBg);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      if (isSoftwareGl) {
        timerId = window.setTimeout(tick, 64);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const ringPadding =
    wrapper === 'ring'
      ? Math.max(10, Math.round(size * 0.055))
      : wrapper === 'frame'
      ? Math.max(14, Math.round(size * 0.075))
      : wrapper === 'glass'
      ? Math.max(12, Math.round(size * 0.064))
      : 0;
  const outerSize = size + ringPadding * 2;

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{
        width: outerSize,
        height: outerSize,
        color: wrapperColor,
      }}
    >
      {/* Wrapper chrome */}
      {wrapper === 'ring' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            border: '1px solid currentColor',
            opacity: 0.22,
          }}
        />
      )}

      {wrapper === 'frame' && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              border: '1px solid currentColor',
              opacity: 0.24,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute rounded-full pointer-events-none"
            style={{
              inset: 6,
              border: '1px solid currentColor',
              opacity: 0.1,
            }}
          />
        </>
      )}

      {wrapper === 'glass' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            border: '1px solid currentColor',
            opacity: 0.22,
            background:
              'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.02) 48%, rgba(0,0,0,0.22) 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 22px 60px rgba(0,0,0,0.35)',
          }}
        />
      )}

      {fallback ? (
        <div
          className="relative rounded-full"
          style={{
            width: size,
            height: size,
            background: activeKind.swatchGradient,
            boxShadow: `0 0 80px ${activeKind.colorC}55`,
          }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          className={`absolute pointer-events-auto rounded-full ${
            interactive ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
          style={{
            width: canvasCssSize,
            height: canvasCssSize,
          }}
        />
      )}
    </div>
  );
}
