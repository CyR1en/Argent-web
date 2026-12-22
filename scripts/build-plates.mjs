/**
 * Writes public/images/plate-*.webp, the textures the page's WebGL darkroom develops, from the
 * specimen photographs. A specimen is 1264 px wide and the darkroom fills the window, so each is
 * resampled once with a Lanczos kernel here instead of bilinearly, every frame, on the GPU.
 *
 *   node scripts/build-plates.mjs
 */
import { createRequire } from "node:module";
import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// sharp ships with Next, which keeps it out of this project's own node_modules under pnpm.
const require = createRequire(createRequire(import.meta.url).resolve("next/package.json"));
const sharp = require("sharp");

const IMAGES = join(dirname(fileURLToPath(import.meta.url)), "../public/images");
const WIDTH = 2400;

const specimens = (await readdir(IMAGES)).filter((name) => /^specimen-.+\.jpg$/.test(name));
await Promise.all(
  specimens.map(async (name) => {
    const target = join(IMAGES, name.replace("specimen-", "plate-").replace(".jpg", ".webp"));
    const { width, height, size } = await sharp(join(IMAGES, name))
      .resize({ width: WIDTH, kernel: "lanczos3" })
      .sharpen({ sigma: 1, m1: 0.2, m2: 0.7 })
      .webp({ quality: 74, effort: 5 })
      .toFile(target);
    console.log(`${target} ${width}x${height} ${(size / 1024).toFixed(0)} KB`);
  })
);
