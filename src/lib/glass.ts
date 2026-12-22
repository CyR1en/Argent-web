/**
 * Displacement maps for glass over ordinary page content, where there is no canvas to refract in.
 * Each texel says how far a ray entering a rounded pane at that point is carried sideways: red is
 * x, green is y, and mid-grey is straight through. The profile is the darkroom shader's, a flat
 * top whose rim falls away along a superellipse, bent by Snell's law into glass of index 1.5.
 */
const IOR = 1.5;
const K = 2.6;

/** The sideways travel of a ray `t` of the way out along the bevel, for a pane `bevel` thick. */
function travel(t: number, bevel: number): number {
  const body = Math.max(1 - Math.pow(t, K), 1e-4);
  const slope = Math.min(Math.pow(t, K - 1) * Math.pow(body, 1 / K - 1), 6);
  const incidence = Math.atan(slope);
  const refracted = Math.asin(Math.sin(incidence) / IOR);
  const height = bevel * (0.95 - (1 - Math.pow(body, 1 / K)) * 0.8);
  return Math.tan(incidence - refracted) * height;
}

export interface GlassMap {
  url: string;
  /** What `feDisplacementMap` multiplies the map by, in pixels. */
  scale: number;
}

export function glassMap(width: number, height: number, radius: number, bevel: number): GlassMap | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(canvas.width, canvas.height);
  const halfW = canvas.width / 2;
  const halfH = canvas.height / 2;
  const r = Math.min(radius, halfW, halfH);

  let peak = 0.001;
  for (let i = 0; i <= 64; i++) peak = Math.max(peak, travel(i / 64, bevel));

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      const qx = Math.abs(px) - halfW + r;
      const qy = Math.abs(py) - halfH + r;
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const corner = Math.hypot(ox, oy);
      const inset = r - corner - Math.min(Math.max(qx, qy), 0);
      let dx = 0;
      let dy = 0;
      if (corner > 0) {
        dx = (ox / corner) * Math.sign(px);
        dy = (oy / corner) * Math.sign(py);
      } else if (qx > qy) dx = Math.sign(px);
      else dy = Math.sign(py);
      const t = Math.min(1, Math.max(0, 1 - inset / bevel));
      // Rays bend inward, towards the middle of the pane.
      const amount = inset < 0 ? 0 : -travel(t, bevel) / peak;
      image.data.set([128 + dx * amount * 127, 128 + dy * amount * 127, 128, 255], (y * canvas.width + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return { url: canvas.toDataURL(), scale: peak * 2 };
}

/**
 * Whether `backdrop-filter` can run an SVG filter. Only Chromium's can. The others accept the
 * syntax and draw nothing, so support cannot be asked for and has to be known.
 */
export function refractsBackdrop(): boolean {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } };
  return userAgentData?.brands.some(({ brand }) => brand === "Chromium") ?? false;
}

/**
 * Whether an SVG filter keeps up with moving content inside the element it is on. WebKit draws the
 * content at a stale offset, so there the glass magnifies without bending. Every browser on iOS is
 * WebKit whatever its name, which the vendor string still tells.
 */
export function bendsMovingContent(): boolean {
  return !navigator.vendor.startsWith("Apple");
}
