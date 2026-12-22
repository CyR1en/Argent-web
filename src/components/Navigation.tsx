"use client";

import { usePathname } from "next/navigation";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { onScrollFrame } from "@/lib/scroll";
import { REPO_URL } from "@/lib/site";
import { ArgentMark } from "./ArgentMark";
import { GlassSurface } from "./GlassSurface";

const SECTIONS = [
  { id: "stocks", label: "Stocks" },
  { id: "optical-model", label: "Film model" },
  { id: "workflow", label: "Workflow" },
];

/**
 * One floating glass capsule. A lighter fill marks the section in view and slides between links;
 * glass never sits on glass. Download turns amber only once the opening's own button has gone,
 * so a view has one tinted action.
 */
export function Navigation({ downloadHref }: { downloadHref: string }) {
  const isHome = usePathname() === "/";
  const [current, setCurrent] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const listRef = useRef<HTMLUListElement | null>(null);
  const markerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const sections = SECTIONS.map(({ id }) => document.getElementById(id)).filter((element) => element !== null);
    const closing = document.getElementById("download");
    return onScrollFrame(() => {
      const viewport = window.innerHeight;
      const middle = viewport / 2;
      const inView = sections.find((section) => {
        const rect = section.getBoundingClientRect();
        return rect.top <= middle && rect.bottom > middle;
      });
      const beforeClose = !closing || closing.getBoundingClientRect().top > middle;
      const left = window.scrollY > viewport * 0.3;
      return () => {
        setCurrent(inView?.id ?? null);
        setPast(left && beforeClose);
      };
    });
  }, []);

  useLayoutEffect(() => {
    const marker = markerRef.current;
    const link = listRef.current?.querySelector<HTMLElement>("[aria-current]");
    if (!marker) return;
    if (!link) {
      marker.style.opacity = "0";
      return;
    }
    marker.style.opacity = "1";
    marker.style.width = `${link.offsetWidth}px`;
    marker.style.transform = `translateX(${link.offsetLeft}px)`;
  }, [current]);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 sm:top-4">
      <GlassSurface className="pointer-events-auto flex h-[52px] items-center gap-1 rounded-full p-1.5 pl-2">
        <a
          href={isHome ? "#top" : "/"}
          className="inline-flex h-10 items-center gap-2 rounded-full pl-1 pr-3 text-ink"
          aria-label={isHome ? "Argent, back to the top" : "Argent, home"}
        >
          <ArgentMark size={30} />
          <span className="text-[17px] font-semibold tracking-[-0.022em]">Argent</span>
        </a>

        <nav aria-label="Primary" className="relative hidden sm:block">
          <span
            ref={markerRef}
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-full bg-white/14 opacity-0 transition-[transform,width,opacity] duration-500 ease-out-expo"
          />
          <ul ref={listRef} className="relative flex">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`${isHome ? "" : "/"}#${section.id}`}
                  aria-current={current === section.id ? "location" : undefined}
                  className="relative flex h-10 items-center rounded-full px-4 text-[14.5px] font-medium text-ink/80 transition-colors duration-200 hover:text-ink aria-[current]:text-ink"
                >
                  {section.label}
                </a>
              </li>
            ))}
            <li className="hidden md:block">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="relative flex h-10 items-center rounded-full px-4 text-[14.5px] font-medium text-ink/80 transition-colors duration-200 hover:text-ink"
              >
                GitHub
              </a>
            </li>
          </ul>
        </nav>

        <a
          href={downloadHref}
          data-tinted={past}
          className="ml-1 inline-flex h-10 items-center rounded-full bg-white/14 px-[18px] text-[14.5px] font-semibold text-ink transition-[background-color,color,scale] duration-300 ease-out hover:bg-white/22 active:scale-[0.97] data-[tinted=true]:bg-amber data-[tinted=true]:text-[#16130a] data-[tinted=true]:hover:bg-[#ffd467]"
        >
          Download
        </a>
      </GlassSurface>
    </header>
  );
}
