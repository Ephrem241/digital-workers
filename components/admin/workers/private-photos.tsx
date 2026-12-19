"use client";

import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { fetchPhotoLinks } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/worker-profile";

type Links = { urls: Readonly<Record<string, string>>; renew: (photoId: string) => void };
const LinksContext = createContext<Links>({ urls: {}, renew: () => {} });

/**
 * Loads links to private photos for everything inside, in one request
 * (media-view-url, admins only). Links work for 5 minutes, so an image that
 * fails asks for a new one, once.
 */
export function PrivatePhotos({ photoIds, children }: { photoIds: readonly string[]; children: ReactNode }) {
  const { getToken } = useAuth();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const wanted = photoIds.join(",");

  const load = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const links = await fetchPhotoLinks(ids, getToken);
      setUrls((old) => ({ ...old, ...links }));
    },
    [getToken],
  );

  useEffect(() => {
    const ids = wanted ? wanted.split(",").filter((id) => !asked.current.has(id)) : [];
    ids.forEach((id) => asked.current.add(id));
    void load(ids);
  }, [wanted, load]);

  const value = useMemo(() => ({ urls, renew: (id: string) => void load([id]) }), [urls, load]);
  return <LinksContext value={value}>{children}</LinksContext>;
}

/**
 * A worker photo for admins: the public copy when there is one, otherwise the
 * private original, otherwise initials. Fills its box, which sets the size.
 */
export function AdminPhoto({
  name,
  alt = "",
  photoKey = null,
  photoId = null,
  sizes,
  className,
}: {
  name: string;
  /** Empty when the name stands beside it. */
  alt?: string;
  photoKey?: string | null;
  photoId?: string | null;
  sizes: string;
  className?: string;
}) {
  const { urls, renew } = useContext(LinksContext);
  const [failed, setFailed] = useState<string | null>(null);
  const renewed = useRef(false);
  const url = photoId ? urls[photoId] : undefined;

  let content: ReactNode = initials(name);
  if (photoKey) {
    content = <Image src={photoKey} alt={alt} fill sizes={sizes} className="object-cover" />;
  } else if (photoId && url && failed !== url) {
    content = (
      // A signed, private, 5 minute link: next/image's loader would rewrite it and nothing may cache it.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt}
        className="absolute inset-0 size-full object-cover"
        onError={() => {
          setFailed(url);
          if (renewed.current) return;
          renewed.current = true;
          renew(photoId);
        }}
      />
    );
  }
  return (
    <span
      aria-hidden={alt ? undefined : true}
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-green-50 font-bold text-green-700",
        className,
      )}
    >
      {content}
    </span>
  );
}
