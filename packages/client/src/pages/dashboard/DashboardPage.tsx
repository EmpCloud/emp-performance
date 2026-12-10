import "./performance-dashboard.css";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Heart,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { apiGet } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import { formatDate, getInitials } from "@/lib/utils";

interface OverviewData {
  activeCycles?: number;
  pendingReviews: number;
  goalCompletionRate: number;
  pipCount?: number;
  feedbackCount: number;
  totalGoals: number;
  completedGoals: number;
}

// #1: link each stat card to its detail page so users can drill in.
type OverviewMetricKey =
  | "activeCycles"
  | "pendingReviews"
  | "pipCount"
  | "feedbackCount"
  | "totalGoals"
  | "completedGoals";

type MetricConfig = {
  key: OverviewMetricKey;
  labelKey: string;
  icon: LucideIcon;
  tone: string;
  accentTone: string;
  iconTone: string;
  href: string;
};

const ORG_OVERVIEW_ROLES = new Set([
  "super_admin",
  "org_admin",
  "hr_admin",
  "hr_manager",
  "service",
]);

const ORG_METRICS: MetricConfig[] = [
  {
    key: "activeCycles",
    labelKey: "dashboard.activeCycles",
    icon: RefreshCw,
    tone: "from-blue-500/10 to-transparent",
    accentTone: "bg-blue-500",
    iconTone: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
    href: "/review-cycles",
  },
  {
    key: "pendingReviews",
    labelKey: "dashboard.myPendingReviews",
    icon: ClipboardCheck,
    tone: "from-amber-500/10 to-transparent",
    accentTone: "bg-amber-500",
    iconTone: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    href: "/reviews/my",
  },
  {
    key: "pipCount",
    labelKey: "dashboard.activePips",
    icon: AlertTriangle,
    tone: "from-rose-500/10 to-transparent",
    accentTone: "bg-rose-500",
    iconTone: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    href: "/pips",
  },
  {
    key: "feedbackCount",
    labelKey: "dashboard.totalFeedback",
    icon: MessageSquare,
    tone: "from-violet-500/10 to-transparent",
    accentTone: "bg-violet-500",
    iconTone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    href: "/feedback",
  },
];

const PERSONAL_METRICS: MetricConfig[] = [
  {
    key: "pendingReviews",
    labelKey: "dashboard.myPendingReviews",
    icon: ClipboardCheck,
    tone: "from-amber-500/10 to-transparent",
    accentTone: "bg-amber-500",
    iconTone: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    href: "/my/reviews",
  },
  {
    key: "totalGoals",
    labelKey: "nav.myGoals",
    icon: Target,
    tone: "from-blue-500/10 to-transparent",
    accentTone: "bg-blue-500",
    iconTone: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
    href: "/my/goals",
  },
  {
    key: "completedGoals",
    labelKey: "dashboard.status.completed",
    icon: CheckCircle2,
    tone: "from-emerald-500/10 to-transparent",
    accentTone: "bg-emerald-500",
    iconTone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    href: "/my/goals",
  },
  {
    key: "feedbackCount",
    labelKey: "nav.myFeedback",
    icon: MessageSquare,
    tone: "from-violet-500/10 to-transparent",
    accentTone: "bg-violet-500",
    iconTone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    href: "/my/feedback",
  },
];

// Quick actions — the everyday self-service tasks, visible to every role.
const QUICK_ACTIONS = [
  { labelKey: "nav.myPerformance", icon: TrendingUp, to: "/my", tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" },
  { labelKey: "nav.myGoals", icon: Target, to: "/my/goals", tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" },
  { labelKey: "nav.myReviews", icon: ClipboardCheck, to: "/my/reviews", tone: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400" },
  { labelKey: "nav.myOneOnOnes", icon: Users, to: "/my/one-on-ones", tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" },
  { labelKey: "nav.kudosWall", icon: Heart, to: "/feedback/wall", tone: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400" },
  { labelKey: "nav.nominatePeers", icon: UserPlus, to: "/peer-reviews/nominate", tone: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" },
];

// Goal status → badge + dot styling for the activity feed and the progress
// breakdown. Raw "— in_progress" text reads like a debug dump; a colored
// badge carries the same info at a glance.
const GOAL_STATUS: Record<string, { labelKey: string; badge: string; dot: string }> = {
  completed: { labelKey: "dashboard.status.completed", badge: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-400", dot: "bg-green-500" },
  in_progress: { labelKey: "dashboard.status.inProgress", badge: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400", dot: "bg-blue-500" },
  at_risk: { labelKey: "dashboard.status.atRisk", badge: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400", dot: "bg-amber-500" },
  not_started: { labelKey: "dashboard.status.notStarted", badge: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300", dot: "bg-gray-400" },
  cancelled: { labelKey: "dashboard.status.cancelled", badge: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400", dot: "bg-red-500" },
};

interface RecentGoal {
  id: string;
  title: string;
  status: string;
  updated_at?: string;
  created_at: string;
}

interface NotificationItem {
  id: string;
  title: string;
  link: string | null;
  created_at: string;
}

interface PaginatedResp<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

const RANGE_OPTIONS = [7, 30, 90] as const;

type ActivityEntry = {
  id: string;
  to: string;
  text: string;
  time: string;
  kind: "notification" | "goal";
  status?: string;
};

function safeInternalPath(path: string | null): string {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return "/notifications";
  }
  return path;
}

type MetricCardProps = {
  metric: MetricConfig;
  value: number | undefined;
  label: string;
  loading: boolean;
  error: boolean;
  loadingLabel: string;
  formatNumber: (value: number) => string;
};

function MetricCard({
  metric,
  value,
  label,
  loading,
  error,
  loadingLabel,
  formatNumber,
}: MetricCardProps) {
  const Icon = metric.icon;
  const displayValue = error || value === undefined ? "—" : formatNumber(value);
  const accessibleLabel = (loading ? loadingLabel : displayValue) + " " + label;

  return (
    <Link
      to={metric.href}
      className={[
        "perf-metric group relative min-h-[100px] overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm",
        "transition-[box-shadow,border-color] duration-200 hover:border-gray-300 hover:shadow-md",
        "focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25",
        "dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700",
      ].join(" ")}
      aria-label={accessibleLabel}
    >
      <span
        className={["absolute inset-y-4 left-0 w-1 rounded-r-full", metric.accentTone].join(" ")}
        aria-hidden="true"
      />
      <div
        aria-hidden="true"
        className={[
          "pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-gradient-to-br opacity-80 blur-2xl",
          metric.tone,
        ].join(" ")}
      />
      <div className="relative flex min-h-[66px] items-center gap-3 pl-1">
        <div
          className={[
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5 dark:ring-white/10",
            metric.iconTone,
          ].join(" ")}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-gray-500 dark:text-gray-400">{label}</p>
          {loading ? (
            <div role="status" className="mt-2">
              <span className="sr-only">{loadingLabel}</span>
              <div className="h-7 w-14 animate-pulse rounded-md bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
            </div>
          ) : (
            <p className="mt-1 text-3xl font-bold leading-none tracking-tight text-gray-950 tabular-nums dark:text-white">
              {displayValue}
            </p>
          )}
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white/80 text-gray-400 shadow-sm transition-[color,border-color,background-color] group-hover:border-brand-200 group-hover:bg-brand-50 group-hover:text-brand-600 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-500 dark:group-hover:border-brand-500/30 dark:group-hover:bg-brand-500/10 dark:group-hover:text-brand-300">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

type CompletionRingProps = {
  value: number;
  displayValue: string;
  label: string;
};

function CompletionRing({ value, displayValue, label }: CompletionRingProps) {
  const normalizedValue = Math.min(100, Math.max(0, value));
  const circumference = 2 * Math.PI * 40;
  const offset = circumference - (normalizedValue / 100) * circumference;

  return (
    <div
      className="relative grid h-24 w-24 shrink-0 place-items-center"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={normalizedValue}
      aria-valuetext={displayValue}
    >
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r="40"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-white/20"
        />
        <circle
          cx="48"
          cy="48"
          r="40"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-white transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute text-lg font-bold text-white tabular-nums">{displayValue}</span>
    </div>
  );
}

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const [rangeDays, setRangeDays] = useState<number>(30);
  const user = useAuthStore(state => state.user);
  const userId = user?.empcloudUserId;
  const orgId = user?.empcloudOrgId;
  const displayName = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") : "User";
  const roleLabel = t("roles." + (user?.role ?? "employee"), {
    defaultValue: t("roles.employee"),
  });
  const canViewOrgOverview = ORG_OVERVIEW_ROLES.has(user?.role ?? "");
  const metricCards = canViewOrgOverview ? ORG_METRICS : PERSONAL_METRICS;

  const numberFormatter = useMemo(
    () => new Intl.NumberFormat(i18n.resolvedLanguage || "en"),
    [i18n.resolvedLanguage],
  );
  const percentFormatter = useMemo(
    () =>
      new Intl.NumberFormat(i18n.resolvedLanguage || "en", {
        style: "percent",
        maximumFractionDigits: 0,
      }),
    [i18n.resolvedLanguage],
  );
  const formatNumber = (value: number) => numberFormatter.format(value);
  const formatPercent = (value: number) => percentFormatter.format(value / 100);

  const overviewQuery = useQuery({
    queryKey: canViewOrgOverview
      ? ["analytics", "overview", orgId, userId]
      : ["analytics", "my-overview", userId, orgId],
    queryFn: () => apiGet<OverviewData>(canViewOrgOverview ? "/analytics/overview" : "/analytics/my-overview"),
    enabled: !!user,
  });

  const overview = overviewQuery.data?.data;
  const overviewFailed = overviewQuery.isError || (!overviewQuery.isPending && !overview);

  // This card opens the signed-in user's review workspace, even for admins.
  const personalOverviewQuery = useQuery({
    queryKey: ["analytics", "my-overview", userId, orgId],
    queryFn: () => apiGet<OverviewData>("/analytics/my-overview"),
    enabled: !!user && canViewOrgOverview,
  });
  const reviewsQuery = canViewOrgOverview ? personalOverviewQuery : overviewQuery;
  const reviewsFailed = reviewsQuery.isError || (!reviewsQuery.isPending && !reviewsQuery.data?.data);

  // Real activity feed: recent notifications + recently updated goals, merged
  // and filtered by the selected date range (PL8 — replaces hardcoded data).
  const notificationsQuery = useQuery({
    queryKey: ["dashboard", "activity", "notifications", orgId, userId],
    queryFn: () => apiGet<PaginatedResp<NotificationItem>>("/notifications/feed", { page: 1, perPage: 15 }),
    enabled: !!user,
  });
  const goalsQuery = useQuery({
    queryKey: ["dashboard", "activity", "goals", orgId, userId, canViewOrgOverview],
    queryFn: () =>
      apiGet<PaginatedResp<RecentGoal>>("/goals", {
        page: 1,
        perPage: 15,
        sort: "updated_at",
        order: "desc",
        ...(!canViewOrgOverview && { employeeId: userId }),
      }),
    enabled: !!user,
  });
  const notifData = notificationsQuery.data;
  const goalsData = goalsQuery.data;
  const activityLoading = notificationsQuery.isLoading || goalsQuery.isLoading;
  const activityFetching = notificationsQuery.isFetching || goalsQuery.isFetching;

  const overviewLoading = overviewQuery.isLoading;
  const overviewError = overviewFailed;
  const notificationsError = notificationsQuery.isError;
  const goalsError = goalsQuery.isError;

  const recentActivity = useMemo(() => {
    const since = Date.now() - rangeDays * 24 * 60 * 60 * 1000;
    const entries: ActivityEntry[] = [];

    for (const notification of notifData?.data?.data ?? []) {
      if (new Date(notification.created_at).getTime() < since) continue;
      entries.push({
        id: "n-" + notification.id,
        to: safeInternalPath(notification.link),
        text: notification.title,
        time: notification.created_at,
        kind: "notification",
      });
    }

    for (const goal of goalsData?.data?.data ?? []) {
      const timestamp = goal.updated_at || goal.created_at;
      if (new Date(timestamp).getTime() < since) continue;
      entries.push({
        id: "g-" + goal.id,
        to: (canViewOrgOverview ? "/goals/" : "/my/goals/") + goal.id,
        text: goal.title,
        time: timestamp,
        kind: "goal",
        status: goal.status,
      });
    }

    return entries
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 7);
  }, [goalsData, notifData, rangeDays, canViewOrgOverview]);

  // Status breakdown of the recently-updated goals — fills the Goals Progress
  // card with a real distribution instead of a lone progress bar.
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const goal of goalsData?.data?.data ?? []) {
      counts[goal.status] = (counts[goal.status] || 0) + 1;
    }
    return counts;
  }, [goalsData]);

  const completionRate = overview?.goalCompletionRate ?? 0;
  const goalHref = canViewOrgOverview ? "/goals" : "/my/goals";
  const activityUnavailable = notificationsError || goalsError;

  return (
    <div className="perf-dashboard mx-auto max-w-[1600px] space-y-5">
      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <section
        aria-labelledby="dashboard-title"
        className="perf-hero relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-emerald-500 px-5 py-5 text-white shadow-lg shadow-brand-900/10 sm:px-6 lg:px-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.24),transparent_32%)]"
        />
        <Sparkles className="pointer-events-none absolute -right-5 -top-7 h-32 w-32 text-white/10" aria-hidden="true" />
        <div className="perf-hero-layout relative grid items-center gap-5 sm:grid-cols-[1fr_auto]">
          <div className="perf-welcome flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-base font-bold text-white shadow-inner">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0">
              <h1 id="dashboard-title" className="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {t("dashboard.welcomeBack", { name: user?.firstName || t("dashboard.there") })}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                {roleLabel} · {t("dashboard.overviewSubtitle")}
              </p>
              <Link className="perf-primary-action" to={canViewOrgOverview ? "/reviews/my" : "/my/reviews"}>
                <ClipboardCheck aria-hidden="true" className="h-4 w-4" />
                {t("nav.myReviews")}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <Link to={goalHref} aria-label={overview ? formatPercent(completionRate) + " " + t("dashboard.goalCompletion") : t("dashboard.goalCompletion")} className="perf-completion flex items-center gap-4 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm">
            {overviewLoading ? (
              <div role="status" className="grid h-20 w-20 place-items-center">
                <span className="sr-only">{t("common.loading")}</span>
                <div className="h-16 w-16 animate-pulse rounded-full border-8 border-white/20 motion-reduce:animate-none" />
              </div>
            ) : overviewError ? (
              <div
                role="alert"
                className="grid h-24 w-24 shrink-0 place-items-center rounded-full border-8 border-white/20 text-lg font-bold text-white"
              >
                <span aria-hidden="true">—</span>
                <span className="sr-only">{t("common.noData")}</span>
              </div>
            ) : (
              <CompletionRing
                value={completionRate}
                displayValue={formatPercent(completionRate)}
                label={t("dashboard.goalCompletion")}
              />
            )}
            <div className="min-w-0 pr-1">
              <p className="text-sm font-medium text-white/75">{t("dashboard.goalCompletion")}</p>
              <p className="mt-1 whitespace-nowrap text-sm font-semibold text-white">
                {overviewLoading
                  ? t("common.loading")
                  : overviewError
                  ? "—"
                  : formatNumber(overview?.completedGoals ?? 0) +
                    " / " +
                    t("dashboard.goalsCount", { count: overview?.totalGoals ?? 0 })}
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Stat Cards — #1: clickable, each redirects to its detail page */}
      <section aria-label={t("dashboard.overviewSubtitle")}>
        {overviewError && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <p>{t("dashboard.overviewLoadError", { defaultValue: "Unable to load performance metrics." })}</p>
          <button type="button" disabled={overviewQuery.isFetching || reviewsQuery.isFetching} onClick={() => { void overviewQuery.refetch(); if (canViewOrgOverview) void personalOverviewQuery.refetch(); }} className="rounded-lg border border-current px-3 py-2 disabled:opacity-50">{t("dashboard.retryOverview", { defaultValue: "Retry metrics" })}</button>
        </div>}
        {canViewOrgOverview && reviewsFailed && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 p-4">
            <p>{t("dashboard.reviewsLoadError", { defaultValue: "Unable to load your pending reviews." })}</p>
            <button type="button" disabled={reviewsQuery.isFetching} onClick={() => void reviewsQuery.refetch()} className="rounded-lg border px-3 py-2">
              {t("dashboard.retryReviews", { defaultValue: "Retry reviews" })}
            </button>
          </div>
        )}
        <div className="perf-metrics grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricCards.map((metric) => (
            <MetricCard
              key={metric.key}
              metric={metric}
              value={metric.key === "pendingReviews" ? reviewsQuery.data?.data?.pendingReviews : overview?.[metric.key]}
              label={t(metric.labelKey)}
              loading={metric.key === "pendingReviews" ? reviewsQuery.isLoading : overviewLoading}
              error={metric.key === "pendingReviews" ? reviewsFailed : overviewError}
              loadingLabel={t("common.loading")}
              formatNumber={formatNumber}
            />
          ))}
        </div>
      </section>

      {/* ── Quick Actions ──────────────────────────────────────────────── */}
      <nav
        aria-labelledby="quick-actions-title"
        className="perf-actions rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="quick-actions-title" className="text-sm font-semibold text-gray-950 dark:text-white">
            {t("dashboard.quickActions")}
          </h2>
          <span className="hidden text-xs text-gray-400 sm:inline">{roleLabel}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.labelKey}
                to={action.to}
                className={[
                  "group flex min-h-16 items-center gap-3 rounded-xl border border-gray-200 px-3 py-2.5",
                  "transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:bg-brand-50/40",
                  "focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20",
                  "dark:border-gray-800 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/5",
                ].join(" ")}
              >
                <span
                  className={["flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", action.tone].join(" ")}
                  aria-hidden="true"
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-700 dark:text-gray-200">
                  {t(action.labelKey)}
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500 dark:text-gray-600"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Quick Insights Row */}
      <section className="perf-insights grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)]">
        {/* Goals Progress */}
        <article className="perf-panel overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-950 dark:text-white">{t("dashboard.goalsProgress")}</h2>
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                {canViewOrgOverview ? t("dashboard.goalsProgressSubtitle") : t("dashboard.overviewSubtitle")}
              </p>
            </div>
            <Link
              to={goalHref}
              className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-sm font-semibold text-brand-600 hover:text-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 dark:text-brand-300"
            >
              {t("dashboard.viewAll")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-5">
            {overviewLoading ? (
              <div role="status" className="space-y-4">
                <span className="sr-only">{t("common.loading")}</span>
                <div className="h-8 w-40 animate-pulse rounded-md bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
                <div className="h-3 w-full animate-pulse rounded-full bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
              </div>
            ) : overviewError ? (
              <p role="alert" className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                {t("common.noData")}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                      {t("dashboard.status.completed")}
                    </p>
                    <p className="mt-1 text-3xl font-bold tracking-tight text-gray-950 tabular-nums dark:text-white">
                      {formatNumber(overview?.completedGoals ?? 0)}
                      <span className="ml-2 text-sm font-normal text-gray-400">
                        / {t("dashboard.goalsCount", { count: overview?.totalGoals ?? 0 })}
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-bold text-brand-700 tabular-nums dark:bg-brand-500/15 dark:text-brand-300">
                    {formatPercent(completionRate)}
                  </span>
                </div>
                <div
                  className="mt-4 h-3 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                  role="progressbar"
                  aria-label={t("dashboard.goalCompletion")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={completionRate}
                  aria-valuetext={formatPercent(completionRate)}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: String(Math.min(100, Math.max(0, completionRate))) + "%" }}
                  />
                </div>
              </>
            )}
          </div>
          {/* Status distribution of recently-updated goals */}
          {Object.keys(statusCounts).length > 0 && (
            <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                {t("dashboard.recentGoalsSample", { count: goalsData?.data?.data?.length ?? 0 })}
              </p>
              <p className="perf-sample-explanation">{t("dashboard.recentGoalsExplanation", { total: formatNumber(overview?.totalGoals ?? 0) })}</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(statusCounts).map(([status, count]) => {
                  const s = GOAL_STATUS[status] ?? GOAL_STATUS.not_started;
                  return (
                    <span
                      key={status}
                      className={["inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", s.badge].join(" ")}
                    >
                      <span className={["h-1.5 w-1.5 rounded-full", s.dot].join(" ")} aria-hidden="true" />
                      {t(s.labelKey)}
                      <span className="font-bold tabular-nums">{formatNumber(count)}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Recent Activity — real notification + goal feed (PL8) */}
        </article>
        <article className="perf-panel perf-activity-panel overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div>
              <h2 className="text-base font-semibold text-gray-950 dark:text-white">{t("dashboard.recentActivity")}</h2>
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{t("dashboard.recentActivitySubtitle")}</p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="dashboard-activity-range" className="sr-only">
                {t("dashboard.activityDateRange")}
              </label>
              <select
                id="dashboard-activity-range"
                value={rangeDays}
                onChange={(event) => setRangeDays(Number(event.target.value))}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-700 focus:border-brand-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                {RANGE_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    {t("dashboard.lastDays", { count: days })}
                  </option>
                ))}
              </select>
              <Link
                to="/notifications"
                className="inline-flex h-9 items-center rounded-lg px-2 text-sm font-semibold text-brand-600 hover:text-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 dark:text-brand-300"
              >
                {t("dashboard.viewAll")}
              </Link>
            </div>
          </div>
          <div className="px-3 py-2">
            {activityLoading && recentActivity.length === 0 ? (
              <div role="status" className="space-y-1 py-1">
                <span className="sr-only">{t("common.loading")}</span>
                {[1, 2, 3, 4].map((item) => (
                  <div key={item} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                    <div className="h-9 w-9 animate-pulse rounded-full bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                      <div className="h-2.5 w-1/3 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activityUnavailable ? (
              <div role="alert" className="perf-activity-empty">
                <p>{t("common.noData")}</p>
                <button type="button" disabled={activityFetching} onClick={() => { void notificationsQuery.refetch(); void goalsQuery.refetch(); }} className="rounded-lg border border-gray-300 px-3 py-2 disabled:opacity-50">{t("dashboard.retryActivity", { defaultValue: "Retry activity" })}</button>
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="perf-activity-empty" role="status">
                <Bell aria-hidden="true" />
                <p>{t("dashboard.noActivity")}</p>
              </div>
            ) : (
              recentActivity.map((a) => {
                const s = a.kind === "goal" ? GOAL_STATUS[a.status ?? ""] ?? GOAL_STATUS.not_started : null;
                return (
                  <Link
                    key={a.id}
                    to={a.to}
                    className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 dark:hover:bg-gray-800/70"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        a.kind === "goal"
                          ? "bg-green-50 dark:bg-green-500/15"
                          : "bg-purple-50 dark:bg-purple-500/15"
                      }`}
                    >
                      {a.kind === "goal" ? (
                        <Target className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden="true" />
                      ) : (
                        <Bell className="h-4 w-4 text-purple-600 dark:text-purple-400" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="perf-activity-title text-sm font-medium text-gray-700 group-hover:text-gray-950 dark:text-gray-200 dark:group-hover:text-white">{a.text}</p>
                      <p className="perf-activity-date text-xs text-gray-400">{formatDate(a.time, i18n.resolvedLanguage)}</p>
                    </div>
                    {s && (
                      <span className={`hidden shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline-flex ${s.badge}`}>
                        {t(s.labelKey)}
                      </span>
                    )}
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500 dark:text-gray-600"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
