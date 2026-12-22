import Link from "next/link";
import React from "react";
import { REPO_URL, RELEASES_URL } from "@/lib/site";
import { ArgentMark } from "./ArgentMark";

const LINKS = [
  { label: "All releases", href: RELEASES_URL },
  { label: "Inside the film model", href: `${REPO_URL}/blob/main/bake/README.md` },
  { label: "Notices & licences", href: `${REPO_URL}/blob/main/NOTICE` },
];

const LINK_CLASS = "transition-colors duration-150 hover:text-ink hover:underline";

export function Footer() {
  return (
    <footer className="relative bg-ground py-14 text-[13px] leading-[1.65] text-muted">
      <div className="mx-auto max-w-[1500px] px-5 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <ArgentMark size={22} />
            <span className="text-[16px] font-semibold text-ink">Argent</span>
            <span>Apache License 2.0</span>
          </div>

          <nav aria-label="Project" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className={LINK_CLASS}
              >
                {link.label}
              </a>
            ))}
            <Link href="/privacy" className={LINK_CLASS}>
              Privacy
            </Link>
          </nav>
        </div>

        <p className="mt-7 max-w-[100ch] text-[12.5px] leading-[1.7]">
          Built with DINOv3. Subject, Background, Sky, and Remove use optional
          models under their own non-commercial terms. Kodak, Portra, Ektar, Gold,
          ColorPlus, UltraMax, and Vision3 are trademarks of Eastman Kodak
          Company. Fujifilm, Fujicolor, Pro 400H, C200, and Superia are
          trademarks of FUJIFILM Corporation. CineStill is a trademark of
          CineStill Film. Sony is a trademark of Sony Group Corporation. Argent
          is not affiliated with or endorsed by any of them; a stock&apos;s name
          identifies which film&apos;s published datasheets its model follows.
        </p>
      </div>
    </footer>
  );
}
