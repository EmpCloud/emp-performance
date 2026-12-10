import { useEffect } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, ClipboardCheck, Clock3, FileText, PenLine, RefreshCw, Star, Users } from "lucide-react";
import { apiGet } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import type { ReviewView, ReviewCycle, PaginatedResponse } from "@emp-performance/shared";
import { formatDate } from "@/lib/utils";
import "./my-reviews.css";

const STATUSES = ["pending", "draft", "submitted"] as const;
type Status = typeof STATUSES[number];
const ICONS = { pending: Clock3, draft: PenLine, submitted: CheckCircle2 };

export function MyReviewsPage() {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const userId = user?.empcloudUserId;
  const orgId = user?.empcloudOrgId;
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "about" ? "about" : "assigned";
  const rawStatus = params.get("status");
  const status = rawStatus === "all" || STATUSES.includes(rawStatus as Status) ? rawStatus! : view === "about" ? "all" : "pending";
  const pageValue = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const update = (values: Record<string, string>) => setParams(current => {
    const next = new URLSearchParams(current);
    next.delete("page");
    Object.entries(values).forEach(([key, value]) => next.set(key, value));
    return next;
  });
  const statusLabel = (value: string) => t(`myReviews.status${value[0].toUpperCase()}${value.slice(1)}`);
  const typeLabel = (value: string) => t(`myReviews.type${value[0].toUpperCase()}${value.slice(1)}`, { defaultValue: value });
  const counts = useQuery({
    queryKey: ["my-reviews-summary", orgId, userId],
    queryFn: async () => {
      const results = await Promise.all(STATUSES.map(async value => {
        const response = await apiGet<PaginatedResponse<ReviewView>>("/reviews", { reviewer_id: userId, status: value, page: 1, perPage: 1 });
        if (!response.success || !response.data) throw new Error("Review summary unavailable");
        return [value, response.data.total] as const;
      }));
      return Object.fromEntries(results) as Record<Status, number>;
    },
    enabled: Boolean(userId && orgId), retry: 1,
  });
  const reviews = useQuery({
    queryKey: ["my-reviews-workspace", orgId, userId, view, status, page],
    queryFn: async () => {
      const response = await apiGet<PaginatedResponse<ReviewView>>("/reviews", {
        ...(view === "about" ? { employee_id: userId } : { reviewer_id: userId }),
        ...(status === "all" ? {} : { status }), page, perPage: 10, sort: "created_at", order: "desc",
      });
      if (!response.success || !response.data) throw new Error("Reviews unavailable");
      return response.data;
    },
    enabled: Boolean(userId && orgId), retry: 1,
  });
  const pager = reviews.data;
  const cycleIds = [...new Set(pager?.data.map(review => review.cycle_id) ?? [])];
  const cycles = useQueries({ queries: cycleIds.map(id => ({
    queryKey: ["my-review-cycle-label", orgId, userId, id],
    queryFn: () => apiGet<ReviewCycle>(`/review-cycles/${id}`),
    enabled: Boolean(orgId && userId), staleTime: 60_000, retry: false,
  })) });
  const cycleNames = new Map(cycleIds.map((id, index) => [id, cycles[index].data?.data?.name]));
  useEffect(() => {
    if (!reviews.isSuccess || reviews.isFetching || !pager) return;
    const lastPage = Math.max(1, pager.totalPages);
    if (page > lastPage) setParams(current => {
      const next = new URLSearchParams(current);
      next.set("page", String(lastPage));
      return next;
    }, { replace: true });
  }, [reviews.isSuccess, reviews.isFetching, pager, page, setParams]);
  const unfinished = counts.data ? counts.data.pending + counts.data.draft : 0;

  return <div className="reviews-workspace">
    <header className="reviews-heading">
      <span className="reviews-heading-icon"><ClipboardCheck aria-hidden="true" size={25} /></span>
      <div><h1>{t("myReviews.title")}</h1>
        <p role="status">{counts.isPending ? t("common.loading") : counts.isError ? t("myReviews.loadError") : unfinished ? t(unfinished > 1 ? "myReviews.pendingCountPlural" : "myReviews.pendingCountSingular", { count: unfinished }) : t("myReviews.allCaughtUp")}</p>
      </div>
    </header>
    <div className="reviews-summary">
      {STATUSES.map(value => {
        const Icon = ICONS[value];
        return <button key={value} type="button" className={`reviews-summary-card ${value}`} aria-pressed={view === "assigned" && status === value} onClick={() => update({ view: "assigned", status: value })}>
          <span className="reviews-summary-icon"><Icon size={21} aria-hidden="true" /></span>
          <span><span className="reviews-summary-label">{statusLabel(value)}</span><strong>{counts.isError || counts.isPending ? "—" : counts.data[value]}</strong></span>
          <ArrowRight className="reviews-summary-arrow" size={17} aria-hidden="true" />
        </button>;
      })}
    </div>
    {counts.isError && <div className="reviews-error" role="alert"><span>{t("myReviews.loadError")}</span><button type="button" disabled={counts.isFetching} onClick={() => void counts.refetch()}>{t("myReviews.retry")}</button></div>}
    <section className="reviews-panel" aria-labelledby="reviews-list-heading">
      <div className="reviews-toolbar">
        <div className="reviews-view-switch" role="group" aria-label={t("myReviews.title")}>
          <button type="button" aria-pressed={view === "assigned"} onClick={() => update({ view: "assigned", status: "pending" })}><ClipboardCheck size={16} aria-hidden="true" />{t("myReviews.assignedToMe")}</button>
          <button type="button" aria-pressed={view === "about"} onClick={() => update({ view: "about", status: "all" })}><Users size={16} aria-hidden="true" />{t("myReviews.reviewsAboutMe")}</button>
        </div>
        <label className="reviews-filter">{t("myReviews.filterStatus")}<select value={status} onChange={event => update({ status: event.target.value })}>
          <option value="all">{t("myReviews.allStatuses")}</option>
          {STATUSES.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select></label>
      </div>
      <div className="reviews-list-heading"><h2 id="reviews-list-heading">{view === "about" ? t("myReviews.reviewsAboutMe") : t("myReviews.assignedToMe")}</h2>
        <span role="status">{reviews.isPending ? t("common.loading") : !reviews.isError && t("myReviews.resultCount", { count: pager?.total ?? 0 })}</span>
      </div>
      {reviews.isError ? <div className="reviews-empty" role="alert"><RefreshCw size={28} aria-hidden="true" /><h3>{t("myReviews.loadError")}</h3><button type="button" className="reviews-retry" disabled={reviews.isFetching} onClick={() => void reviews.refetch()}>{t("myReviews.retry")}</button></div>
      : reviews.isPending ? <div className="reviews-empty" role="status"><span className="reviews-loader" /><p>{t("common.loading")}</p></div>
      : !pager?.data.length ? <div className="reviews-empty"><CheckCircle2 size={30} aria-hidden="true" /><h3>{t("myReviews.emptyFiltered")}</h3><p>{view === "about" ? t("myReviews.noReviewsAboutYou") : t("myReviews.emptyHint")}</p>{status !== "all" && <button type="button" className="reviews-retry" onClick={() => update({ status: "all" })}>{t("myReviews.showAll")}</button>}</div>
      : <ul className="reviews-list">{pager.data.map(review => {
        const StatusIcon = ICONS[review.status] || Clock3;
        const action = review.status === "submitted" ? "viewReview" : review.status === "draft" ? "continueReview" : "startReview";
        return <li key={review.id} className="review-row">
          <span className={`review-type-icon ${review.type}`}>{review.type === "self" ? <FileText size={21} aria-hidden="true" /> : <Users size={21} aria-hidden="true" />}</span>
          <div className="review-identity"><h3>{cycleNames.get(review.cycle_id) || typeLabel(review.type)}</h3>
            {cycleNames.get(review.cycle_id) && <span className="review-reference">{typeLabel(review.type)}</span>}
            <p>{view === "about" ? review.reviewer_anonymous ? t("myReviews.anonymousPeer") : t("myReviews.byReviewer", { id: review.reviewer_id }) : review.employee_id === userId ? t("myReviews.forYou") : t("myReviews.forEmployee", { id: review.employee_id })}</p>
          </div>
          <p className="review-date">{review.submitted_at ? t("myReviews.submittedDate", { date: formatDate(review.submitted_at) }) : t("myReviews.createdDate", { date: formatDate(review.created_at) })}</p>
          <div className="review-state"><span className={`review-status ${review.status}`}><StatusIcon size={13} aria-hidden="true" />{statusLabel(review.status)}</span>
            {review.status === "submitted" && review.overall_rating !== null && <span className="review-rating"><Star size={13} aria-hidden="true" />{t("review.ratingOutOfFive", { rating: review.overall_rating })}</span>}
          </div>
          {view === "assigned" ? <Link className={`review-action ${review.status === "submitted" ? "secondary" : ""}`} to={review.status === "submitted" ? `/reviews/${review.id}` : `/reviews/${review.id}/edit`} aria-label={`${t(`myReviews.${action}`)}: ${typeLabel(review.type)}, ${cycleNames.get(review.cycle_id) || t("myReviews.reviewCycle")}`}>{t(`myReviews.${action}`)}<ArrowRight size={15} aria-hidden="true" /></Link> : <span className="review-action-placeholder" />}
        </li>;
      })}</ul>}
      {pager && !reviews.isError && pager.totalPages > 1 && <nav className="reviews-pagination" aria-label={t("myReviews.title")}><span>{t("myReviews.pageSummary", { page: pager.page, total: pager.totalPages })}</span><div>
        <button type="button" disabled={page <= 1 || reviews.isFetching} onClick={() => update({ page: String(page - 1) })}>{t("myReviews.previous")}</button>
        <button type="button" disabled={page >= pager.totalPages || reviews.isFetching} onClick={() => update({ page: String(page + 1) })}>{t("myReviews.next")}</button>
      </div></nav>}
    </section>
  </div>;
}
