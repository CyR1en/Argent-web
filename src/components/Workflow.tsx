import React from "react";
import { ExposureBench } from "./ExposureBench";

const STEPS = [
  {
    title: "Rolls",
    keys: "⌘O",
    copy: "Open a folder of Sony .ARW files in place, or copy frames from a card into chronological rolls.",
  },
  {
    title: "Adjust",
    keys: "Space",
    copy: "Work over the full-bleed frame with a live histogram, a calibrated exposure ruler and optional masks. Hold Space for the neutral RAW.",
  },
  {
    title: "Develop",
    keys: "⌘D",
    copy: "Write JPEG, HEIC or 16-bit TIFF in sRGB, Display P3 or Adobe RGB with EXIF, GPS and XMP intact. Source RAW files stay untouched.",
  },
];

/** Working in Argent: one frame to try the controls on, then the three steps of a roll. */
export function Workflow() {
  return (
    <section id="workflow" aria-labelledby="workflow-title" className="relative pb-28 pt-28 sm:pb-40 sm:pt-44">
      <div className="mx-auto max-w-[1500px] px-3 sm:px-6">
        <div className="flex flex-col gap-5 px-2 sm:px-4 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <h2
            id="workflow-title"
            className="max-w-[12ch] text-[clamp(2.2rem,4.6vw,4rem)] font-semibold leading-[1] tracking-[-0.038em]"
          >
            Built around the roll.
          </h2>
          <p className="max-w-[42ch] text-[17px] leading-[1.55] text-muted">
            Non-destructive recipes autosave per frame, and a stopped batch develop picks right
            back up.
          </p>
        </div>

        <div className="mt-10 sm:mt-14">
          <ExposureBench />
        </div>

        <ol className="mt-14 grid gap-x-14 gap-y-10 px-2 sm:px-4 md:grid-cols-3 lg:mt-16 lg:px-8">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3 className="flex items-center gap-3 text-[24px] font-semibold tracking-[-0.025em]">
                {step.title}
                <kbd className="rounded-[8px] bg-white/10 px-2 py-0.5 font-mono text-[12.5px] font-normal tracking-normal text-ink-soft">
                  {step.keys}
                </kbd>
              </h3>
              <p className="mt-2.5 max-w-[44ch] text-[16px] leading-[1.6] text-muted">{step.copy}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
