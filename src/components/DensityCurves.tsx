"use client";

import React, { useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { StockProfile } from "@/data/stocks";
import { densityAt } from "@/lib/film";

const WIDTH = 300;
const HEIGHT = 132;
const SAMPLES = 44;
const FROM = -2.2;
const TO = 1.9;
const MAX_DENSITY = 3.1;
const MORPH_MS = 900;

const CHANNELS = [
  { key: "R", color: "#ff8a75" },
  { key: "G", color: "#8fe0a4" },
  { key: "B", color: "#8dbdff" },
] as const;

const x = (logE: number) => ((logE - FROM) / (TO - FROM)) * WIDTH;
const y = (density: number) => HEIGHT - 6 - (density / MAX_DENSITY) * (HEIGHT - 12);

export interface Densitometer {
  /** Reads the film where a photograph's point gave it these log exposures, or mid-grey for null. */
  read: (logE: [number, number, number] | null) => void;
}

interface DensityCurvesProps {
  stock: StockProfile;
  ref?: React.Ref<Densitometer>;
}

/**
 * The stock's published Status M curves, drawn as three lines that bend into the next stock's, with
 * a point on each for whatever part of the photograph is being read.
 */
export function DensityCurves({ stock, ref }: DensityCurvesProps) {
  const lines = useRef<(SVGPathElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const values = useRef<(HTMLSpanElement | null)[]>([]);
  const shown = useRef<number[][] | null>(null);
  const reading = useRef<[number, number, number] | null>(null);
  const profile = useRef(stock);

  const target = useMemo(() => {
    const at = Array.from({ length: SAMPLES }, (_, i) => densityAt(stock, FROM + ((TO - FROM) * i) / (SAMPLES - 1)));
    return [0, 1, 2].map((channel) => at.map((density) => density[channel]));
  }, [stock]);

  const path = (density: number[]) =>
    density
      .map((d, i) => `${i === 0 ? "M" : "L"}${((i / (SAMPLES - 1)) * WIDTH).toFixed(1)} ${y(d).toFixed(2)}`)
      .join("");

  const mark = () => {
    const logE = reading.current ?? [0, 0, 0];
    logE.forEach((value, channel) => {
      const at = Math.min(TO, Math.max(FROM, value));
      const density = densityAt(profile.current, at)[channel];
      dots.current[channel]?.setAttribute("transform", `translate(${x(at).toFixed(1)} ${y(density).toFixed(1)})`);
      const text = values.current[channel];
      if (text) text.textContent = density.toFixed(2);
    });
  };

  useImperativeHandle(ref, () => ({
    read(logE) {
      reading.current = logE;
      mark();
    },
  }));

  useEffect(() => {
    profile.current = stock;
    mark();
    const from = shown.current;
    const paint = (curves: number[][]) => {
      shown.current = curves;
      curves.forEach((density, channel) => lines.current[channel]?.setAttribute("d", path(density)));
    };
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / MORPH_MS);
      const eased = 1 - Math.pow(1 - t, 4);
      paint(target.map((line, c) => line.map((d, i) => from[c][i] + (d - from[c][i]) * eased)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [stock, target]);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${stock.displayName}: red, green and blue Status M density against log exposure`}
        className="block w-full overflow-visible"
      >
        <line x1="0" x2={WIDTH} y1={HEIGHT - 1} y2={HEIGHT - 1} stroke="rgb(255 255 255 / 0.28)" />
        {CHANNELS.map((channel, i) => (
          <path
            key={channel.key}
            ref={(node) => {
              lines.current[i] = node;
            }}
            d={path(target[i])}
            fill="none"
            stroke={channel.color}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        ))}
        {CHANNELS.map((channel, i) => (
          <circle
            key={channel.key}
            ref={(node) => {
              dots.current[i] = node;
            }}
            r="4"
            fill={channel.color}
            stroke="rgb(0 0 0 / 0.55)"
            strokeWidth="1.5"
          />
        ))}
      </svg>
      <figcaption className="mt-2.5 flex items-baseline justify-between text-[12.5px] text-ink-soft">
        <span>Status M density</span>
        <span className="flex gap-3 font-mono text-[12px] tabular-nums">
          {CHANNELS.map((channel, i) => (
            <span key={channel.key} className="text-ink">
              <span style={{ color: channel.color }}>{channel.key}</span>{" "}
              <span
                ref={(node) => {
                  values.current[i] = node;
                }}
              />
            </span>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}
