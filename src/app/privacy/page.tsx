import type { Metadata } from "next";
import React from "react";
import { Footer } from "@/components/Footer";
import { Navigation } from "@/components/Navigation";
import { ScrollThumb } from "@/components/ScrollThumb";
import { latestStableRelease } from "@/lib/release";
import { ISSUES_URL, PRIVACY_UPDATED, SITE_NAME } from "@/lib/site";

const TITLE = `Privacy — ${SITE_NAME}`;
const DESCRIPTION =
  "Argent develops your photographs on your Mac and has no accounts, analytics or telemetry. What the app and this site do send, and to whom.";

export const metadata: Metadata = {
  title: "Privacy",
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  // A page's own openGraph replaces the root's whole, its image included, so the image is named again.
  openGraph: {
    type: "website",
    url: "/privacy",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: "/opengraph-image.jpg",
        width: 1200,
        height: 630,
        alt: "Argent, a darkroom for macOS. Raw files, developed as film.",
      },
    ],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

const updated = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(
  new Date(PRIVACY_UPDATED),
);

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-ink underline decoration-white/30 underline-offset-[3px] transition-colors duration-150 hover:decoration-current"
    >
      {children}
    </a>
  );
}

/**
 * Each statement here describes what the app and the site do today. When either starts to send,
 * store or share something new, change this page and PRIVACY_UPDATED with it.
 */
const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Your photographs",
    body: (
      <>
        <p>
          Argent opens, edits and develops your files on your Mac, and saves your edits and settings
          on your own disks. It has no account to sign in to and uploads nothing. Another app can
          receive pictures from Argent only if you connect it as an agent and allow previews, as
          described below.
        </p>
        <p>
          Developed files keep the EXIF, GPS and XMP metadata of the original. If a photograph
          records where it was taken, so does the file you share.
        </p>
      </>
    ),
  },
  {
    title: "What the app connects to",
    body: (
      <>
        <p>
          Argent contacts GitHub to check for updates, to download them, and to fetch the optional
          mask and Remove models if you ask for them. GitHub receives your IP address, and an update
          check also names your version of Argent. Automatic checks are on by default; you can turn
          them off in Settings › Updates.
        </p>
        <p>
          The app sends no analytics, telemetry or crash reports. GitHub handles what it receives
          under its{" "}
          <Out href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
            privacy statement
          </Out>
          .
        </p>
      </>
    ),
  },
  {
    title: "Agents",
    body: (
      <>
        <p>
          You can let an AI app on your Mac work with Argent. This is off until you turn on Allow
          agents in Settings, and Argent asks you to approve each connection.
        </p>
        <p>
          An app you approve receives details of the open roll and its edits. If you also allow
          previews, it receives the pictures it asks for. That app, or the company behind its model,
          may keep them or send them on under its own privacy policy. You can disconnect it at any
          time.
        </p>
      </>
    ),
  },
  {
    title: "This website",
    body: (
      <p>
        The site sets no cookies and has no analytics, adverts or forms. Vercel hosts it, and
        processes your IP address and browser details to deliver the pages, under its{" "}
        <Out href="https://vercel.com/legal/privacy-notice">privacy notice</Out>. Downloads come from
        GitHub.
      </p>
    ),
  },
  {
    title: "Donations",
    body: (
      <p>
        Donations are optional and go through Stripe, which handles your payment details under its{" "}
        <Out href="https://stripe.com/privacy">privacy policy</Out>. Stripe shows Argent&apos;s
        developer who donated and how much, such as your name, email address and the amount, but
        never your full card number. Those details are used only to handle the donation.
      </p>
    ),
  },
  {
    title: "Questions and requests",
    body: (
      <>
        <p>
          Argent is made by CyR1en. To ask about this policy, or to see, correct or delete personal
          details held about you, <Out href={ISSUES_URL}>open an issue on GitHub</Out>. Issues are
          public, so leave the details themselves out and ask for a private reply.
        </p>
        <p>If this policy changes, the new version will appear here with a new date.</p>
      </>
    ),
  },
];

export default async function PrivacyPage() {
  const release = await latestStableRelease();

  return (
    <>
      <Navigation downloadHref={release.href} />
      <main className="mx-auto max-w-[1500px] px-5 pb-24 pt-36 sm:px-10 sm:pb-32 sm:pt-48 lg:px-14">
        <h1 className="max-w-[18ch] text-[clamp(2.5rem,5.6vw,4.75rem)] font-semibold leading-[1] tracking-[-0.04em]">
          Your photographs are developed on your Mac.
        </h1>
        <p className="mt-7 max-w-[52ch] text-[18px] leading-[1.55] text-ink-soft">
          Argent has no accounts, analytics or telemetry. This policy covers the app and this
          website, and names the few times either one contacts someone else.
        </p>
        <p className="mt-4 text-[14px] text-muted">
          Last updated <time dateTime={PRIVACY_UPDATED}>{updated}</time>
        </p>

        <div className="mt-16 sm:mt-24">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="grid gap-x-14 gap-y-4 border-t border-white/10 py-9 sm:py-11 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
            >
              <h2 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.025em]">{section.title}</h2>
              <div className="max-w-[66ch] space-y-4 text-[17px] leading-[1.6] text-ink-soft">{section.body}</div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
      <ScrollThumb />
    </>
  );
}
