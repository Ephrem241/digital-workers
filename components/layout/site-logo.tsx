import { getPublicSettings } from "@/lib/services/public-settings";
import { Logo, type LogoProps } from "./logo";

/** The logo with the name and images saved in Settings (spec 0016). Server only. */
export async function SiteLogo(props: Omit<LogoProps, "brand">) {
  return <Logo {...props} brand={await getPublicSettings()} />;
}
