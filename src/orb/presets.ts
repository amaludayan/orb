export type OrbState =
  | 'static'
  | 'idle'
  | 'hearing'
  | 'thinking'
  | 'speaking'
  | 'alert';

export type OrbWrapper = 'none' | 'ring' | 'frame' | 'glass';

export type AudioSourceType = 'off' | 'synth' | 'mic' | 'file';

export interface Shdr02Params {
  speed?: number;
  swirl?: number;
  scale?: number;
  zoom?: number;
  warp?: number;
  glow?: number;
  hueShift?: number;
}

export interface Shdr02Volumes {
  input?: number;
  output?: number;
}

export interface OrbStateMeta {
  id: OrbState;
  label: string;
  description: string;
  defaultParams: Required<Pick<Shdr02Params, 'speed' | 'swirl' | 'warp' | 'glow'>>;
  defaultVolumes: Required<Shdr02Volumes>;
  cadenceEnergy: number;
  cadenceBurst: number;
}

export const ORB_STATES: OrbStateMeta[] = [
  {
    id: 'static',
    label: 'Static',
    description: 'Calm, frozen crystalline stillness',
    defaultParams: { speed: 0.04, swirl: 0.02, warp: 0.65, glow: 0.85 },
    defaultVolumes: { input: 0.0, output: 0.0 },
    cadenceEnergy: 0.02,
    cadenceBurst: 0.0,
  },
  {
    id: 'idle',
    label: 'Idle',
    description: 'Gentle resting flow and poise',
    defaultParams: { speed: 0.45, swirl: 0.06, warp: 0.9, glow: 1.0 },
    defaultVolumes: { input: 0.0, output: 0.18 },
    cadenceEnergy: 0.14,
    cadenceBurst: 0.06,
  },
  {
    id: 'hearing',
    label: 'Hearing',
    description: 'Inward listening ripples tuned to input',
    defaultParams: { speed: 0.62, swirl: 0.14, warp: 1.08, glow: 1.15 },
    defaultVolumes: { input: 0.58, output: 0.05 },
    cadenceEnergy: 0.34,
    cadenceBurst: 0.28,
  },
  {
    id: 'thinking',
    label: 'Thinking',
    description: 'Swirling folded vortices in focused motion',
    defaultParams: { speed: 0.78, swirl: 0.26, warp: 1.28, glow: 1.18 },
    defaultVolumes: { input: 0.12, output: 0.42 },
    cadenceEnergy: 0.42,
    cadenceBurst: 0.35,
  },
  {
    id: 'speaking',
    label: 'Speaking',
    description: 'Expressive luminous cadence pulsing outward',
    defaultParams: { speed: 0.96, swirl: 0.12, warp: 1.22, glow: 1.32 },
    defaultVolumes: { input: 0.14, output: 0.8 },
    cadenceEnergy: 0.62,
    cadenceBurst: 0.66,
  },
  {
    id: 'alert',
    label: 'Alert',
    description: 'High-energy rapid harmonic expansion',
    defaultParams: { speed: 1.35, swirl: 0.32, warp: 1.48, glow: 1.45 },
    defaultVolumes: { input: 0.48, output: 0.92 },
    cadenceEnergy: 0.78,
    cadenceBurst: 0.82,
  },
];

export const DEFAULT_STATE_PRESETS: Record<OrbState, Partial<Shdr02Params>> = {
  static: { speed: 0.04, swirl: 0.02, warp: 0.65, glow: 0.85 },
  idle: { speed: 0.45, swirl: 0.06, warp: 0.9, glow: 1.0 },
  hearing: { speed: 0.62, swirl: 0.14, warp: 1.08, glow: 1.15 },
  thinking: { speed: 0.78, swirl: 0.26, warp: 1.28, glow: 1.18 },
  speaking: { speed: 0.96, swirl: 0.12, warp: 1.22, glow: 1.32 },
  alert: { speed: 1.35, swirl: 0.32, warp: 1.48, glow: 1.45 },
};

export const DEFAULT_STATE_VOLUMES: Record<OrbState, Required<Shdr02Volumes>> = {
  static: { input: 0.0, output: 0.0 },
  idle: { input: 0.0, output: 0.18 },
  hearing: { input: 0.58, output: 0.05 },
  thinking: { input: 0.12, output: 0.42 },
  speaking: { input: 0.14, output: 0.8 },
  alert: { input: 0.48, output: 0.92 },
};

export interface OrbKindPreset {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  styleIndex: number; // 0..9 distinct fragment shader algorithm
  colorA: string; // Deep base
  colorB: string; // Mid filament
  colorC: string; // Bright crest
  colorD: string; // Rim / accent glint
  ambientDark: string;
  ambientLight: string;
  defaultScale: number;
  defaultWarp: number;
  swatchGradient: string;
}

export const ORB_KINDS: OrbKindPreset[] = [
  {
    id: 'rocaille',
    name: 'Rocaille',
    shortName: 'Rocaille',
    subtitle: 'Folded stereographic filigree',
    styleIndex: 0,
    colorA: '#0b1026',
    colorB: '#4f46e5',
    colorC: '#38bdf8',
    colorD: '#f9a8d4',
    ambientDark: '#171c3a',
    ambientLight: '#e0e7ff',
    defaultScale: 1.0,
    defaultWarp: 1.0,
    swatchGradient:
      'radial-gradient(circle at 36% 32%, #fde68a 0%, #f9a8d4 24%, #38bdf8 52%, #4f46e5 78%, #0b1026 100%)',
  },
  {
    id: 'aurora-silk',
    name: 'Aurora Silk',
    shortName: 'Aurora',
    subtitle: 'Flowing northern-light folds',
    styleIndex: 1,
    colorA: '#041a24',
    colorB: '#0284c7',
    colorC: '#2dd4bf',
    colorD: '#bae6fd',
    ambientDark: '#0b2633',
    ambientLight: '#d8f5f2',
    defaultScale: 1.05,
    defaultWarp: 1.0,
    swatchGradient:
      'radial-gradient(circle at 34% 30%, #e0f2fe 0%, #2dd4bf 32%, #0ea5e9 64%, #0c4a6e 90%, #041520 100%)',
  },
  {
    id: 'molten-iris',
    name: 'Molten Iris',
    shortName: 'Molten',
    subtitle: 'Incandescent ember caustics',
    styleIndex: 2,
    colorA: '#1c0704',
    colorB: '#dc2626',
    colorC: '#f59e0b',
    colorD: '#fef08a',
    ambientDark: '#2c1108',
    ambientLight: '#ffedd5',
    defaultScale: 1.1,
    defaultWarp: 1.15,
    swatchGradient:
      'radial-gradient(circle at 38% 34%, #fef9c3 0%, #f59e0b 32%, #ea580c 60%, #991b1b 86%, #1c0704 100%)',
  },
  {
    id: 'opal-mist',
    name: 'Opal Mist',
    shortName: 'Opal',
    subtitle: 'Iridescent pearl ribbons',
    styleIndex: 3,
    colorA: '#1b142b',
    colorB: '#a78bfa',
    colorC: '#f9a8d4',
    colorD: '#fde68a',
    ambientDark: '#231b35',
    ambientLight: '#f3e8ff',
    defaultScale: 0.95,
    defaultWarp: 0.92,
    swatchGradient:
      'radial-gradient(circle at 32% 28%, #ffffff 0%, #fde68a 24%, #f9a8d4 52%, #8b5cf6 78%, #1e1633 100%)',
  },
  {
    id: 'jade-current',
    name: 'Jade Current',
    shortName: 'Jade',
    subtitle: 'Fluid emerald caustic rings',
    styleIndex: 4,
    colorA: '#031712',
    colorB: '#0d9488',
    colorC: '#34d399',
    colorD: '#ccfbf1',
    ambientDark: '#0a2720',
    ambientLight: '#d1fae5',
    defaultScale: 1.0,
    defaultWarp: 1.05,
    swatchGradient:
      'radial-gradient(circle at 34% 32%, #ecfdf5 0%, #34d399 34%, #059669 64%, #115e59 88%, #031712 100%)',
  },
  {
    id: 'silver-eclipse',
    name: 'Silver Eclipse',
    shortName: 'Silver',
    subtitle: 'Monochrome liquid mercury',
    styleIndex: 5,
    colorA: '#090a0f',
    colorB: '#475569',
    colorC: '#cbd5e1',
    colorD: '#ffffff',
    ambientDark: '#1b1f27',
    ambientLight: '#e2e8f0',
    defaultScale: 1.0,
    defaultWarp: 0.95,
    swatchGradient:
      'radial-gradient(circle at 34% 30%, #ffffff 0%, #cbd5e1 32%, #64748b 62%, #1e293b 86%, #090a0f 100%)',
  },
  {
    id: 'saffron-vortex',
    name: 'Saffron Vortex',
    shortName: 'Saffron',
    subtitle: 'Logarithmic golden spirals',
    styleIndex: 6,
    colorA: '#1d0d04',
    colorB: '#b45309',
    colorC: '#fb923c',
    colorD: '#fef3c7',
    ambientDark: '#2b1608',
    ambientLight: '#fef3c7',
    defaultScale: 1.05,
    defaultWarp: 1.1,
    swatchGradient:
      'radial-gradient(circle at 34% 30%, #fef9c3 0%, #fbbf24 30%, #ea580c 62%, #78350f 88%, #1d0d04 100%)',
  },
  {
    id: 'cobalt-caustic',
    name: 'Cobalt Caustic',
    shortName: 'Cobalt',
    subtitle: 'Refractive prism interference',
    styleIndex: 7,
    colorA: '#060c24',
    colorB: '#1d4ed8',
    colorC: '#38bdf8',
    colorD: '#e0f2fe',
    ambientDark: '#101b42',
    ambientLight: '#dbeafe',
    defaultScale: 1.15,
    defaultWarp: 1.08,
    swatchGradient:
      'radial-gradient(circle at 32% 30%, #f0f9ff 0%, #38bdf8 34%, #2563eb 66%, #1e1b4b 90%, #060c24 100%)',
  },
  {
    id: 'lotus-bloom',
    name: 'Lotus Bloom',
    shortName: 'Lotus',
    subtitle: 'Concentric harmonic petals',
    styleIndex: 8,
    colorA: '#1d0824',
    colorB: '#a21caf',
    colorC: '#fb7185',
    colorD: '#fed7aa',
    ambientDark: '#2c1130',
    ambientLight: '#fce7f3',
    defaultScale: 1.0,
    defaultWarp: 1.0,
    swatchGradient:
      'radial-gradient(circle at 34% 32%, #ffedd5 0%, #fda4af 30%, #e11d48 56%, #7e22ce 84%, #1d0824 100%)',
  },
  {
    id: 'vermilion-pulse',
    name: 'Vermilion Pulse',
    shortName: 'Vermilion',
    subtitle: 'Magnetic ruby wave arcs',
    styleIndex: 9,
    colorA: '#1a0409',
    colorB: '#9f1239',
    colorC: '#f43f5e',
    colorD: '#fecdd3',
    ambientDark: '#2b0b12',
    ambientLight: '#ffe4e6',
    defaultScale: 1.05,
    defaultWarp: 1.12,
    swatchGradient:
      'radial-gradient(circle at 36% 32%, #ffe4e6 0%, #fb7185 30%, #be123c 62%, #4c0519 88%, #1a0409 100%)',
  },
];
