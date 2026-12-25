import type { NextConfig } from "next";
import pkg from "./package.json";

const nextConfig: NextConfig = {
  // Shown on the Settings page (spec 0016). Written into the build: never put a secret here.
  env: {
    APP_VERSION: pkg.version,
    APP_BUILD_DATE: new Date().toISOString().slice(0, 10),
  },
  images: {
    // Worker photos are R2 object keys, resized by Cloudflare (not Vercel's
    // optimiser) through this loader; local images pass through as is.
    // Never set `unoptimized`: it would bypass the loader (spec 0004).
    loader: "custom",
    loaderFile: "./lib/media-loader.ts",
    // Fixed widths and one quality: each width is a billed unique Cloudflare
    // transformation, and the outbox purges exactly these URLs. Keep in step
    // with MEDIA_WIDTHS and MEDIA_QUALITY in lib/media.ts.
    deviceSizes: [640, 828, 1200],
    imageSizes: [96, 256, 384],
    qualities: [75],
  },
  experimental: {
    agentFeedback: true,
  },
  // PDF reports (spec 0015): pdfkit reads its own data files, and the fonts are
  // opened by path, so Next.js cannot find either on its own.
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/admin/reports/export": ["./lib/exports/fonts/*.ttf"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
