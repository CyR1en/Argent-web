"use client";

import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import { FAMILY_PLATE } from "@/data/plates";
import { STOCKS } from "@/data/stocks";
import { startOpening, type Opening, type Progress } from "@/lib/darkroom/opening";
import type { StableRelease } from "@/lib/release";
import { clamp01, onScrollFrame, scrollToY, smoothstep } from "@/lib/scroll";
import { DensityCurves, type Densitometer } from "./DensityCurves";
import { DownloadGlyph } from "./DownloadGlyph";
import { LoupeWheel } from "./LoupeWheel";
import { ReleaseNote } from "./ReleaseNote";

const FIRST = Math.max(0, STOCKS.findIndex((stock) => stock.id === "kodak-portra-400"));
const LOUPE = { width: 184, height: 52 };
/** The pinned scroll, in viewport heights: the lens opens, the stocks arrive, and the print leaves. */
const OPEN = [0.02, 1.1] as const;
const DESK = [1.08, 1.45] as const;
const LEAVE = [2.05, 2.4] as const;

const HEADLINE = ["Raw files,", "developed as film."];

const wheelItems = STOCKS.map((stock) => ({
  key: stock.id,
  name: stock.displayName,
  face: <span className="block whitespace-nowrap px-9 text-[17px] font-medium tracking-[-0.01em]">{stock.displayName}</span>,
}));

/**
 * The opening. A colour negative fills the window, and one piece of glass develops whatever it
 * passes over. Scrolling opens the glass until the whole frame is a print, and the print becomes
 * the bench for trying the other stocks: each spreads out from the loupe as the same glass.
 */
export function Darkroom({ release }: { release: StableRelease }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeRef = useRef<HTMLDivElement | null>(null);
  const meterRef = useRef<Densitometer | null>(null);
  const opening = useRef<Opening | null>(null);
  const [index, setIndex] = useState(FIRST);
  const stock = STOCKS[index];
  const plate = FAMILY_PLATE[stock.family];
  const latest = useRef(stock);
  const progress = useRef<Progress>({ open: 0, desk: 0 });

  // The words follow the scroll with or without the canvas behind them.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let wrote = "";
    return onScrollFrame(() => {
      const scrolled = -root.getBoundingClientRect().top / Math.max(1, window.innerHeight);
      const open = clamp01((scrolled - OPEN[0]) / (OPEN[1] - OPEN[0]));
      const desk = smoothstep(...DESK, scrolled);
      const leave = smoothstep(...LEAVE, scrolled);
      return () => {
        const next = [open, desk, leave].map((value) => value.toFixed(4)).join(" ");
        if (next === wrote) return;
        wrote = next;
        root.style.setProperty("--desk", desk.toFixed(4));
        root.style.setProperty("--leave", leave.toFixed(4));
        root.dataset.scene = desk > 0.5 ? "bench" : open > 0.12 ? "opening" : "words";
        progress.current = { open, desk };
        opening.current?.scrolled(progress.current);
      };
    });
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const loupe = loupeRef.current;
    if (!root || !stage || !canvas || !loupe) return;

    let left = false;
    const giveUp = () => {
      root.dataset.gl = "off";
    };
    startOpening({
      stage,
      canvas,
      loupe,
      stock: latest.current,
      progress: progress.current,
      onShown: () => {
        root.dataset.gl = "on";
      },
      onLost: giveUp,
      onMeter: (logE) => meterRef.current?.read(logE),
    })
      .then((started) => {
        if (!started) return giveUp();
        if (left) return started.dispose();
        opening.current = started;
        started.scrolled(progress.current);
        started.print(latest.current);
      })
      .catch(giveUp);

    return () => {
      left = true;
      opening.current?.dispose();
      opening.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = stock;
    opening.current?.print(stock);
  }, [stock]);

  /** Tabbing into the stocks before they have arrived brings the page to them. */
  const revealBench = () => {
    if (rootRef.current?.dataset.scene === "bench") return;
    const anchor = document.getElementById("stocks");
    if (anchor) scrollToY(anchor.getBoundingClientRect().top + window.scrollY);
  };

  return (
    <div id="top" ref={rootRef} data-scene="words" className="group/room relative h-[340svh]">
      <div
        ref={stageRef}
        className="sticky top-0 h-svh overflow-hidden bg-ground [clip-path:inset(0_calc(var(--leave,0)*2.2vw)_calc(var(--leave,0)*2.2vw)_round_calc(var(--leave,0)*44px))]"
      >
        {/* Without WebGL2 the print stands in for the room. */}
        <Image
          src={plate.src}
          alt=""
          fill
          sizes="100vw"
          loading="lazy"
          draggable={false}
          className="hidden object-cover group-data-[gl=off]/room:block"
          style={{ filter: `${stock.grade.filter} brightness(0.6)` }}
        />
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${plate.subject}: a colour negative, developed to a ${stock.displayName} print wherever the glass passes`}
          className="absolute inset-0 h-full w-full touch-pan-y group-data-[gl=off]/room:hidden"
        />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-10 sm:pb-12 lg:px-14">
          <div
            data-words
            className="mx-auto flex max-w-[1500px] flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10 lg:gap-16"
          >
            <h1 className="flex-none text-[clamp(2.75rem,7.1vw,6rem)] font-semibold leading-[0.98] tracking-[-0.04em] transition-[opacity] duration-300 group-data-[gl=on]/room:text-transparent group-data-[scene=bench]/room:opacity-0 group-data-[gl=off]/room:group-data-[scene=opening]/room:opacity-0">
              {HEADLINE.map((line) => (
                <span key={line} data-ink className="block w-max">
                  {line}{" "}
                </span>
              ))}
            </h1>

            <div
              data-keep-clear
              onFocus={() => {
                if (rootRef.current?.dataset.scene !== "words") scrollToY(0);
              }}
              className="pointer-events-auto max-w-[24rem] md:min-w-[15rem] transition-[opacity,filter] duration-300 ease-out group-data-[scene=bench]/room:pointer-events-none group-data-[scene=opening]/room:pointer-events-none group-data-[scene=bench]/room:opacity-0 group-data-[scene=opening]/room:opacity-0 motion-safe:group-data-[scene=bench]/room:blur-md motion-safe:group-data-[scene=opening]/room:blur-md md:pb-2 lg:pb-3"
            >
              <p className="text-[17px] leading-[1.5] text-ink-soft">
                A native Mac darkroom for Sony RAW. Every frame passes through a modelled colour
                negative and an optical print.
              </p>
              <a href={release.href} className="button-primary mt-6 h-[52px] px-7 text-[16px]">
                Download for macOS
                <DownloadGlyph />
              </a>
              <ReleaseNote version={release.version} className="mt-3" />
            </div>
          </div>
        </div>

        <section
          aria-labelledby="stocks-title"
          onFocus={revealBench}
          className="pointer-events-none absolute inset-x-0 bottom-0 pb-[max(1.5rem,env(safe-area-inset-bottom))] opacity-[var(--desk,0)] motion-safe:[filter:blur(calc((1-var(--desk,0))*14px))] sm:pb-9"
        >
          <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-5 sm:px-10 md:flex-row md:items-end md:justify-between md:gap-12 lg:gap-16 lg:px-14">
            <div className="max-w-[34rem]">
              <h2 id="stocks-title" className="text-[clamp(2.2rem,4.6vw,4rem)] font-semibold leading-[1] tracking-[-0.038em]">
                Fourteen emulsions, zero scan fits.
              </h2>
              <p className="mt-4 max-w-[46ch] text-[16px] leading-[1.55] text-ink-soft sm:text-[17px]">
                Every stock prints from its published Kodak or Fujifilm datasheet, with explicit
                proxies where a sheet omits data.
              </p>
            </div>
            <div className="w-full flex-none md:w-[16rem] lg:w-[19rem]">
              <div className="hidden md:block">
                <DensityCurves ref={meterRef} stock={stock} />
              </div>
              <p aria-live="polite" className="text-[13px] leading-[1.5] text-ink-soft md:mt-3">
                <span className="sr-only">{stock.displayName}. </span>
                {stock.status === "datasheet" ? "Datasheet" : "Approximation"} {stock.publication}
                <br />
                ISO {stock.boxSpeed}, printed on {stock.paper}
              </p>
            </div>
          </div>
          <div
            data-keep-clear
            className="mx-auto mt-5 max-w-[1120px] px-2 group-data-[scene=bench]/room:pointer-events-auto sm:mt-8"
          >
            <LoupeWheel
              items={wheelItems}
              index={index}
              onChange={setIndex}
              label="Film stock"
              kind="choice"
              loupe={LOUPE}
              loupeRef={loupeRef}
            />
          </div>
        </section>
      </div>
      <div id="stocks" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 top-[165svh]" />
    </div>
  );
}
