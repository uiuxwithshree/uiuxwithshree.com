import { sunAt } from './sun.ts';

/** One look of the scene. Colours are sRGB hex; everything else is 0 to 1 unless noted. */
interface Key {
  alt: number;
  /** Sky at the top, 38%, 76% of the way down, and at the horizon. */
  sky: [string, string, string, string];
  sun: string; ambient: string;
  sat: number;
  /** How raking the light is: 0 overhead, 1 along the ground. */
  low: number;
  rim: number;
  mist: number; dew: number; night: number;
  cloudLit: string; cloudShade: string; cloud: number;
  wind: number;
}

// Text sits in the top 76% of the sky. Each evening and night sky keeps that part dark enough for
// warm white, and each day sky keeps it light enough for ink; the amber stays below the text.
const NIGHT: Omit<Key, 'alt'> = {
  sky: ['#0A1230', '#101C42', '#192B55', '#27406B'], sun: '#5C7FA8', ambient: '#2A4866', sat: 0.42, low: 0.35, rim: 0.10,
  mist: 0.10, dew: 0, night: 1, cloudLit: '#3A4E78', cloudShade: '#141F42', cloud: 0.5, wind: 0.5,
};
const DAY: Omit<Key, 'alt'> = {
  sky: ['#0F9FD8', '#35ABE0', '#76C0E7', '#9ECCE7'], sun: '#FFFFFF', ambient: '#FFFFFF', sat: 1, low: 0, rim: 0,
  mist: 0, dew: 0, night: 0, cloudLit: '#FFFFFF', cloudShade: '#C3DDF0', cloud: 1, wind: 1,
};

export const MORNING: Key[] = [
  { alt: -13, ...NIGHT },
  { alt: -8, sky: ['#121D48', '#20305F', '#41507F', '#8D8096'], sun: '#8E86A6', ambient: '#3A5476', sat: 0.55, low: 0.5, rim: 0.12,
    mist: 0.4, dew: 0, night: 0.6, cloudLit: '#7D7598', cloudShade: '#283462', cloud: 0.55, wind: 0.55 },
  { alt: -5, sky: ['#2D4884', '#475E98', '#756B97', '#DFA691'], sun: '#D9A08E', ambient: '#5C7492', sat: 0.7, low: 0.7, rim: 0.2,
    mist: 0.62, dew: 0.1, night: 0.12, cloudLit: '#B98C9A', cloudShade: '#4C5A8A', cloud: 0.6, wind: 0.6 },
  { alt: -2.5, sky: ['#78A9D6', '#A6BFD8', '#D9C9C6', '#F7CDA6'], sun: '#F7CDA4', ambient: '#A2B4BE', sat: 0.82, low: 0.9, rim: 0.32,
    mist: 0.72, dew: 0.45, night: 0, cloudLit: '#FFD9BE', cloudShade: '#A9B2CE', cloud: 0.8, wind: 0.7 },
  { alt: 4, sky: ['#6FB4DE', '#A3CBDF', '#DDD9CB', '#F9DDB8'], sun: '#FFE4B0', ambient: '#B9CBCB', sat: 0.98, low: 0.9, rim: 0.75,
    mist: 0.6, dew: 1, night: 0, cloudLit: '#FFF1DC', cloudShade: '#B4C6D8', cloud: 0.95, wind: 0.8 },
  { alt: 14, sky: ['#5BB0DF', '#94CAE3', '#CCDEDC', '#F5E3C4'], sun: '#FFE9BE', ambient: '#B4C6C6', sat: 0.96, low: 0.7, rim: 0.34,
    mist: 0.36, dew: 0.6, night: 0, cloudLit: '#FFF8EA', cloudShade: '#BBD0E0', cloud: 1, wind: 0.9 },
  { alt: 25, sky: ['#34A6DB', '#6CBCE2', '#A6D2E6', '#D3E3DE'], sun: '#FFF5DF', ambient: '#DDE8E6', sat: 1, low: 0.32, rim: 0.12,
    mist: 0.1, dew: 0.15, night: 0, cloudLit: '#FFFFFF', cloudShade: '#C0D8EA', cloud: 1, wind: 1 },
  { alt: 36, ...DAY },
];

export const EVENING: Key[] = [
  { alt: -13, ...NIGHT },
  { alt: -8, sky: ['#141D4A', '#232A5C', '#40386C', '#A2646A'], sun: '#93708E', ambient: '#34486E', sat: 0.6, low: 0.6, rim: 0.2,
    mist: 0.16, dew: 0, night: 0.55, cloudLit: '#7A5478', cloudShade: '#262A58', cloud: 0.6, wind: 0.6 },
  { alt: -3, sky: ['#3C4C8C', '#514F8D', '#7C527F', '#F2935A'], sun: '#FFA566', ambient: '#74809A', sat: 1, low: 0.95, rim: 1.25,
    mist: 0.18, dew: 0, night: 0.08, cloudLit: '#E07F6C', cloudShade: '#4F4A82', cloud: 0.8, wind: 0.8 },
  { alt: 0.5, sky: ['#4A5C9B', '#5F5E9B', '#87608D', '#F6A15B'], sun: '#FFAD66', ambient: '#8790A4', sat: 1.02, low: 1, rim: 1.35,
    mist: 0.16, dew: 0, night: 0, cloudLit: '#F5937A', cloudShade: '#62599A', cloud: 0.85, wind: 0.9 },
  { alt: 2.5, sky: ['#7E9CCB', '#A9ADCD', '#E0B8B4', '#F9B06C'], sun: '#FFB974', ambient: '#98A2AE', sat: 1.04, low: 1, rim: 1.2,
    mist: 0.14, dew: 0, night: 0, cloudLit: '#FFB79A', cloudShade: '#9C92BC', cloud: 0.9, wind: 0.95 },
  { alt: 10, sky: ['#6E9FCF', '#A3BAD0', '#E2CDB8', '#FAC382'], sun: '#FFCB80', ambient: '#A6B2B2', sat: 1.02, low: 0.9, rim: 0.7,
    mist: 0.1, dew: 0, night: 0, cloudLit: '#FFDDBB', cloudShade: '#ABB0CC', cloud: 1, wind: 1 },
  { alt: 25, sky: ['#36A0D6', '#72B9DE', '#B4D3DE', '#E4DFC8'], sun: '#FFEFCB', ambient: '#DDE4DC', sat: 1.02, low: 0.4, rim: 0.2,
    mist: 0.02, dew: 0, night: 0, cloudLit: '#FFFBF0', cloudShade: '#BFD2E4', cloud: 1, wind: 1 },
  { alt: 36, ...DAY },
];

export type RGB = [number, number, number];
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const parse = (hex: string) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as RGB;
const luminance = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: RGB, b: RGB, t: number) => a.map((v, i) => mix(v, b[i], t)) as RGB;

export interface Light {
  altitude: number; hourAngle: number;
  /** Linear RGB. */
  sky: RGB[]; sun: RGB; ambient: RGB; cloudLit: RGB; cloudShade: RGB;
  sat: number; low: number; rim: number; mist: number; dew: number; night: number; cloud: number; wind: number;
  /** CSS colour for text over the sky, and whether it is the light one. */
  text: string; lightText: boolean;
}

function sampleKeys(keys: Key[], altitude: number) {
  const last = keys.length - 1;
  let i = 0;
  while (i < last - 1 && altitude > keys[i + 1].alt) i++;
  const a = keys[i], b = keys[i + 1];
  const x = Math.min(1, Math.max(0, (altitude - a.alt) / (b.alt - a.alt)));
  const t = x * x * (3 - 2 * x);
  const c = (k: 'sun' | 'ambient' | 'cloudLit' | 'cloudShade') => mix3(parse(a[k]), parse(b[k]), t);
  const n = (k: 'sat' | 'low' | 'rim' | 'mist' | 'dew' | 'night' | 'cloud' | 'wind') => mix(a[k], b[k], t);
  return {
    sky: a.sky.map((hex, j) => mix3(parse(hex), parse(b.sky[j]), t)),
    sun: c('sun'), ambient: c('ambient'), cloudLit: c('cloudLit'), cloudShade: c('cloudShade'),
    sat: n('sat'), low: n('low'), rim: n('rim'), mist: n('mist'), dew: n('dew'), night: n('night'), cloud: n('cloud'), wind: n('wind'),
  };
}

const INK = '#14211B', DEEP_INK = '#060B08', WARM_WHITE = '#FFF9EC';
export const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Pick the text colour that reads best over the part of the sky the text covers. */
export function textFor(sky: RGB[]) {
  const behind = sky.slice(0, 3).map(luminance);
  const worst = (hex: string) => Math.min(...behind.map((l) => contrast(l, luminance(parse(hex)))));
  const lightText = worst(WARM_WHITE) > worst(DEEP_INK);
  const text = lightText ? WARM_WHITE : worst(INK) >= 4.8 ? INK : DEEP_INK;
  return { text, lightText, contrast: worst(text) };
}

export function lightAt(date: Date): Light {
  const { altitude, hourAngle } = sunAt(date);
  const look = sampleKeys(hourAngle < 0 ? MORNING : EVENING, altitude);
  const { text, lightText } = textFor(look.sky);
  return { altitude, hourAngle, ...look, text, lightText };
}

export const css = (c: RGB) => `rgb(${c.map((v) => Math.round(toSrgb(v) * 255)).join(' ')})`;

/** `?ist=18:30` previews a time of day, on today's date in India. */
export function sceneDate(search: string, now = new Date()): Date {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(new URLSearchParams(search).get('ist') ?? '');
  if (!m) return now;
  const day = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  return new Date(`${day}T${m[1].padStart(2, '0')}:${m[2]}:00+05:30`);
}
