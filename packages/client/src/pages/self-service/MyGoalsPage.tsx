import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Target,
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Search, CalendarDays, AlertCircle, CheckCircle2, TrendingUp,
} from "lucide-react";
import toast from "react-hot-toast";
import { apiGet, apiPost } from "@/api/client";
import { invalidateGoalQueries } from "@/api/goal-cache";
import { StatusBadge } from "@/components/StatusBadge";
import { cn, formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/auth-store";
import type {
  Goal,
  KeyResult,
  PaginatedResponse,
} from "@emp-performance/shared";
import "./my-goals.css";

const STATUS_COLORS: Record<string, string> = {
  not_started: "bg-gray-100 text-gray-700",
  in_progress: "bg-blue-100 text-blue-700",
  at_risk: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const STATUS_LABEL_KEYS: Record<string, string> = {
  not_started: "dashboard.status.notStarted",
  in_progress: "dashboard.status.inProgress",
  at_risk: "dashboard.status.atRisk",
  completed: "dashboard.status.completed",
  cancelled: "dashboard.status.cancelled",
};

function ProgressBar({ value, className, label }: { value: number; className?: string; label: string }) {
  const safeValue = Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : 0;
  const color =
    value >= 75
      ? "bg-green-500"
      : value >= 40
        ? "bg-blue-500"
        : value > 0
          ? "bg-amber-500"
          : "bg-gray-300";

  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={safeValue} className={cn("goal-progress-track h-2 w-full rounded-full bg-gray-200", className)}>
      <div
        className={cn("h-2 rounded-full transition-all", color)}
        style={{ width: `${safeValue}%` }}
      />
    </div>
  );
}

interface GoalWithKRs extends Goal {
  key_results?: KeyResult[];
}

function GoalRow({ goal }: { goal: GoalWithKRs }) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [showCheckIn, setShowCheckIn] = useState<string | null>(null);
  const [checkInValue, setCheckInValue] = useState("");
  const [checkInNotes, setCheckInNotes] = useState("");
  const queryClient = useQueryClient();
  const user = useAuthStore(state => state.user);
  const detail = useQuery({
    queryKey: ["goal-detail", user?.empcloudOrgId, user?.empcloudUserId, goal.id],
    queryFn: async () => {
      const result = await apiGet<GoalWithKRs>(`/goals/${goal.id}`);
      if (!result.success || !result.data) throw new Error("Goal details unavailable");
      return result;
    },
    enabled: expanded && !goal.key_results,
  });
  const keyResults = goal.key_results ?? detail.data?.data?.key_results;
  const overdue = goal.due_date && !["completed", "cancelled"].includes(goal.status) && goal.due_date.slice(0,10) < new Intl.DateTimeFormat("en-CA").format(new Date());

  const checkInMutation = useMutation({
    mutationFn: (body: any) => apiPost(`/goals/${goal.id}/check-in`, body),
    onSuccess: async () => {
      await invalidateGoalQueries(queryClient);
      setShowCheckIn(null);
      setCheckInValue("");
      setCheckInNotes("");
    },
    onError: () => toast.error(t("myGoals.checkInError")),
  });

  return (
    <div className="personal-goal-row rounded-lg border border-gray-200 bg-white p-4" data-status={goal.status}>
      <div className="goal-row-content flex items-start gap-3">
        <button
          onClick={() => setExpanded(!expanded)}
          aria-label={t("myGoals.toggleResults", { title: goal.title })}
          aria-expanded={expanded}
          aria-controls={`goal-results-${goal.id}`}
          className="goal-expand mt-0.5 shrink-0 text-gray-400 hover:text-gray-600"
        >
          {expanded ? (
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          ) : (
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="goal-title-line flex items-center gap-2 flex-wrap">
            <Link
              to={`/my/goals/${goal.id}`}
              className="text-sm font-semibold text-gray-900 hover:text-brand-600"
            >
              {goal.title}
            </Link>
            <StatusBadge colorClass={STATUS_COLORS[goal.status]}>
              {t(STATUS_LABEL_KEYS[goal.status] || "dashboard.status.notStarted")}
            </StatusBadge>
          </div>

          <div className="goal-progress-line mt-2 flex items-center gap-3">
            <div className="flex-1 max-w-sm">
              <ProgressBar value={goal.progress} label={goal.title} />
            </div>
            <span className="text-xs font-medium text-gray-600">{goal.progress}%</span>
            {goal.due_date && (
              <span className={cn("goal-due text-xs text-gray-400", overdue && "overdue")}>
                <CalendarDays size={13} aria-hidden="true" />
                {t("myGoals.dueDate", { date: formatDate(goal.due_date, i18n.resolvedLanguage) })}
                {overdue && <span className="goal-overdue-label">{t("myGoals.overdue")}</span>}
              </span>
            )}
          </div>

          {expanded && (
            <div id={`goal-results-${goal.id}`} className="goal-key-results mt-3 space-y-2 border-t border-gray-100 pt-3">
              {detail.isLoading ? <p role="status">{t("myGoals.loading")}</p> : detail.isError ? <div role="alert"><p>{t("myGoals.loadError")}</p><button type="button" onClick={() => void detail.refetch()}>{t("myReviews.retry")}</button></div> : keyResults && keyResults.length > 0 ? (
                keyResults.map((kr) => {
                  const krProgress =
                    kr.target_value > 0
                      ? Math.min(100, Math.round((kr.current_value / kr.target_value) * 100))
                      : 0;

                  return (
                    <div key={kr.id}>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-700">{kr.title}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <ProgressBar value={krProgress} label={kr.title} className="h-1.5 flex-1" />
                            <span className="shrink-0 text-xs text-gray-500">
                              {kr.current_value}/{kr.target_value}
                              {kr.unit ? ` ${kr.unit}` : ""}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setShowCheckIn(showCheckIn === kr.id ? null : kr.id)
                          }
                          className="shrink-0 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
                        >
                          {t("myGoals.checkIn")}
                        </button>
                      </div>

                      {showCheckIn === kr.id && (
                        <div className="mt-2 ml-0 rounded-lg bg-gray-50 p-3 space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              aria-label={t("myGoals.newValue")}
                              placeholder={t("myGoals.newValue")}
                              value={checkInValue}
                              onChange={(e) => setCheckInValue(e.target.value)}
                              className="w-28 rounded border border-gray-300 px-2 py-1 text-xs focus:border-brand-500 focus:outline-none"
                            />
                            <span className="text-xs text-gray-400 self-center">
                              {t("myGoals.ofTarget", { target: kr.target_value })}
                              {kr.unit ? ` ${kr.unit}` : ""}
                            </span>
                          </div>
                          <textarea
                            aria-label={t("myGoals.notesOptional")}
                            placeholder={t("myGoals.notesOptional")}
                            value={checkInNotes}
                            onChange={(e) => setCheckInNotes(e.target.value)}
                            rows={2}
                            className="w-full rounded border border-gray-300 px-2 py-1 text-xs focus:border-brand-500 focus:outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                const newValue = Number(checkInValue);
                                const progress =
                                  kr.target_value > 0
                                    ? Math.min(
                                        100,
                                        Math.round((newValue / kr.target_value) * 100),
                                      )
                                    : 0;
                                checkInMutation.mutate({
                                  progress,
                                  notes: checkInNotes || undefined,
                                  key_result_id: kr.id,
                                  current_value: newValue,
                                });
                              }}
                              disabled={!checkInValue || checkInMutation.isPending}
                              className="rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                            >
                              {checkInMutation.isPending ? t("myGoals.saving") : t("common.save")}
                            </button>
                            <button
                              onClick={() => setShowCheckIn(null)}
                              className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
                            >
                              {t("common.cancel")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-gray-400">
                  {t("myGoals.noKeyResults")}{" "}
                  <Link to={`/my/goals/${goal.id}`} className="text-brand-600 hover:underline">
                    {t("myGoals.addKeyResults")}
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
        <Link to={`/my/goals/${goal.id}`} className="goal-view-link" aria-label={`${t("myGoals.viewGoal")}: ${goal.title}`}><ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
    </div>
  );
}

export function MyGoalsPage() {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params, setParams] = useSearchParams();
  const statuses = ["not_started", "in_progress", "at_risk", "completed", "cancelled"];
  const selected = params.get("status") || "all";
  const status = statuses.includes(selected) ? selected : "all";
  const search = params.get("search") || "";
  const pageValue = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => setSearchInput(search), [search]);
  const update = (values: Record<string, string>) => setParams(current => {
    const next = new URLSearchParams(current); next.delete("page");
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    return next;
  });
  const query = useQuery({
    queryKey: ["my-goals", user?.empcloudOrgId, user?.empcloudUserId, page, status, search],
    queryFn: async () => {
      const result = await apiGet<PaginatedResponse<GoalWithKRs>>("/goals", {
        page, perPage: 10, employeeId: user?.empcloudUserId,
        ...(status === "all" ? {} : { status }), search: search || undefined,
      });
      if (!result.success || !result.data) throw new Error("Goals unavailable");
      return result.data;
    },
    enabled: Boolean(user?.empcloudUserId && user?.empcloudOrgId), retry: 1,
  });
  const summary = useQuery({
    queryKey: ["my-goals", "summary", user?.empcloudOrgId, user?.empcloudUserId],
    queryFn: async () => {
      const values = await Promise.all(["all", "in_progress", "at_risk", "completed"].map(async value => {
        const result = await apiGet<PaginatedResponse<Goal>>("/goals", { page: 1, perPage: 1, employeeId: user?.empcloudUserId, ...(value === "all" ? {} : { status: value }) });
        if (!result.success || !result.data) throw new Error("Goal summary unavailable");
        return [value, result.data.total] as const;
      }));
      return Object.fromEntries(values);
    },
    enabled: Boolean(user?.empcloudUserId && user?.empcloudOrgId), retry: 1,
  });
  const pagination = query.data;
  useEffect(() => {
    if (!query.isSuccess || query.isFetching || !pagination) return;
    const lastPage = Math.max(1, pagination.totalPages);
    if (page > lastPage) setParams(current => {
      const next = new URLSearchParams(current); next.set("page", String(lastPage)); return next;
    }, { replace: true });
  }, [query.isSuccess, query.isFetching, pagination, page, setParams]);
  return <div className="goals-workspace">
    <header className="goals-heading"><span className="goals-heading-icon"><Target size={25} aria-hidden="true" /></span>
      <div><h1>{t("myGoals.title")}</h1><p>{t("myGoals.subtitle")}</p></div>
      <Link to="/goals/new" className="goals-create"><Plus size={16} aria-hidden="true" />{t("myGoals.createGoal")}</Link>
    </header>
    <div className="goals-summary">
      {[{ value: "all", label: "myGoals.totalGoals", icon: Target }, { value: "in_progress", label: STATUS_LABEL_KEYS.in_progress, icon: TrendingUp }, { value: "at_risk", label: STATUS_LABEL_KEYS.at_risk, icon: AlertCircle }, { value: "completed", label: STATUS_LABEL_KEYS.completed, icon: CheckCircle2 }].map(item => <button type="button" key={item.value} className={`goals-summary-card ${item.value}`} aria-pressed={status === item.value} onClick={() => update({ status: item.value })}>
        <span className="goals-summary-icon"><item.icon size={20} aria-hidden="true" /></span><span><span>{t(item.label)}</span><strong>{summary.isPending || summary.isError ? "\u2014" : summary.data[item.value]}</strong></span>
      </button>)}
    </div>
    {summary.isError && <div className="goals-notice" role="alert">{t("myGoals.loadError")}<button type="button" disabled={summary.isFetching} onClick={() => void summary.refetch()}>{t("myReviews.retry")}</button></div>}
    <section className="goals-panel" aria-labelledby="personal-goals-heading">
      <div className="goals-toolbar">
        <form role="search" onSubmit={event => { event.preventDefault(); update({ search: searchInput.trim() }); }}>
          <label className="goals-search"><Search size={16} aria-hidden="true" /><input name="goal-search" aria-label={t("myGoals.search")} placeholder={t("myGoals.search")} value={searchInput} onChange={event => setSearchInput(event.target.value)} /><button type="submit">{t("myGoals.searchAction")}</button></label>
        </form>
        <label className="goals-filter">{t("myReviews.filterStatus")}<select value={status} onChange={event => update({ status: event.target.value })}><option value="all">{t("myReviews.allStatuses")}</option>{statuses.map(value => <option key={value} value={value}>{t(STATUS_LABEL_KEYS[value])}</option>)}</select></label>
      </div>
      <div className="goals-list-title"><h2 id="personal-goals-heading">{t("myGoals.title")}</h2><span role="status">{query.isPending ? t("myGoals.loading") : !query.isError && t("myGoals.resultCount", { count: pagination?.total ?? 0 })}</span></div>
      {query.isError ? <div className="goals-empty" role="alert"><AlertCircle size={28} aria-hidden="true" /><h3>{t("myGoals.loadError")}</h3><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("myReviews.retry")}</button></div>
      : query.isPending ? <div className="goals-empty" role="status">{t("myGoals.loading")}</div>
      : !pagination?.data.length ? <div className="goals-empty"><Target size={30} aria-hidden="true" /><h3>{t(search || status !== "all" ? "myGoals.noMatches" : "myGoals.emptyTitle")}</h3><p>{t(search || status !== "all" ? "myGoals.adjustFilters" : "myGoals.emptyDescription")}</p>{search || status !== "all" ? <button type="button" onClick={() => update({ status: "all", search: "" })}>{t("myGoals.clearFilters")}</button> : <Link to="/goals/new">{t("myGoals.createAGoal")}</Link>}</div>
      : <div className="personal-goals-list">{pagination.data.map(goal => <GoalRow key={goal.id} goal={goal} />)}</div>}
      {pagination && !query.isError && pagination.totalPages > 1 && <nav className="goals-pagination" aria-label={t("myGoals.title")}><span>{t("myReviews.pageSummary", { page: pagination.page, total: pagination.totalPages })}</span><div><button type="button" disabled={page <= 1 || query.isFetching} onClick={() => update({ page: String(page - 1) })}>{t("myReviews.previous")}</button><button type="button" disabled={page >= pagination.totalPages || query.isFetching} onClick={() => update({ page: String(page + 1) })}>{t("myReviews.next")}</button></div></nav>}
    </section>
  </div>;
}
