import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Award,
  BadgeCheck,
  CircleAlert,
  Lightbulb,
  Search,
  Sparkles,
  Target,
  TrendingDown,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import { apiGet } from "@/api/client";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { getUser } from "@/lib/auth-store";
import type {
  SkillsGapResult,
  LearningRecommendation,
} from "@emp-performance/shared";

const STATUS_COLORS: Record<string, string> = {
  exceeds: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  meets: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  gap: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

const STATUS_LABEL_KEYS: Record<string, string> = {
  exceeds: "mySkillsGap.status.exceeds",
  meets: "mySkillsGap.status.meets",
  gap: "mySkillsGap.status.gap",
};

type MetricTone = "rose" | "blue" | "emerald";
type StatusFilter = "all" | "gap" | "meets" | "exceeds";

const METRIC_TONES: Record<
  MetricTone,
  { card: string; icon: string; value: string }
> = {
  rose: {
    card: "border-rose-100 bg-rose-50/60 dark:border-rose-900/50 dark:bg-rose-950/20",
    icon: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    value: "text-rose-700 dark:text-rose-300",
  },
  blue: {
    card: "border-blue-100 bg-blue-50/60 dark:border-blue-900/50 dark:bg-blue-950/20",
    icon: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    value: "text-blue-700 dark:text-blue-300",
  },
  emerald: {
    card:
      "border-emerald-100 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20",
    icon:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    value: "text-emerald-700 dark:text-emerald-300",
  },
};

function MetricCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: MetricTone;
}) {
  const styles = METRIC_TONES[tone];

  return (
    <article className={cn("rounded-2xl border p-4 shadow-sm", styles.card)}>
      <div className="flex items-center justify-between gap-3">
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", styles.icon)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className={cn("text-3xl font-bold tabular-nums", styles.value)}>{value}</span>
      </div>
      <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-gray-100">{label}</p>
    </article>
  );
}

function ReadinessRing({ value, label }: { value: number; label: string }) {
  const normalized = Math.max(0, Math.min(100, value));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (normalized / 100) * circumference;

  return (
    <div
      className="relative h-32 w-32 shrink-0"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={normalized}
    >
      <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-white/20"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-white"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-3xl font-bold tabular-nums text-white">
        {normalized}%
      </span>
    </div>
  );
}

function GapBar({ current, required }: { current: number; required: number }) {
  const { t } = useTranslation();
  const max = Math.max(5, current, required);
  const currentPct = Math.max(0, Math.min(100, (current / max) * 100));
  const requiredPct = Math.max(2, Math.min(98, (required / max) * 100));
  const hasGap = current < required;
  const accessibleLabel = `${t("mySkillsGap.current")}: ${current}. ${t("mySkillsGap.requiredValue", { value: required })}`;

  return (
    <div
      className="relative h-2.5 w-full rounded-full bg-gray-100 dark:bg-gray-800"
      role="progressbar"
      aria-label={accessibleLabel}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={current}
      aria-valuetext={accessibleLabel}
    >
      <div
        className={cn(
          "absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 motion-reduce:transition-none",
          hasGap ? "bg-rose-500" : "bg-emerald-500",
        )}
        style={{ width: `${currentPct}%` }}
      />
      <span
        className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gray-700 ring-2 ring-white dark:bg-gray-200 dark:ring-gray-900"
        style={{ left: `${requiredPct}%` }}
        aria-hidden="true"
      />
    </div>
  );
}

export function MySkillsGapPage() {
  const { t } = useTranslation();
  const user = getUser();
  const employeeId = user?.empcloudUserId;
  const [competencySearch, setCompetencySearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const { data, isLoading, error } = useQuery({
    queryKey: ["my-skills-gap", employeeId],
    queryFn: () =>
      apiGet<SkillsGapResult & { recommendations: LearningRecommendation[] }>(
        `/analytics/skills-gap/${employeeId}`,
      ),
    enabled: !!employeeId,
  });

  const result = data?.data;
  const sortedCompetencies = useMemo(
    () => [...(result?.competencies ?? [])].sort((a, b) => b.gap - a.gap),
    [result?.competencies],
  );
  const filteredCompetencies = useMemo(() => {
    const normalizedSearch = competencySearch.trim().toLowerCase();

    return sortedCompetencies.filter((competency) => {
      const matchesStatus = statusFilter === "all" || competency.status === statusFilter;
      const matchesSearch =
        !normalizedSearch ||
        [competency.name, competency.category]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedSearch));

      return matchesStatus && matchesSearch;
    });
  }, [competencySearch, sortedCompetencies, statusFilter]);
  const radarData = useMemo(() => {
    const labelCounts = new Map<string, number>();

    return sortedCompetencies.slice(0, 7).map((competency) => {
      const withoutGeneratedSuffix = competency.name.replace(/\s*\d{8,}$/, "").trim();
      const readableName = withoutGeneratedSuffix || competency.name;
      const baseLabel =
        readableName.length > 17 ? `${readableName.slice(0, 16)}…` : readableName;
      const occurrence = (labelCounts.get(baseLabel) ?? 0) + 1;
      labelCounts.set(baseLabel, occurrence);

      return {
        competency: occurrence > 1 ? `${baseLabel} ${occurrence}` : baseLabel,
        current: competency.currentRating,
        required: competency.requiredRating,
      };
    });
  }, [sortedCompetencies]);

  if (isLoading) {
    return (
      <div
        className="mx-auto max-w-7xl space-y-6"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{t("common.loading")}</span>
        <div className="h-16 w-full max-w-md animate-pulse rounded-xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
        <div className="grid gap-4 lg:grid-cols-4">
          <div className="h-44 animate-pulse rounded-2xl bg-brand-100 motion-reduce:animate-none dark:bg-brand-950/40 lg:col-span-1" />
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800"
            />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl">
        <h1 className="text-2xl font-bold text-gray-950 dark:text-white">
          {t("mySkillsGap.title")}
        </h1>
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{t("mySkillsGap.loadError")}</p>
        </div>
      </div>
    );
  }

  if (!result || result.competencies.length === 0) {
    return (
      <div className="mx-auto max-w-7xl">
        <h1 className="text-2xl font-bold text-gray-950 dark:text-white">
          {t("mySkillsGap.title")}
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {t("mySkillsGap.subtitle")}
        </p>
        <div className="mt-6 rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <EmptyState icon={TrendingDown} title={t("mySkillsGap.emptyTitle")} />
        </div>
      </div>
    );
  }

  const gapCount = sortedCompetencies.filter((competency) => competency.status === "gap").length;
  const meetsCount = sortedCompetencies.filter((competency) => competency.status === "meets").length;
  const exceedsCount = sortedCompetencies.filter(
    (competency) => competency.status === "exceeds",
  ).length;
  const recommendations = result.recommendations ?? [];
  const statusFilters: Array<{
    value: StatusFilter;
    label: string;
    count: number;
  }> = [
    {
      value: "all",
      label: t("reviewCycleList.tabAll"),
      count: sortedCompetencies.length,
    },
    { value: "gap", label: t("mySkillsGap.status.gap"), count: gapCount },
    { value: "meets", label: t("mySkillsGap.status.meets"), count: meetsCount },
    {
      value: "exceeds",
      label: t("mySkillsGap.status.exceeds"),
      count: exceedsCount,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-200 dark:shadow-none">
          <Target className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-pretty text-2xl font-bold tracking-tight text-gray-950 sm:text-3xl dark:text-white">
            {t("mySkillsGap.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-500 dark:text-gray-400">
            {t("mySkillsGap.subtitle")}
          </p>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-3 xl:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,0.65fr))]" aria-label={t("mySkillsGap.yourReadiness")}>
        <article className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-emerald-500 p-5 text-white shadow-sm sm:col-span-3 sm:p-6 xl:col-span-1">
          <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-white/80">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t("mySkillsGap.yourReadiness")}
              </div>
              <p className="mt-3 max-w-sm text-sm leading-6 text-white/85">
                {t("mySkillsGap.developmentSummary", {
                  count: gapCount,
                  total: sortedCompetencies.length,
                })}
              </p>
            </div>
            <ReadinessRing value={result.overallReadiness} label={t("mySkillsGap.yourReadiness")} />
          </div>
        </article>

        <MetricCard
          icon={CircleAlert}
          label={t("mySkillsGap.status.gap")}
          value={gapCount}
          tone="rose"
        />
        <MetricCard
          icon={BadgeCheck}
          label={t("mySkillsGap.status.meets")}
          value={meetsCount}
          tone="blue"
        />
        <MetricCard
          icon={Award}
          label={t("mySkillsGap.status.exceeds")}
          value={exceedsCount}
          tone="emerald"
        />
      </section>

      <div className="grid items-stretch gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.7fr)]">
        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900" aria-labelledby="skills-radar-title">
          <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 id="skills-radar-title" className="font-semibold text-gray-950 dark:text-white">
                {t("mySkillsGap.skillsRadar")}
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {t("mySkillsGap.skillsRadarSubtitle")}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              {radarData.length}/{sortedCompetencies.length}
            </span>
          </div>

          {radarData.length > 2 ? (
            <>
              <div className="h-[360px] w-full p-3 sm:p-5" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="68%">
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis
                      dataKey="competency"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 5]}
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                      axisLine={false}
                    />
                    <Radar
                      name={t("mySkillsGap.yourRating")}
                      dataKey="current"
                      stroke="#16a34a"
                      fill="#22c55e"
                      fillOpacity={0.28}
                      strokeWidth={2}
                    />
                    <Radar
                      name={t("mySkillsGap.required")}
                      dataKey="required"
                      stroke="#f59e0b"
                      fill="#f59e0b"
                      fillOpacity={0.08}
                      strokeWidth={2}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <ul className="sr-only">
                {sortedCompetencies.slice(0, 7).map((competency) => (
                  <li key={competency.competency_id}>
                    {competency.name}: {t("mySkillsGap.current")} {competency.currentRating}; {t("mySkillsGap.required")} {competency.requiredRating}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="space-y-4 p-5 sm:p-6">
              {sortedCompetencies.map((competency) => (
                <div key={competency.competency_id}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium text-gray-800 dark:text-gray-200">
                      {competency.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-gray-500 dark:text-gray-400">
                      {competency.currentRating}/{competency.requiredRating}
                    </span>
                  </div>
                  <GapBar current={competency.currentRating} required={competency.requiredRating} />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900" aria-labelledby="learning-title">
          <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <Lightbulb className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 id="learning-title" className="font-semibold text-gray-950 dark:text-white">
                {recommendations.length > 0
                  ? t("mySkillsGap.recommendedLearning")
                  : t("mySkillsGap.competencyDetails")}
              </h2>
            </div>
          </div>
          <div className="max-h-[390px] space-y-3 overflow-y-auto p-4 sm:p-5">
            {recommendations.length > 0
              ? recommendations.map((recommendation, index) => (
                  <article
                    key={`${recommendation.competency}-${index}`}
                    className="rounded-xl border border-amber-100 bg-amber-50/60 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 break-words text-sm font-semibold text-gray-900 dark:text-white">
                        {recommendation.competency}
                      </h3>
                      <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                        {t("mySkillsGap.gapValue", { value: recommendation.gap })}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
                      {recommendation.recommendation}
                    </p>
                  </article>
                ))
              : sortedCompetencies.slice(0, 5).map((competency) => (
                  <article
                    key={competency.competency_id}
                    className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-semibold text-gray-900 dark:text-white">
                          {competency.name}
                        </h3>
                        {competency.category && (
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                            {competency.category}
                          </p>
                        )}
                      </div>
                      <StatusBadge colorClass={STATUS_COLORS[competency.status]}>
                        {t(STATUS_LABEL_KEYS[competency.status] || "mySkillsGap.status.gap")}
                      </StatusBadge>
                    </div>
                    <GapBar current={competency.currentRating} required={competency.requiredRating} />
                  </article>
                ))}
          </div>
        </aside>
      </div>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900" aria-labelledby="competency-details-title">
        <div className="border-b border-gray-100 p-5 sm:p-6 dark:border-gray-800">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="competency-details-title" className="font-semibold text-gray-950 dark:text-white">
                {t("mySkillsGap.competencyDetails")}
              </h2>
              <p className="mt-1 text-sm tabular-nums text-gray-500 dark:text-gray-400" aria-live="polite">
                {filteredCompetencies.length}/{sortedCompetencies.length}
              </p>
            </div>
            <div className="relative w-full lg:max-w-sm">
              <label htmlFor="competency-search" className="sr-only">
                {t("common.search")} {t("mySkillsGap.competency")}
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                id="competency-search"
                name="competency-search"
                type="search"
                value={competencySearch}
                onChange={(event) => setCompetencySearch(event.target.value)}
                placeholder={`${t("common.search")} ${t("mySkillsGap.competency")}…`}
                autoComplete="off"
                className="min-h-11 w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:ring-brand-900/40"
              />
            </div>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label={t("mySkillsGap.statusLabel")}>
            {statusFilters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setStatusFilter(filter.value)}
                aria-pressed={statusFilter === filter.value}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 dark:focus-visible:ring-brand-900/40",
                  statusFilter === filter.value
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-gray-200 bg-white text-gray-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-brand-700 dark:hover:bg-brand-950/30",
                )}
              >
                {filter.label}
                <span className={cn(
                  "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                  statusFilter === filter.value
                    ? "bg-white/20 text-white"
                    : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
                )}>
                  {filter.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/60">
              <tr>
                <th scope="col" className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.competency")}
                </th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.current")}
                </th>
                <th scope="col" className="w-52 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.progress")}
                </th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.required")}
                </th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.gap")}
                </th>
                <th scope="col" className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("mySkillsGap.statusLabel")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {filteredCompetencies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
                    {t("common.noData")}
                  </td>
                </tr>
              ) : (
                filteredCompetencies.map((competency) => {
                  const StatusIcon =
                    competency.status === "gap"
                      ? CircleAlert
                      : competency.status === "exceeds"
                        ? Award
                        : BadgeCheck;

                  return (
                    <tr key={competency.competency_id} className="transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-800/40">
                      <td className="px-5 py-4">
                        <p className="max-w-md break-words font-semibold text-gray-900 dark:text-white">
                          {competency.name}
                        </p>
                        {competency.category && (
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                            {competency.category}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 text-center font-semibold tabular-nums text-gray-800 dark:text-gray-200">
                        {competency.currentRating}
                      </td>
                      <td className="px-4 py-4">
                        <GapBar current={competency.currentRating} required={competency.requiredRating} />
                      </td>
                      <td className="px-4 py-4 text-center font-semibold tabular-nums text-gray-800 dark:text-gray-200">
                        {competency.requiredRating}
                      </td>
                      <td className={cn(
                        "px-4 py-4 text-center font-semibold tabular-nums",
                        competency.gap > 0
                          ? "text-rose-600 dark:text-rose-300"
                          : competency.gap < 0
                            ? "text-emerald-600 dark:text-emerald-300"
                            : "text-gray-600 dark:text-gray-300",
                      )}>
                        {competency.gap < 0 ? `+${Math.abs(competency.gap)}` : competency.gap}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <StatusBadge
                          colorClass={STATUS_COLORS[competency.status]}
                          icon={<StatusIcon className="h-3 w-3" aria-hidden="true" />}
                        >
                          {t(STATUS_LABEL_KEYS[competency.status] || "mySkillsGap.status.gap")}
                        </StatusBadge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
