import { rgbaToHsva, type RGBA } from "./color";

export interface PaletteColor {
  rgba: RGBA;
  ratio: number;
}

export interface ColorAnalysis {
  palette: PaletteColor[];
  /** 36 档色相直方图（饱和度加权，未归一化） */
  hueHistogram: number[];
  /** 10 档明度直方图（像素计数，未归一化） */
  valueHistogram: number[];
  /** 峰值色相档索引，无彩色图返回 null */
  dominantHueBin: number | null;
  averageSaturation: number;
  achromaticRatio: number;
  shadowRatio: number;
  midRatio: number;
  highlightRatio: number;
  /** 冷暖占有色像素权重的比例 */
  warmRatio: number;
  coolRatio: number;
  shadowTone: { h: number; s: number; rgba: RGBA } | null;
  highlightTone: { h: number; s: number; rgba: RGBA } | null;
}

const HUE_BINS = 36;
const VALUE_BINS = 10;

/** 离屏缩样读取图片像素，忽略 alpha < 0.5 的像素 */
export function sampleImagePixels(
  img: HTMLImageElement,
  maxSize = 160,
): RGBA[] {
  const scale = Math.min(
    1,
    maxSize / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const pixels: RGBA[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a < 0.5) continue;
    pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2], a });
  }
  return pixels;
}

function averageColor(pixels: RGBA[]): RGBA {
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (const p of pixels) {
    r += p.r;
    g += p.g;
    b += p.b;
    a += p.a;
  }
  const n = pixels.length;
  return {
    r: Math.round(r / n),
    g: Math.round(g / n),
    b: Math.round(b / n),
    a: a / n,
  };
}

/** Median Cut 中位切分量化，输出主色板（按占比降序） */
export function extractPalette(pixels: RGBA[], count = 8): PaletteColor[] {
  if (pixels.length === 0) return [];

  const channelOf = (p: RGBA, channel: number) =>
    channel === 0 ? p.r : channel === 1 ? p.g : p.b;

  let boxes: RGBA[][] = [pixels];
  while (boxes.length < count) {
    let bestIdx = -1;
    let bestRange = 0;
    let bestChannel = 0;

    boxes.forEach((box, idx) => {
      if (box.length < 2) return;
      for (let channel = 0; channel < 3; channel++) {
        let min = 255;
        let max = 0;
        for (const p of box) {
          const v = channelOf(p, channel);
          if (v < min) min = v;
          if (v > max) max = v;
        }
        if (max - min > bestRange) {
          bestRange = max - min;
          bestIdx = idx;
          bestChannel = channel;
        }
      }
    });

    if (bestIdx < 0) break;
    const sorted = [...boxes[bestIdx]].sort(
      (a, b) => channelOf(a, bestChannel) - channelOf(b, bestChannel),
    );
    const mid = Math.floor(sorted.length / 2);
    boxes.splice(bestIdx, 1, sorted.slice(0, mid), sorted.slice(mid));
  }

  return boxes
    .filter((box) => box.length > 0)
    .map((box) => ({
      rgba: averageColor(box),
      ratio: box.length / pixels.length,
    }))
    .sort((a, b) => b.ratio - a.ratio);
}

export function analyzeColors(pixels: RGBA[]): Omit<ColorAnalysis, "palette"> {
  const hueHistogram = new Array<number>(HUE_BINS).fill(0);
  const valueHistogram = new Array<number>(VALUE_BINS).fill(0);

  let satSum = 0;
  let achromatic = 0;
  let shadow = 0;
  let mid = 0;
  let highlight = 0;
  let warm = 0;
  let cool = 0;
  let chromaticWeight = 0;
  const shadowAcc = { r: 0, g: 0, b: 0, a: 0 };
  const highlightAcc = { r: 0, g: 0, b: 0, a: 0 };

  for (const p of pixels) {
    const hsv = rgbaToHsva(p);
    satSum += hsv.s;

    if (hsv.s < 15) {
      achromatic++;
    } else if (hsv.v >= 10) {
      const weight = hsv.s / 100;
      hueHistogram[Math.min(HUE_BINS - 1, Math.floor(hsv.h / 10))] += weight;
      chromaticWeight += weight;
      if (hsv.h < 70 || hsv.h >= 290) warm += weight;
      else if (hsv.h >= 110 && hsv.h < 260) cool += weight;
    }

    valueHistogram[Math.min(VALUE_BINS - 1, Math.floor(hsv.v / 10))]++;

    if (hsv.v < 33) {
      shadow++;
      shadowAcc.r += p.r;
      shadowAcc.g += p.g;
      shadowAcc.b += p.b;
      shadowAcc.a += p.a;
    } else if (hsv.v > 66) {
      highlight++;
      highlightAcc.r += p.r;
      highlightAcc.g += p.g;
      highlightAcc.b += p.b;
      highlightAcc.a += p.a;
    } else {
      mid++;
    }
  }

  const total = pixels.length;
  let dominantHueBin: number | null = null;
  let peak = 0;
  hueHistogram.forEach((weight, idx) => {
    if (weight > peak) {
      peak = weight;
      dominantHueBin = idx;
    }
  });

  const toTone = (acc: RGBA, count: number) => {
    if (count === 0) return null;
    const rgba: RGBA = {
      r: Math.round(acc.r / count),
      g: Math.round(acc.g / count),
      b: Math.round(acc.b / count),
      a: acc.a / count,
    };
    const hsv = rgbaToHsva(rgba);
    return { h: Math.round(hsv.h), s: Math.round(hsv.s), rgba };
  };

  return {
    hueHistogram,
    valueHistogram,
    dominantHueBin,
    averageSaturation: total ? satSum / total : 0,
    achromaticRatio: total ? achromatic / total : 0,
    shadowRatio: total ? shadow / total : 0,
    midRatio: total ? mid / total : 0,
    highlightRatio: total ? highlight / total : 0,
    warmRatio: chromaticWeight ? warm / chromaticWeight : 0,
    coolRatio: chromaticWeight ? cool / chromaticWeight : 0,
    shadowTone: toTone(shadowAcc, shadow),
    highlightTone: toTone(highlightAcc, highlight),
  };
}

export function analyzeImage(img: HTMLImageElement): ColorAnalysis {
  const pixels = sampleImagePixels(img);
  return {
    palette: extractPalette(pixels, 8),
    ...analyzeColors(pixels),
  };
}
