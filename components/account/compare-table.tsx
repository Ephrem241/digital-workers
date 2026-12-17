import type { ReactNode } from "react";
import { BadgeCheck, BriefcaseBusiness, CalendarCheck, Globe, MapPin, Star, Tag, UserRound, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { iconButtonClasses } from "@/components/ui/icon-button";
import type { SavedWorker } from "@/lib/account";
import { ACCOUNT_TEXT, PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { FocusLink } from "./focus-link";
import { WorkerAvatar } from "./worker-avatar";

const t = ACCOUNT_TEXT.compare;
const f = ACCOUNT_TEXT.favorites;

const listText = (items: readonly string[]) => (items.length > 0 ? items.join(", ") : t.notListed);

type Row = { key: keyof typeof t.rows; icon: ReactNode; value: (w: SavedWorker) => ReactNode };

const ROWS: readonly Row[] = [
  { key: "profession", icon: <UserRound />, value: (w) => w.profession },
  { key: "experience", icon: <BriefcaseBusiness />, value: (w) => t.experience(w.yearsExperience) },
  { key: "location", icon: <MapPin />, value: (w) => w.location },
  { key: "skills", icon: <Star />, value: (w) => listText(w.skills) },
  { key: "languages", icon: <Globe />, value: (w) => listText(w.languages) },
  {
    key: "availability",
    icon: <CalendarCheck />,
    value: (w) => (w.availability ? PROFILE_TEXT.availability[w.availability] : t.notListed),
  },
  {
    key: "price",
    icon: <Tag />,
    value: (w) => (
      <span className="text-body font-bold whitespace-nowrap text-green tabular-nums">
        {formatEtb(w.unlockPriceSantim)}
      </span>
    ),
  },
];

const CELL = "border-border not-last:border-r md:border-l md:not-last:border-r-0";

// Buttons share a third of a phone's width: smaller text, and they may wrap.
const ACTION =
  "md:px-2 max-md:h-auto max-md:min-h-11 max-md:px-1 max-md:py-1.5 max-md:text-caption max-md:font-semibold max-md:whitespace-normal max-md:text-center";

/**
 * Two or three workers side by side, with public details only: never a phone
 * number, and no ratings (there is no rating data).
 *
 * One table at every size. On phones the label column is left out and each
 * cell carries its own label above the value, so three columns fit 375 px
 * without sideways scrolling.
 */
export function CompareTable({
  workers,
  removeHref,
}: {
  workers: readonly SavedWorker[];
  removeHref: (workerId: string) => string;
}) {
  return (
    <div id="comparison" className="relative scroll-mt-6 overflow-hidden rounded-card border border-border">
      <table className="w-full table-fixed border-collapse text-left text-small text-text">
        <caption className="sr-only">{t.caption}</caption>
        <thead>
          <tr className="border-b border-border bg-navy-50">
            <td className="max-md:hidden md:w-40" />
            {workers.map((w) => (
              <th key={w.workerId} scope="col" className={`relative px-1.5 pt-4 pb-2 align-top font-normal md:p-4 ${CELL}`}>
                <div className="flex flex-col items-start gap-2 2xl:flex-row 2xl:items-center 2xl:gap-4">
                  <WorkerAvatar name={w.displayName} photo={w.photo} size="lg" />
                  <div className="flex max-w-full min-w-0 flex-col items-start gap-1">
                    <span className="max-w-full text-body font-bold break-words text-navy">{w.displayName}</span>
                    {w.verified && (
                      <Badge tone="success" icon={<BadgeCheck />} className="max-md:gap-1 max-md:px-2">
                        {ACCOUNT_TEXT.contactActions.verified}
                      </Badge>
                    )}
                  </div>
                </div>
                <FocusLink
                  href={removeHref(w.workerId)}
                  focusId="compare-title"
                  aria-label={t.removeOf(w.displayName)}
                  className={iconButtonClasses({ tone: "ghost", size: "sm", className: "absolute top-1 right-1" })}
                >
                  <X aria-hidden="true" />
                </FocusLink>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key} className="border-b border-border">
              <th scope="row" className="px-4 py-3 align-top font-semibold text-navy max-md:hidden">
                <span className="flex items-center gap-2.5 [&_svg]:size-4.5 [&_svg]:shrink-0">
                  <span aria-hidden="true" className="contents">
                    {row.icon}
                  </span>
                  {t.rows[row.key]}
                </span>
              </th>
              {workers.map((w) => (
                <td key={w.workerId} className={`px-1.5 py-2 align-top break-words md:px-4 md:py-3 ${CELL}`}>
                  <span className="mb-0.5 block text-caption text-muted md:hidden">
                    {t.rows[row.key]}
                  </span>
                  {row.value(w)}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="max-md:hidden">
              <span className="sr-only">{t.rows.actions}</span>
            </th>
            {workers.map((w) => (
              <td key={w.workerId} className={`px-1.5 py-2 align-top md:p-4 ${CELL}`}>
                <div className="flex flex-col gap-2">
                  <ButtonLink
                    href={ROUTES.workerContact(w.workerId)}
                    size="sm"
                    fullWidth
                    aria-label={w.hasContact ? f.viewContactOf(w.displayName) : f.unlockOf(w.displayName)}
                    className={ACTION}
                  >
                    {w.hasContact ? f.viewContact : f.unlock}
                  </ButtonLink>
                  <ButtonLink
                    href={ROUTES.worker(w.workerId)}
                    variant="outline"
                    size="sm"
                    fullWidth
                    aria-label={f.viewProfileOf(w.displayName)}
                    className={ACTION}
                  >
                    {f.viewProfile}
                  </ButtonLink>
                </div>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
