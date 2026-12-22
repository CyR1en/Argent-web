"use client";

import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import { PLATES } from "@/data/plates";
import { STOCKS, type StockProfile } from "@/data/stocks";
import { Darkroom, NEGATIVE, plainScene, PRINT, RAW, type Develop } from "@/lib/darkroom/renderer";
import { clamp01, onScrollFrame, scrollToY, smoothstep } from "@/lib/scroll";

/** The `pin` variant's condition in globals.css. */
const PIN_QUERY = "(prefers-reduced-motion: no-preference) and (min-height: 560px)";

const STOCK = STOCKS.find((stock) => stock.id === "cinestill-800t") ?? STOCKS[0];
/** The same stock with the light that scatters in it left out: the print before the last step. */
const CLEAN: StockProfile = { ...STOCK, halation: null, grade: { ...STOCK.grade, grainOpacity: 0 } };
const PLATE = PLATES.night;
const SIZES = "(min-width: 1024px) 56vw, 90vw";
/** The layers' own pixels: enough for the finished print to fill a window. */
const SHEET = { width: 1600, height: 1073 };

const STEPS = [
  {
    title: "Scene-linear RAW",
    copy: "Every frame opens as untouched scene-linear data, its metered mid-tone placed on the film's mid-grey.",
    at: 0,
    rest: 0,
  },
  {
    title: "Colour negative",
    copy: "Exposure lands on a modelled negative: published Status M curves, interlayer couplers and the orange mask.",
    at: 0.17,
    rest: 0.31,
  },
  {
    title: "Optical print",
    copy: "A 3200 K enlarger projects the negative onto modelled paper, then the print adapts to D65.",
    at: 0.42,
    rest: 0.55,
  },
  {
    title: "Grain and halation",
    copy: "Grain follows published Print Grain Index tables. Halation is light reflecting off the film base.",
    at: 0.72,
    rest: 0.97,
  },
];

const HOLES =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath fill-rule='evenodd' d='M0 0h40v40H0zM15 9h10a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z'/%3E%3C/svg%3E\")";

/** The film's own edge: base-coloured, perforated, and printed with its name. */
function Perforations({ side }: { side: "top" | "bottom" }) {
  return (
    <div
      className={`absolute inset-x-0 h-[7.5%] bg-[#a4552c] ${side === "top" ? "bottom-full" : "top-full"}`}
      style={{ maskImage: HOLES, maskSize: "auto 100%", maskRepeat: "round no-repeat" }}
    />
  );
}

/**
 * How a print is made, taken apart. Scrolling lifts one photograph into the sheets it passes
 * through, light at the top and paper at the bottom, then lets them fall back together as the
 * finished print. Where it cannot pin, the print stands beside all four steps.
 */
export function LayerStack() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const sheets = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [step, setStep] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const pinned = window.matchMedia(PIN_QUERY);
    let stop: (() => void) | undefined;
    const sync = () => {
      stop?.();
      stop = undefined;
      track.removeAttribute("style");
      if (!pinned.matches) return;
      let wrote = -1;
      stop = onScrollFrame(() => {
        const rect = track.getBoundingClientRect();
        const distance = rect.height - window.innerHeight;
        const progress = distance > 0 ? clamp01(-rect.top / distance) : 0;
        // How much bigger the finished print has to be to fill the window, its paper edge past it.
        const sheet = stackRef.current;
        const cover = sheet
          ? Math.max(window.innerWidth / sheet.offsetWidth, window.innerHeight / sheet.offsetHeight) * 1.01
          : 1;
        return () => {
          if (progress + cover === wrote) return;
          wrote = progress + cover;
          const land = smoothstep(0.64, 0.82, progress);
          const set = (name: string, value: number) => track.style.setProperty(name, value.toFixed(4));
          set("--tilt", smoothstep(0.03, 0.26, progress) * (1 - land));
          set("--film", smoothstep(0.08, 0.3, progress) * (1 - land));
          set("--paper", smoothstep(0.38, 0.55, progress) * (1 - land));
          set("--land", land);
          set("--fill", smoothstep(0.7, 0.92, progress));
          set("--bloom", smoothstep(0.8, 0.95, progress));
          set("--cover", cover);
          setStep(STEPS.findLastIndex(({ at }) => progress >= at));
        };
      });
    };
    sync();
    pinned.addEventListener("change", sync);
    return () => {
      pinned.removeEventListener("change", sync);
      stop?.();
    };
  }, []);

  // The sheets are developed once, together, as the section comes near.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let cancelled = false;

    const developSheets = async () => {
      const source = document.createElement("canvas");
      const room = await Darkroom.create(source);
      if (!room) return;
      try {
        await room.load(PLATE.texture);
        room.resize(SHEET.width, SHEET.height, 1);
        const jobs: [string, Develop][] = [
          ["raw", { photo: PLATE.texture, stock: STOCK, stage: RAW }],
          ["negative", { photo: PLATE.texture, stock: STOCK, stage: NEGATIVE }],
          ["print", { photo: PLATE.texture, stock: CLEAN, stage: PRINT }],
          ["finished", { photo: PLATE.texture, stock: STOCK, stage: PRINT }],
        ];
        for (const [name, develop] of jobs) {
          // A frame between sheets keeps the scroll that triggered this smooth.
          await new Promise(requestAnimationFrame);
          const sheet = sheets.current[name];
          if (cancelled || !sheet || !room.draw(plainScene(develop))) return;
          sheet.width = SHEET.width;
          sheet.height = SHEET.height;
          sheet.getContext("2d")?.drawImage(source, 0, 0);
          sheet.dataset.ready = "true";
        }
      } finally {
        room.dispose();
        source.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };

    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        // The plain photographs under the sheets stay if this cannot finish.
        developSheets().catch(() => {});
      },
      { rootMargin: "120% 0px" }
    );
    watcher.observe(track);
    return () => {
      cancelled = true;
      watcher.disconnect();
    };
  }, []);

  const goTo = (rest: number) => {
    const track = trackRef.current;
    if (!track || !window.matchMedia(PIN_QUERY).matches) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    scrollToY(top + rest * (track.offsetHeight - window.innerHeight));
  };

  const sheet = (name: string) => (
    <canvas
      ref={(node) => {
        sheets.current[name] = node;
      }}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-300 data-[ready]:opacity-100"
    />
  );
  const photo = (filter: string, alt = "") => (
    <Image src={PLATE.src} alt={alt} fill sizes={SIZES} draggable={false} className="object-cover" style={{ filter }} />
  );

  return (
    <section id="optical-model" aria-labelledby="optical-model-title" className="relative">
      <div ref={trackRef} className="pin:h-[460svh]">
        <div className="relative overflow-hidden pb-16 pt-28 pin:sticky pin:top-0 pin:h-svh pin:p-0">
          <div className="relative z-10 mx-auto flex max-w-[1500px] flex-col px-5 sm:px-10 lg:px-14 pin:pointer-events-none pin:h-full pin:justify-between pin:pb-8 pin:pt-24 pin:sm:pb-12 pin:lg:pt-28">
            <h2
              id="optical-model-title"
              className="max-w-[16ch] text-[clamp(2.2rem,4.6vw,4rem)] md:max-w-[11ch] font-semibold leading-[1] tracking-[-0.038em] pin:opacity-[calc(1-var(--fill,0)*1.6)]"
            >
              Film physics, never a LUT preset.
            </h2>

            <ol className="mt-8 grid max-w-[25rem] gap-6 pin:pointer-events-auto pin:mt-0 pin:gap-0">
              {STEPS.map((item, index) => (
                <li key={item.title} data-active={index === step} className="group/step">
                  <h3>
                    <button
                      type="button"
                      onClick={() => goTo(item.rest)}
                      aria-current={index === step ? "step" : undefined}
                      className="block w-full rounded-lg py-1.5 text-left text-[19px] font-semibold tracking-[-0.018em] text-ink transition-colors duration-300 pin:text-ink/65 pin:hover:text-ink pin:group-data-[active=true]/step:text-ink"
                    >
                      {item.title}
                    </button>
                  </h3>
                  <div className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-500 ease-out-expo pin:grid-rows-[0fr] pin:opacity-0 pin:group-data-[active=true]/step:grid-rows-[1fr] pin:group-data-[active=true]/step:opacity-100">
                    <p className="overflow-hidden text-[16px] leading-[1.55] text-ink-soft">
                      <span className="block pb-3">{item.copy}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* The stack: back to front, each sheet posed whole and then moved along the pose's own depth. */}
          <div className="relative mx-auto mt-14 w-[min(88vw,54rem)] flat:md:absolute flat:md:right-10 flat:md:top-1/2 flat:md:mt-0 flat:md:w-[48vw] flat:md:-translate-y-1/2 [--gap:12svh] md:[--gap:21svh] pin:absolute pin:left-1/2 pin:top-[calc(43%+var(--land,0)*7%)] pin:mx-0 pin:mt-0 pin:w-[min(80vw,calc(46svh*1.49))] pin:-translate-x-1/2 pin:-translate-y-1/2 pin:md:left-[calc(50%+(1-var(--land,0))*17vw)] pin:md:top-[calc(53%-var(--land,0)*3%)] pin:md:w-[min(52vw,calc(62svh*1.49))]">
            <div
              ref={stackRef}
              className="relative aspect-[1264/848] w-full [--pose:perspective(1900px)_rotateX(calc(var(--tilt,0)*57deg))_rotateZ(calc(var(--tilt,0)*-34deg))_scale(calc(1-var(--tilt,0)*0.2+var(--fill,0)*(var(--cover,1)-1)))]"
            >
              {/* Paper */}
              <div className="absolute inset-0 bg-[#efece3] shadow-[0_40px_90px_rgb(0_0_0/0.55)] outline outline-[calc(var(--paper,0)*14px)] outline-[#efece3] pin:opacity-[calc((var(--paper,0)+var(--land,0))*8)] pin:[transform:var(--pose)_translateZ(calc(var(--paper,0)*-1*var(--gap)))]">
                {photo(STOCK.grade.filter, `${PLATE.subject}, printed on ${STOCK.displayName}`)}
                {sheet("print")}
                <div className="absolute inset-0 opacity-[var(--bloom,1)]">{sheet("finished")}</div>
              </div>

              {/* Film */}
              <div
                aria-hidden="true"
                className="absolute inset-0 hidden opacity-[calc(1-var(--land,0))] pin:block pin:[transform:var(--pose)]"
              >
                <div className="absolute inset-0 opacity-[calc(var(--film,0)*4)]">
                  <Perforations side="top" />
                  <Perforations side="bottom" />
                </div>
                {photo("invert(1) sepia(0.7) saturate(2.2) hue-rotate(-18deg) brightness(0.8)")}
                {sheet("negative")}
              </div>

              {/* Light */}
              <div
                aria-hidden="true"
                className="absolute inset-0 hidden opacity-[calc(1-var(--land,0)*1.6)] pin:block pin:[transform:var(--pose)_translateZ(calc(var(--film,0)*var(--gap)))]"
              >
                {photo("contrast(0.88) saturate(0.8) brightness(1.04)")}
                {sheet("raw")}
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(to_top,rgb(8_8_10/0.9),rgb(8_8_10/0.35)_38%,transparent_62%),linear-gradient(to_bottom,rgb(8_8_10/0.7),transparent_32%)] opacity-[var(--fill,0)] pin:block"
          />
        </div>
      </div>
    </section>
  );
}
