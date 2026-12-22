import { STOCKS, type StockProfile } from "@/data/stocks";

/**
 * The page's film model: a small cousin of Argent's. A stock's published Status M curves turn
 * exposure into dye density, and a paper curve turns that density into a print. Argent itself
 * works spectrally, with couplers, measured papers and lab balance; this keeps the curves, which
 * are the part a visitor can see.
 */

/** Log10 exposure either side of mid-grey that the sampled curves cover. */
export const LOG_E_MIN = -2.6;
export const LOG_E_MAX = 2.4;
export const CURVE_SAMPLES = 96;

export type Channel = "r" | "g" | "b";
const CHANNELS: Channel[] = ["r", "g", "b"];

/** The log exposure a metered mid-grey gives a stock rated at its box speed: 11.49 / ISO lux·s. */
const midGrey = (stock: StockProfile) => Math.log10(11.49 / stock.boxSpeed);

/** Density on one channel at a log exposure, run straight on past either end of the published plot. */
function readCurve(logH: number[], density: number[], at: number): number {
  const last = logH.length - 1;
  let i = logH.findIndex((value) => value > at) - 1;
  if (at <= logH[0]) i = 0;
  else if (i < 0) i = last - 1;
  const t = (at - logH[i]) / (logH[i + 1] - logH[i]);
  return Math.max(density[0], density[i] + (density[i + 1] - density[i]) * t);
}

/** A stock's red, green and blue densities at an exposure relative to mid-grey. */
export function densityAt(stock: StockProfile, logE: number): [number, number, number] {
  const at = midGrey(stock) + logE;
  return CHANNELS.map((c) => readCurve(stock.curves.logH, stock.curves[c], at)) as [number, number, number];
}

/** Every stock's curves on one shared exposure axis: a row per stock, RGBA floats. */
export function curveTable(): Float32Array {
  const table = new Float32Array(STOCKS.length * CURVE_SAMPLES * 4);
  STOCKS.forEach((stock, row) => {
    for (let i = 0; i < CURVE_SAMPLES; i++) {
      const logE = LOG_E_MIN + ((LOG_E_MAX - LOG_E_MIN) * i) / (CURVE_SAMPLES - 1);
      table.set([...densityAt(stock, logE), 1], (row * CURVE_SAMPLES + i) * 4);
    }
  });
  return table;
}

export interface Look {
  contrast: number;
  saturation: number;
  /** Above 0 prints warm, below it cool. */
  warmth: number;
  brightness: number;
  halation: number;
  halationGreen: number;
  grain: number;
}

/** The numbers behind a stock's `grade`, whose CSS filter is the look without WebGL. */
export function lookOf(stock: StockProfile): Look {
  const read = (name: string, fallback: number) => {
    const found = stock.grade.filter.match(new RegExp(`${name}\\((-?[\\d.]+)`));
    return found ? Number(found[1]) : fallback;
  };
  return {
    contrast: read("contrast", 1),
    saturation: read("saturate", 1),
    warmth: read("sepia", 0) * 1.3 + read("hue-rotate", 0) * 0.014,
    brightness: read("brightness", 1),
    halation: stock.halation?.strength ?? 0,
    halationGreen: stock.halation?.greenShare ?? 0,
    grain: stock.grade.grainOpacity,
  };
}

/** An sRGB byte as the scene exposure the darkroom gives it, before any exposure change. */
export function sceneLogE(rgb: [number, number, number]): [number, number, number] {
  const linear = rgb.map((byte) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const lift = 1 - 0.7 * Math.max(...linear);
  return linear.map((v) => Math.log10(Math.max(v / lift, 0.0004) / 0.18)) as [number, number, number];
}
