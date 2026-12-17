import type { Metadata } from "next";
import { Suspense } from "react";
import { FolderOpen, Plus, UsersRound } from "lucide-react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { WorkerFilters } from "@/components/admin/worker-filters";
import { WorkerList } from "@/components/admin/worker-list";
import { FormAlert } from "@/components/forms/form-alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam } from "@/lib/account";
import { searchFromParam, statusFilterFromParam, type AdminStatusFilter } from "@/lib/admin";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { listAdminCategories, listAdminWorkers } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.workers.title };

type SearchParams = Record<string, string | string[] | undefined>;

export default function AdminWorkersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = ADMIN_TEXT.workers;
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <h1 className="text-h2">{t.title}</h1>
          <p className="text-muted">{t.text}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={ROUTES.adminCategories} variant="outline" size="md" leadingIcon={<FolderOpen aria-hidden="true" />}>
            {t.categories}
          </ButtonLink>
          <ButtonLink href={ROUTES.adminNewWorker} size="md" leadingIcon={<Plus aria-hidden="true" className="size-4" />}>
            {t.add}
          </ButtonLink>
        </div>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={4} /></div>}>
        {searchParams.then((sp) => (
          <WorkersContent
            page={pageFromParam(sp.page)}
            search={searchFromParam(sp.q)}
            status={statusFilterFromParam(sp.status)}
            categorySlug={typeof sp.category === "string" && sp.category ? sp.category : null}
            deleted={sp.deleted === "1"}
          />
        ))}
      </Suspense>
    </>
  );
}

function hrefFor(params: { page: number; search: string; status: AdminStatusFilter | null; categorySlug: string | null }) {
  const q = new URLSearchParams();
  if (params.search) q.set("q", params.search);
  if (params.status) q.set("status", params.status);
  if (params.categorySlug) q.set("category", params.categorySlug);
  if (params.page > 1) q.set("page", String(params.page));
  const s = q.toString();
  return s ? `${ROUTES.adminWorkers}?${s}` : ROUTES.adminWorkers;
}

async function WorkersContent(props: {
  page: number;
  search: string;
  status: AdminStatusFilter | null;
  categorySlug: string | null;
  deleted: boolean;
}) {
  const t = ADMIN_TEXT.workers;
  const [categories, result] = await Promise.all([listAdminCategories(), listAdminWorkers(props)]);
  if (!categories || !result) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;

  const filtered = Boolean(props.search || props.status || props.categorySlug);

  return (
    <div className="flex flex-col gap-6">
      {props.deleted && <FormAlert tone="success" title={t.deleted} />}
      <WorkerFilters search={props.search} status={props.status} categorySlug={props.categorySlug} categories={categories} />
      {result.total === 0 ? (
        <Card className="flex flex-col items-start gap-4">
          <IconCircle tone="navy">
            <UsersRound />
          </IconCircle>
          <div className="flex flex-col gap-1">
            <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
            <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
          </div>
        </Card>
      ) : (
        <>
          <p className="text-small text-muted" aria-live="polite">
            {t.count(result.total)} · Page {result.page} of {result.totalPages}
          </p>
          <WorkerList workers={result.items} />
          <Pagination
            currentPage={result.page}
            totalPages={result.totalPages}
            hrefForPage={(page) => hrefFor({ ...props, page })}
          />
        </>
      )}
    </div>
  );
}
