# Argent — Web Experience

Marketing & optical showcase website for [Argent](https://github.com/CyR1en/Argent) (*Raw files, developed as film.*), built as a standalone Next.js App Router repository ready for Vercel deployment.

## Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Visual System:** photographs edge to edge on a near-black ground (`#0c0c0e`), one accent (Kodachrome amber, `#F1C24C`) kept for the primary action, and **Liquid Glass** on the controls alone. The glass follows Apple's Materials guidance: it floats over content, never sits on other glass, and is tinted only for the action that matters most in view.
- **Typography:** Self-hosted `Hanken Grotesk` variable font (`SIL OFL 1.1`) for headlines and UI copy, paired with `Fragment Mono` (`tabular-nums`) for EV readouts, film edge-prints, and Status M sensitometry data
- **Darkroom:** the hero, the stock bench, the film layers and the exposure bench are all developed by one WebGL2 fragment shader ([`src/lib/darkroom`](src/lib/darkroom)). It reads a photograph as scene light, runs it through the selected stock's published Status M curves ([`src/lib/film.ts`](src/lib/film.ts)), and shows the orange negative or the print, with grain, halation, and a refracting lens between the two. It is a simplified model for the browser, not Argent's own renderer. It draws only while something is changing, lowers its resolution if frames run slow, and gives way to a plain graded photograph where WebGL2 is missing.
- **Glass:** over the darkroom, the shader bends the photograph under each control. Over ordinary page content, [`GlassSurface`](src/components/GlassSurface.tsx) refracts through an SVG displacement map in Chromium and falls back to frosted blur elsewhere. Reduce Transparency makes the glass nearly opaque, and Increase Contrast makes it black with a white edge.
- **Scroll:** Lenis smooths wheel scroll and in-page links. Every scroll-linked effect subscribes to one read-then-write frame bus ([`src/lib/scroll.ts`](src/lib/scroll.ts)) and writes CSS custom properties or a canvas. Two scenes pin: the opening ([`Darkroom`](src/components/Darkroom.tsx)), where the lens opens until the window is a print, and the film model ([`LayerStack`](src/components/LayerStack.tsx)), where the frame lifts apart into its layers. Under `prefers-reduced-motion`, or in a viewport shorter than 560 px, the film model shows the finished print beside its four steps instead.
- **Closing backdrop:** [`LatentBackdrop`](src/components/LatentBackdrop.tsx), behind the download section, is ported from Argent's Swift/Metal `OpenRollBackdropShader`. It renders one texel per 2 px cell and scales up unsmoothed, as the app does.
- **Downloads:** the download buttons link straight to the newest stable disk image, which [`src/lib/release.ts`](src/lib/release.ts) reads from Argent's Sparkle appcast and refreshes hourly. If the feed cannot be read they open the latest release's page instead. The nightly link is a fixed URL.
- **Photographs:** four specimen frames in `public/images`, stand-ins for the look and not Argent renders. [`src/data/plates.ts`](src/data/plates.ts) pairs each family of stocks with one.

## Local Development

```sh
pnpm install
pnpm dev
```

To regenerate [`src/data/stocks.ts`](src/data/stocks.ts) from a sibling checkout of the Argent repository:

```sh
python3 scripts/extract-stocks.py --argent-dir ../Argent
```

After changing a `public/images/specimen-*.jpg`, rebuild the larger `plate-*.webp` textures the darkroom develops:

```sh
node scripts/build-plates.mjs
```

The social preview, [`src/app/opengraph-image.jpg`](src/app/opengraph-image.jpg), is a still of [`scripts/og-image.html`](scripts/og-image.html), which draws a specimen photograph and the glass over it in one WebGL2 pass. To render it again after changing that page (Node 22 or newer and a Chromium-family browser; set `CHROME_BIN` if none is found):

```sh
node scripts/render-og.mjs
```

## Deploy to Vercel

- One-click import: [Deploy to Vercel](https://vercel.com/new/import?s=https://github.com/CyR1en/Argent-web)
- Or push/import [`CyR1en/Argent-web`](https://github.com/CyR1en/Argent-web) in the Vercel dashboard (Framework Preset: **Next.js**).
- [`vercel.json`](vercel.json) configures immutable cache headers for `/fonts/*` and `/images/*`. No environment variables are required.

## Licence & Notices

- Licensed under the [Apache License 2.0](LICENSE).
- **Hanken Grotesk** (`public/fonts/HankenGrotesk-Variable.ttf`, `src/app/fonts/HankenGrotesk-Variable.ttf`) is licensed under the SIL Open Font License 1.1 ([`public/fonts/HankenGrotesk-OFL.txt`](public/fonts/HankenGrotesk-OFL.txt)).
- **Built with DINOv3.** Kodak, Portra, Ektar, Gold, ColorPlus, UltraMax and Vision3 are trademarks of Eastman Kodak Company. Fujifilm, Fujicolor, Pro 400H, C200 and Superia are trademarks of FUJIFILM Corporation. CineStill is a trademark of CineStill Film. Sony is a trademark of Sony Group Corporation. Argent is not affiliated with or endorsed by any of them.
