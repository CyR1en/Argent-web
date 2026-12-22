"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { glassMap, refractsBackdrop } from "@/lib/glass";

interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Width of the bent rim, in pixels. */
  bevel?: number;
  blur?: number;
}

/**
 * Regular Liquid Glass for page chrome. Every browser gets the frost and the lit rim. Where a
 * backdrop can run through an SVG filter the rim also bends what passes behind it, by a map
 * computed for this element's own size.
 */
export function GlassSurface({ bevel = 18, blur = 9, className = "", style, children, ...rest }: GlassSurfaceProps) {
  const id = `glass${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ref = useRef<HTMLDivElement | null>(null);
  const [lens, setLens] = useState<{ url: string; scale: number; width: number; height: number } | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !refractsBackdrop()) return;
    if (window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const width = element.offsetWidth;
        const height = element.offsetHeight;
        const map = glassMap(width, height, parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, bevel);
        setLens(map && { ...map, width, height });
      }, 60);
    });
    observer.observe(element);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [bevel]);

  return (
    <div
      ref={ref}
      {...rest}
      className={`glass ${className}`}
      style={{ ...style, ...(lens && ({ "--refract": `url(#${id})` } as React.CSSProperties)) }}
    >
      {lens && (
        <svg aria-hidden="true" width="0" height="0" className="absolute">
          <filter
            id={id}
            x="0"
            y="0"
            width={lens.width}
            height={lens.height}
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={lens.url} width={lens.width} height={lens.height} preserveAspectRatio="none" result="map" />
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="frost" />
            <feDisplacementMap in="frost" in2="map" scale={lens.scale * 1.6} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </div>
  );
}
