import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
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
  async redirects() {
    // "/" has no page of its own; signed-out users are then sent to /login
    // by the proxy.
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};

export default nextConfig;
