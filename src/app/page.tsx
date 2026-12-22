import React from "react";
import { preload } from "react-dom";
import { Darkroom } from "@/components/Darkroom";
import { DownloadFolio } from "@/components/DownloadFolio";
import { Footer } from "@/components/Footer";
import { LayerStack } from "@/components/LayerStack";
import { Navigation } from "@/components/Navigation";
import { ScrollThumb } from "@/components/ScrollThumb";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Workflow } from "@/components/Workflow";
import { PLATES } from "@/data/plates";
import { latestStableRelease } from "@/lib/release";

export default async function HomePage() {
  const release = await latestStableRelease();
  // The opening is drawn from this one, and only a script would otherwise ask for it.
  preload(PLATES.alpine.texture, { as: "image", fetchPriority: "high" });

  return (
    <>
      <SmoothScroll />
      <Navigation downloadHref={release.href} />
      <main>
        <Darkroom release={release} />
        <LayerStack />
        <Workflow />
        <DownloadFolio release={release} />
      </main>
      <Footer />
      <ScrollThumb />
    </>
  );
}
