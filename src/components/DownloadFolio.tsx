import React from "react";
import type { StableRelease } from "@/lib/release";
import { REPO_URL } from "@/lib/site";
import { DownloadGlyph } from "./DownloadGlyph";
import { LatentBackdrop } from "./LatentBackdrop";
import { LayeredIcon } from "./LayeredIcon";
import { ReleaseNote } from "./ReleaseNote";

/** The close: the download over the app's own Latent image, the safelight rising behind it. */
export function DownloadFolio({ release }: { release: StableRelease }) {
  return (
    <section
      id="download"
      aria-labelledby="download-title"
      className="relative flex min-h-svh items-center justify-center overflow-hidden px-5 py-28"
    >
      <LatentBackdrop />
      <div data-backdrop-calm className="relative flex max-w-[52rem] flex-col items-center text-center">
        <LayeredIcon size={132} />
        <h2
          id="download-title"
          className="mt-12 text-[clamp(2.75rem,7.1vw,6rem)] font-semibold leading-[0.98] tracking-[-0.04em]"
        >
          A digital roll.
          <br />A film finish.
        </h2>
        <p className="mt-7 max-w-[40ch] text-[18px] leading-[1.5] text-ink-soft">
          Open source, notarized by Apple, and developed entirely on your Mac.
        </p>
        <a href={release.href} className="button-primary mt-9 h-[56px] px-8 text-[17px]">
          Download Argent
          <DownloadGlyph />
        </a>
        <ReleaseNote version={release.version} className="mt-4" />
        <p className="mt-8 text-[14px] leading-[1.6] text-muted">
          Requires macOS 27 and Apple silicon. Licensed under Apache 2.0.{" "}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-ink-soft underline decoration-white/30 underline-offset-[3px] transition-colors duration-150 hover:text-ink hover:decoration-current"
          >
            Source on GitHub
          </a>
        </p>
      </div>
    </section>
  );
}
