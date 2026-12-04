import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    // FR-4.7: lab result files up to 5 MB go through a Server Action.
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    // Pin the workspace root to this folder (a stray lockfile higher up the
    // directory tree otherwise confuses root detection).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // "/" is the public landing page (SRS v1.1), so it no longer redirects to
  // /dashboard. Staff use the "Staff login" button to reach /login.
};

// next-intl without i18n routing (no URL prefix): finds src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
