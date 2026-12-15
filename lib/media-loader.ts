"use client";

import { mediaLoaderUrl } from "./media";

/**
 * Global next/image loader (next.config.ts `images.loaderFile`). Worker
 * photos are R2 object keys; Cloudflare resizes them when
 * NEXT_PUBLIC_MEDIA_RESIZE=on. Local images ("/...") pass through.
 * Both variables are public and inlined at build time.
 */
export default function mediaLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  return mediaLoaderUrl(
    { src, width, quality },
    { baseUrl: process.env.NEXT_PUBLIC_MEDIA_BASE_URL, resize: process.env.NEXT_PUBLIC_MEDIA_RESIZE },
  );
}
