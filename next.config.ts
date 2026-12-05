import type { NextConfig } from "next";

/**
 * Worker photos are served from the public `worker-photos` Storage bucket of
 * this project's Supabase (see lib/public-workers.ts). next/image may
 * optimise images from that bucket only: no other host or bucket.
 */
function workerPhotoPatterns(): URL[] {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return [];
  return [new URL(`${url.replace(/\/+$/, "")}/storage/v1/object/public/worker-photos/**`)];
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: workerPhotoPatterns(),
  },
  experimental: {
    agentFeedback: true,
    serverActions: {
      // Admin worker photos are up to 2 MB (lib/admin.ts PHOTO_LIMITS), plus
      // room for the multipart overhead.
      bodySizeLimit: "2.5mb",
    },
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
