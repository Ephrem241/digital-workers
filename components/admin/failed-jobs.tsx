import { FormAlert } from "@/components/forms/form-alert";
import { formatAccountDate } from "@/lib/account";
import { ADMIN_TEXT } from "@/lib/constants";
import type { FailedJob } from "@/lib/services/admin";

/** Background jobs that stopped retrying. Nothing is shown when there are none. */
export function FailedJobs({ jobs }: { jobs: readonly FailedJob[] }) {
  if (jobs.length === 0) return null;
  const t = ADMIN_TEXT.dashboard.failedJobs;
  return (
    <section aria-labelledby="failed-jobs-title" className="flex flex-col gap-3">
      <FormAlert tone="error" title={t.title}>
        {t.text}
      </FormAlert>
      <h2 id="failed-jobs-title" className="sr-only">
        {t.title}
      </h2>
      <ul className="flex flex-col gap-2">
        {jobs.map((job) => (
          <li key={job.id} className="flex flex-col gap-1 rounded-card border border-border bg-surface p-4 text-small">
            <p className="font-semibold text-navy">{t.kind[job.kind] ?? job.kind}</p>
            {job.subject && <p className="break-all text-muted">{job.subject}</p>}
            <p className="text-text">{job.lastError ?? t.noError}</p>
            <p className="text-muted">
              {t.attempts(job.attempts)}
              {job.updatedAt && ` · ${t.lastTry(formatAccountDate(job.updatedAt))}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
