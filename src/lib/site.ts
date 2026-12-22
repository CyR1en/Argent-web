export const SITE_NAME = "Argent";
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "https://argent.cyr1en.dev";

export const REPO_URL = "https://github.com/CyR1en/Argent";
export const RELEASES_URL = `${REPO_URL}/releases`;
export const ISSUES_URL = `${REPO_URL}/issues`;
/** The nightly's disk image keeps one name; every push to Argent's main replaces it. */
export const NIGHTLY_DMG_URL = `${RELEASES_URL}/download/nightly/Argent-nightly.dmg`;

/** The day the privacy policy last changed, shown on its page and in the sitemap. */
export const PRIVACY_UPDATED = "2026-12-22";
