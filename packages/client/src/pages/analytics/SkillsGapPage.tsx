import { tr, useModuleLocale } from "@/lib/module-translations";
import { useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/lib/auth-store";
import "./skills-gap.css";
import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
  TrendingDown,
  TrendingUp,
  Minus,
  Lightbulb,
  Target,
  RefreshCw,
  Users,
  User,
} from "lucide-react";
import { apiGet } from "@/api/client";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { useTranslation } from "react-i18next";
import type {
  SkillsGapResult,
  CompetencyGap,
  LearningRecommendation,
} from "@emp-performance/shared";

const STATUS_COLORS: Record<string, string> = {
  exceeds: "text-green-600 bg-green-50",
  meets: "text-blue-600 bg-blue-50",
  gap: "text-red-600 bg-red-50",
};

function GapBar({ current, required }: { current: number; required: number }) {
  useModuleLocale();
  const { t } = useTranslation();
  const max = 5;
  const currentPct = Math.max(0,Math.min(100,(current / max) * 100));
  const requiredPct = Math.max(0,Math.min(100,(required / max) * 100));
  const hasGap = current < required;

  return (
    <div className="sg-gap-bar relative h-4 w-full rounded-full bg-gray-100" role="img" aria-label={tr("Current {{value0}} out of 5; required {{value1}} out of 5", {value0: current, value1: required})}>
      <div
        className={cn(
          "absolute left-0 top-0 h-full rounded-full",
          hasGap ? "bg-red-400" : "bg-green-400",
        )}
        style={{ width: `${currentPct}%` }}
      />
      <div
        className="absolute top-0 h-full border-r-2 border-dashed border-gray-500"
        style={{ left: `${requiredPct}%` }}
        title={t("mySkillsGap.requiredValue", { value: required })}
      />
    </div>
  );
}

function IndividualView({ employeeId }: { employeeId: string }) {
  useModuleLocale();
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["skills-gap", user?.empcloudOrgId, user?.empcloudUserId, employeeId],
    queryFn: async () => { const result = await apiGet<SkillsGapResult & { recommendations: LearningRecommendation[] }>(`/analytics/skills-gap/${encodeURIComponent(employeeId)}`); if (!result.success || !result.data) throw new Error("Skills unavailable"); return result; },
    retry: 1,
    enabled: !!employeeId,
  });

  const result = data?.data;

  if (isLoading) {
    return (
      <div className="flex justify-center py-12" role="status" aria-label={t("common.loading")}>
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="sg-error" role="alert">
        <p>{t("skillsGapAnalytics.loadError")}</p><button disabled={isFetching} onClick={() => void refetch()}><RefreshCw size={14} aria-hidden="true"/>{t("myReviews.retry")}</button>
      </div>
    );
  }

  if (!result || result.competencies.length === 0) {
    return (
      <EmptyState
        icon={TrendingDown}
        title={t("skillsGapAnalytics.employeeEmpty")}
        className=""
      />
    );
  }

  const comparison = [...result.competencies].sort((a,b) => b.gap-a.gap).slice(0,8);
  return (
    <div className="sg-results">
      <section className="sg-summary" aria-label={tr("Skills overview")}><div className="sg-summary-card"><span className="sg-summary-icon" aria-hidden="true"><Target size={23}/></span><div><p>{t("skillsGapAnalytics.overallReadiness")}</p><strong>{result.overallReadiness}%</strong></div></div><div className="sg-summary-card"><span className="sg-summary-icon amber" aria-hidden="true"><TrendingDown size={23}/></span><div><p>{t("skillsGapUI.needsDevelopment")}</p><strong>{result.competencies.filter(c => c.status === "gap").length}<small> / {result.competencies.length}</small></strong></div></div><div className="sg-summary-card"><span className="sg-summary-icon" aria-hidden="true"><TrendingUp size={23}/></span><div><p>{t("skillsGapUI.meetsTarget")}</p><strong>{result.competencies.filter(c => c.status !== "gap").length}<small> / {result.competencies.length}</small></strong></div></div></section>
      <section className="sg-panel" aria-labelledby="sg-comparison-heading"><header className="sg-panel-heading"><div><h2 id="sg-comparison-heading">{t("skillsGapUI.comparison")}</h2><p>{t("skillsGapUI.comparisonHelp",{count:comparison.length,total:result.competencies.length})}</p></div><span className="sg-legend"><i aria-hidden="true"/>{t("mySkillsGap.current")}<b aria-hidden="true"/>{t("mySkillsGap.required")}</span></header><ul className="sg-comparison">{comparison.map(comp => <li key={comp.competency_id}><div><strong>{comp.name}</strong><span>{comp.currentRating} / {comp.requiredRating}</span></div><GapBar current={comp.currentRating} required={comp.requiredRating}/></li>)}</ul></section>
      {/* Gap Table */}
      <div className="sg-panel sg-table-panel">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">{t("skillsGapAnalytics.gapDetails")}</h2>
        </div>
        <div className="sg-table-scroll" tabIndex={0} role="region" aria-label={t("skillsGapAnalytics.gapDetails")}>
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-4 py-3 text-left font-medium text-gray-500">{t("mySkillsGap.competency")}</th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-gray-500">{t("skillsGapAnalytics.category")}</th>
                <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">{t("mySkillsGap.current")}</th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-gray-500 w-40">{t("mySkillsGap.progress")}</th>
                <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">{t("mySkillsGap.required")}</th>
                <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">{t("mySkillsGap.gap")}</th>
                <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">{t("mySkillsGap.statusLabel")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {[...result.competencies]
                .sort((a, b) => b.gap - a.gap)
                .map((comp) => (
                  <tr key={comp.competency_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{comp.name}</td>
                    <td className="px-4 py-3 text-gray-500">{comp.category ?? "-"}</td>
                    <td className="px-4 py-3 text-center font-medium">{comp.currentRating}</td>
                    <td className="px-4 py-3">
                      <GapBar current={comp.currentRating} required={comp.requiredRating} />
                    </td>
                    <td className="px-4 py-3 text-center font-medium">{comp.requiredRating}</td>
                    <td className="px-4 py-3 text-center font-medium">
                      {comp.gap > 0 ? `-${comp.gap}` : comp.gap === 0 ? "0" : `+${Math.abs(comp.gap)}`}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge colorClass={STATUS_COLORS[comp.status]} className="px-2">
                        {t(`mySkillsGap.status.${comp.status}`)}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Learning Recommendations */}
      {result.recommendations && result.recommendations.length > 0 && (
        <div className="sg-panel sg-padded-panel">
          <div className="flex items-center gap-2 mb-4">
            <Lightbulb className="h-5 w-5 text-amber-500" />
            <h2 className="text-lg font-semibold text-gray-900">{t("mySkillsGap.recommendedLearning")}</h2>
          </div>
          <div className="space-y-3">
            {result.recommendations.map((rec, idx) => (
              <div key={idx} className="rounded-lg border border-amber-100 bg-amber-50 p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-semibold text-gray-900">{rec.competency}</span>
                  <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                    {t("mySkillsGap.gapValue", { value: rec.gap })}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{rec.recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface OrgUser {
  id: number;
  full_name: string;
  email: string;
}

interface OrgDepartment {
  id: number;
  name: string;
}

export function SkillsGapPage() {
  useModuleLocale();
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params,setParams] = useSearchParams();
  const employeeId = params.get("employeeId") || "";
  const departmentId = params.get("department") || "";
  const viewMode = params.get("mode") === "department" ? "department" : "individual";
  const update = (key:string,value:string) => { const next = new URLSearchParams(window.location.search);value?next.set(key,value):next.delete(key);setParams(next); };
  const setEmployeeId = (value:string) => update("employeeId",value);
  const setDepartmentId = (value:string) => update("department",value);
  const setViewMode = (value:string) => update("mode",value);


  const usersQuery = useQuery({
    queryKey: ["users", "skills-analytics", user?.empcloudOrgId],
    queryFn: async () => { const result=await apiGet<OrgUser[]>("/users");if(!result.success||!result.data)throw new Error("Directory unavailable");return result; },retry:1,
  });
  const orgUsers: OrgUser[] = usersQuery.data?.data ?? [];

  const departmentsQuery = useQuery({
    queryKey: ["users", "departments", user?.empcloudOrgId],
    queryFn: async () => { const result=await apiGet<OrgDepartment[]>("/users/departments");if(!result.success||!result.data)throw new Error("Departments unavailable");return result; },retry:1,
  });
  const departments: OrgDepartment[] = departmentsQuery.data?.data ?? [];

  const { data: deptData, isLoading: deptLoading, isError: deptError, refetch: retryDepartment, isFetching: deptFetching } = useQuery({
    queryKey: ["skills-gap-dept", user?.empcloudOrgId, user?.empcloudUserId, departmentId],
    queryFn: async () => { const result=await apiGet<any>(`/analytics/skills-gap/department/${encodeURIComponent(departmentId)}`);if(!result.success||!result.data)throw new Error("Department unavailable");return result; },retry:1,
    enabled: viewMode === "department" && !!departmentId,
  });

  const deptResult = deptData?.data;

  return (
    <div className="skills-gap-workspace">
      <header className="sg-heading"><span className="sg-heading-icon" aria-hidden="true"><Target size={25}/></span><div><h1>{t("skillsGapAnalytics.title")}</h1><p>{t("skillsGapAnalytics.subtitle")}</p></div></header>
      <section className="sg-panel sg-toolbar" aria-label={t("skillsGapUI.selection")}><div className="sg-mode"><span>{t("skillsGapUI.view")}</span><div role="group" aria-label={t("skillsGapUI.view")}><button aria-pressed={viewMode === "individual"} onClick={() => setViewMode("individual")}><User size={15} aria-hidden="true"/>{t("skillsGapAnalytics.individual")}</button><button aria-pressed={viewMode === "department"} onClick={() => setViewMode("department")}><Users size={15} aria-hidden="true"/>{t("skillsGapAnalytics.department")}</button></div></div>
        <div className="sg-picker"><label htmlFor="skills-subject">{t(viewMode === "individual" ? "skillsGapUI.employee" : "skillsGapAnalytics.department")}</label>{viewMode === "individual" ? <select id="skills-subject" name="employeeId" value={employeeId} disabled={usersQuery.isLoading || usersQuery.isError} onChange={event => setEmployeeId(event.target.value)}><option value="">{t("skillsGapUI.chooseEmployee")}</option>{orgUsers.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}</select> : <select id="skills-subject" name="department" value={departmentId} disabled={departmentsQuery.isLoading || departmentsQuery.isError} onChange={event => setDepartmentId(event.target.value)}><option value="">{t("skillsGapUI.chooseDepartment")}</option>{departments.map(department => <option key={department.id} value={department.name}>{department.name}</option>)}</select>}</div>
      </section>
      {((viewMode === "individual" && usersQuery.isError) || (viewMode === "department" && departmentsQuery.isError)) && <div className="sg-error" role="alert"><p>{t("skillsGapUI.directoryError")}</p><button onClick={() => void (viewMode === "individual" ? usersQuery.refetch() : departmentsQuery.refetch())}><RefreshCw size={14} aria-hidden="true"/>{t("myReviews.retry")}</button></div>}
      {/* Content */}
      <div className="sg-content">
        {viewMode === "individual" ? (
          employeeId ? (
            <IndividualView employeeId={employeeId} />
          ) : (
            <EmptyState
              icon={User}
              title={t("skillsGapUI.chooseEmployee")}
              description={t("skillsGapAnalytics.pickEmployee")}
              className=""
            />
          )
        ) : departmentId ? (
          deptLoading ? (
            <div className="flex justify-center py-12" role="status" aria-label={t("common.loading")}>
              <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
            </div>
          ) : deptError ? (<div className="sg-error" role="alert"><p>{t("skillsGapAnalytics.loadError")}</p><button disabled={deptFetching} onClick={() => void retryDepartment()}><RefreshCw size={14} aria-hidden="true"/>{t("myReviews.retry")}</button></div>) : deptResult && (deptResult.employees.length > 0 || deptResult.aggregatedGaps.length > 0) ? (
            <div className="sg-results">
              {/* Department Summary */}
              <div className="sg-panel sg-padded-panel">
                <h2 className="text-lg font-semibold text-gray-900">
                  {t("skillsGapAnalytics.department")}: {deptResult.department}
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">{t("skillsGapAnalytics.averageReadiness")}</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {deptResult.averageReadiness}%
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">{t("skillsGapAnalytics.teamMembers")}</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {deptResult.employees.length}
                    </p>
                  </div>
                </div>
              </div>

              {/* Department Heatmap */}
              {deptResult.aggregatedGaps.length > 0 && (
                <div className="sg-panel sg-table-panel">
                  <div className="p-5 border-b border-gray-100">
                    <h2 className="text-lg font-semibold text-gray-900">
                      {t("skillsGapAnalytics.heatmap")}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {t("skillsGapAnalytics.heatmapSubtitle")}
                    </p>
                  </div>
                  <div className="sg-table-scroll" tabIndex={0} role="region" aria-label={t("skillsGapAnalytics.gapDetails")}>
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th scope="col" className="px-4 py-3 text-left font-medium text-gray-500">{tr("Competency")}</th>
                          <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">
                            {t("skillsGapAnalytics.avgCurrent")}
                          </th>
                          <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">
                            {t("skillsGapAnalytics.avgRequired")}
                          </th>
                          <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">
                            {t("skillsGapAnalytics.avgGap")}
                          </th>
                          <th scope="col" className="px-4 py-3 text-center font-medium text-gray-500">{tr("Status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {[...deptResult.aggregatedGaps]
                          .sort((a: CompetencyGap, b: CompetencyGap) => b.gap - a.gap)
                          .map((gap: CompetencyGap) => (
                            <tr key={gap.competency_id} className="hover:bg-gray-50">
                              <td className="px-4 py-3 font-medium text-gray-900">
                                {gap.name}
                              </td>
                              <td className="px-4 py-3 text-center">{gap.currentRating}</td>
                              <td className="px-4 py-3 text-center">{gap.requiredRating}</td>
                              <td
                                className={cn(
                                  "px-4 py-3 text-center font-medium",
                                  gap.gap > 0
                                    ? "text-red-600"
                                    : gap.gap < 0
                                      ? "text-green-600"
                                      : "text-gray-600",
                                )}
                              >
                                {gap.gap > 0
                                  ? `-${gap.gap}`
                                  : gap.gap === 0
                                    ? "0"
                                    : `+${Math.abs(gap.gap)}`}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <StatusBadge colorClass={STATUS_COLORS[gap.status]} className="px-2">
                                  {t(`mySkillsGap.status.${gap.status}`)}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Per-employee readiness */}
              {deptResult.employees.length > 0 && (
                <div className="sg-panel sg-padded-panel">
                  <h2 className="text-lg font-semibold text-gray-900">
                    {t("skillsGapAnalytics.employeeReadiness")}
                  </h2>
                  <div className="mt-4 space-y-2">
                    {deptResult.employees.map((emp: SkillsGapResult) => (
                      <div
                        key={emp.employee_id}
                        className="flex items-center gap-3 rounded-lg border border-gray-100 p-3"
                      >
                        <span className="text-sm font-medium text-gray-900 w-32">
                          {orgUsers.find(person => person.id === emp.employee_id)?.full_name || t("skillsGapAnalytics.employeeNumber", { id: emp.employee_id })}
                        </span>
                        <div className="flex-1">
                          <div className="h-3 w-full rounded-full bg-gray-200" role="progressbar" aria-label={orgUsers.find(person => person.id === emp.employee_id)?.full_name || t("skillsGapAnalytics.employeeNumber",{id:emp.employee_id})} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,emp.overallReadiness))}>
                            <div
                              className={cn(
                                "h-3 rounded-full transition-all",
                                emp.overallReadiness >= 75
                                  ? "bg-green-500"
                                  : emp.overallReadiness >= 50
                                    ? "bg-amber-500"
                                    : "bg-red-500",
                              )}
                              style={{ width: `${Math.max(0,Math.min(100,emp.overallReadiness))}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-sm font-medium text-gray-600 w-12 text-right">
                          {emp.overallReadiness}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title={t("skillsGapAnalytics.departmentEmpty")}
              className=""
            />
          )
        ) : (
          <EmptyState
            icon={Users}
            title={t("skillsGapUI.chooseDepartment")}
            description={t("skillsGapAnalytics.pickDepartment")}
            className=""
          />
        )}
      </div>
    </div>
  );
}
