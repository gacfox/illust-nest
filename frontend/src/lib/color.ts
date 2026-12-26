export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HSVA {
  h: number;
  s: number;
  v: number;
  a: number;
}

export interface HSLA {
  h: number;
  s: number;
  l: number;
  a: number;
}

export type ColorSchemeType = "complementary" | "triadic" | "tetradic" | "analogous";

export interface AnalogousOptions {
  count: number;
  spread: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalizeHue = (h: number) => ((h % 360) + 360) % 360;

export function rgbaToHsva({ r, g, b, a }: RGBA): HSVA {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }

  return {
    h: normalizeHue(h),
    s: max === 0 ? 0 : (delta / max) * 100,
    v: max * 100,
    a,
  };
}

export function hsvaToRgba({ h, s, v, a }: HSVA): RGBA {
  const hn = normalizeHue(h) / 60;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;

  const c = vn * sn;
  const x = c * (1 - Math.abs((hn % 2) - 1));
  const m = vn - c;

  let rgb: [number, number, number];
  if (hn < 1) rgb = [c, x, 0];
  else if (hn < 2) rgb = [x, c, 0];
  else if (hn < 3) rgb = [0, c, x];
  else if (hn < 4) rgb = [0, x, c];
  else if (hn < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];

  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255),
    a,
  };
}

export function rgbaToHsla({ r, g, b, a }: RGBA): HSLA {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }

  return { h: normalizeHue(h), s: s * 100, l: l * 100, a };
}

const toHexPart = (value: number) =>
  clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");

export function toHex(rgba: RGBA): string {
  const base = `#${toHexPart(rgba.r)}${toHexPart(rgba.g)}${toHexPart(rgba.b)}`.toUpperCase();
  return rgba.a < 1 ? `${base}${toHexPart(rgba.a * 255)}`.toUpperCase() : base;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function formatRgba({ r, g, b, a }: RGBA): string {
  return `rgba(${r}, ${g}, ${b}, ${round2(a)})`;
}

export function formatHsva({ h, s, v, a }: HSVA): string {
  const base = `hsv(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(v)}%)`;
  return a < 1 ? `${base} / ${round2(a)}` : base;
}

export function formatHsla({ h, s, l, a }: HSLA): string {
  const base = `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
  return a < 1 ? `${base} / ${round2(a)}` : base;
}

export function hsvaToCss(hsva: HSVA): string {
  return formatRgba(hsvaToRgba(hsva));
}

export function buildColorScheme(
  base: HSVA,
  type: ColorSchemeType,
  options: AnalogousOptions = { count: 5, spread: 60 },
): HSVA[] {
  const withHue = (offset: number): HSVA => ({
    ...base,
    h: normalizeHue(base.h + offset),
  });

  switch (type) {
    case "complementary":
      return [withHue(0), withHue(180)];
    case "triadic":
      return [withHue(0), withHue(120), withHue(240)];
    case "tetradic":
      return [withHue(0), withHue(60), withHue(180), withHue(240)];
    case "analogous": {
      const count = clamp(Math.round(options.count), 2, 8);
      const spread = clamp(options.spread, 10, 120);
      const step = count > 1 ? spread / (count - 1) : 0;
      return Array.from({ length: count }, (_, i) =>
        withHue(-spread / 2 + i * step),
      );
    }
  }
}
