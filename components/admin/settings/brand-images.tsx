"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Logo, LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { BRAND_SLOTS, type AdminSettings, type BrandSlot } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { MEDIA_UPLOAD } from "@/lib/media";
import { setBrandImage } from "@/lib/services/admin-settings-actions";
import { cn } from "@/lib/utils";
import { ActionDialog } from "./confirm-controls";
import { useImageUpload } from "./use-image-upload";

const t = ADMIN_TEXT.settings.logo;

export function BrandImages({ settings: s }: { settings: Pick<AdminSettings, "name" | "logoKey" | "logoDarkKey" | "faviconKey"> }) {
  const keys: Record<BrandSlot, string | null> = { logo: s.logoKey, logo_dark: s.logoDarkKey, favicon: s.faviconKey };
  return (
    <ul className="flex flex-col gap-5">
      {BRAND_SLOTS.map((slot) => (
        <BrandImage key={slot} slot={slot} imageKey={keys[slot]} brand={s} />
      ))}
    </ul>
  );
}

function BrandImage({
  slot,
  imageKey,
  brand,
}: {
  slot: BrandSlot;
  imageKey: string | null;
  brand: Pick<AdminSettings, "name" | "logoKey" | "logoDarkKey">;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState(false);
  const { upload, percent, error } = useImageUpload({ purpose: "brand" }, slot, (key) => setBrandImage(slot, key));
  const name = t.slots[slot];
  const dark = slot === "logo_dark";

  return (
    <li className="flex flex-col gap-2.5">
      <p className="text-small font-semibold text-navy">
        {name}
        {!imageKey && <span className="font-normal text-text"> · {t.builtIn}</span>}
      </p>
      <div
        className={cn(
          "flex items-center justify-center rounded-control border-[1.5px] border-dashed border-border p-4",
          slot === "favicon" ? "min-h-18" : "min-h-28",
          dark ? "bg-navy" : "bg-surface",
        )}
      >
        {slot !== "favicon" ? (
          <Logo theme={dark ? "dark" : "light"} brand={brand} className="origin-center scale-125" />
        ) : imageKey ? (
          <Image src={imageKey} alt={name} width={96} height={96} className="size-10 object-contain" />
        ) : (
          <LogoMark />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          leadingIcon={<ImageUp aria-hidden="true" />}
          aria-label={t.changeLabel(name)}
          disabled={percent !== null}
          onClick={() => inputRef.current?.click()}
        >
          {t.change}
        </Button>
        {imageKey && (
          <Button
            size="sm"
            variant="danger"
            leadingIcon={<Trash2 aria-hidden="true" />}
            aria-label={t.removeLabel(name)}
            disabled={percent !== null}
            onClick={() => setRemoving(true)}
          >
            {t.remove}
          </Button>
        )}
        <span role="status" className="text-small text-text">
          {percent !== null && t.uploading(percent)}
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={MEDIA_UPLOAD.types.join(",")}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) upload(file);
        }}
      />
      {error && <FormAlert tone="error" title={error} />}
      {removing && (
        <ActionDialog
          ask={{ title: t.removeTitle(name), text: t.removeText, label: t.remove, danger: true }}
          action={() => setBrandImage(slot, null)}
          onClose={() => setRemoving(false)}
        />
      )}
    </li>
  );
}
