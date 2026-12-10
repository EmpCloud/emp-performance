import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Target, Loader2, Lightbulb, Search, CheckCircle2, CircleDashed } from "lucide-react";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from "recharts";
import { apiGet } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import type { SkillsGapResult } from "@emp-performance/shared";
import "./my-skills-gap.css";

const statusKeys: Record<string, string> = { exceeds: "mySkillsGap.status.exceeds", meets: "mySkillsGap.status.meets", gap: "mySkillsGap.status.gap" };
const rating = (value: number) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(5, Number(value))) : 0;

export function MySkillsGapPage() {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const rawStatus = params.get("status") || "all";
  const status = ["gap", "meets", "exceeds"].includes(rawStatus) ? rawStatus : "all";
  const update = (key: string, value: string) => setParams(current => {
    const next = new URLSearchParams(current); value ? next.set(key, value) : next.delete(key); return next;
  }, { replace: true });
  const query = useQuery({
    queryKey: ["my-skills-gap", user?.empcloudOrgId, user?.empcloudUserId],
    queryFn: async () => {
      const result = await apiGet<SkillsGapResult>(`/analytics/skills-gap/${user?.empcloudUserId}`);
      if (!result.success || !result.data) throw new Error("Skills data unavailable");
      return result.data;
    },
    enabled: Boolean(user?.empcloudUserId && user?.empcloudOrgId), retry: 1,
  });
  const result = query.data;
  const competencies = [...(result?.competencies || [])].sort((a,b) => b.gap - a.gap || a.name.localeCompare(b.name));
  const gaps = competencies.filter(item => item.status === "gap").length;
  const readiness = Math.max(0, Math.min(100, Number(result?.overallReadiness) || 0));
  const radarData = competencies.slice(0, 8).map((item, index) => ({ axis: String(index + 1), name: item.name, current: rating(item.currentRating), required: rating(item.requiredRating) }));
  const filtered = competencies.filter(item => (status === "all" || item.status === status) && item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));

  return <div className="skills-workspace">
    <header className="skills-heading"><span className="skills-heading-icon"><Target size={25} aria-hidden="true" /></span><div><h1>{t("mySkillsGap.title")}</h1><p>{t("mySkillsGap.subtitle")}</p></div></header>
    {query.isPending ? <div className="skills-state" role="status"><Loader2 className="animate-spin" aria-hidden="true" size={25} />{t("common.loading")}</div>
    : query.isError ? <div className="skills-state" role="alert"><p>{t("mySkillsGap.loadError")}</p><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("myReviews.retry")}</button></div>
    : !competencies.length ? <div className="skills-state"><CircleDashed size={30} aria-hidden="true" /><p>{t("mySkillsGap.emptyTitle")}</p></div>
    : <>
      <div className="skills-summary">
        <section className="skill-readiness" aria-label={t("mySkillsGap.yourReadiness")}>
          <div className="skill-readiness-ring" role="progressbar" aria-label={t("mySkillsGap.yourReadiness")} aria-valuenow={readiness} aria-valuemin={0} aria-valuemax={100} style={{ background: `conic-gradient(var(--sg-accent) ${readiness}%,var(--sg-line) 0)` }}><span>{readiness}%</span></div>
          <div><h2>{t("mySkillsGap.yourReadiness")}</h2><p>{t("mySkillsGap.ratingNote")}</p></div>
        </section>
        <section className="skill-summary-card"><span className="skill-summary-icon development"><CircleDashed size={21} aria-hidden="true" /></span><div><h2>{t("mySkillsGap.needsDevelopment")}</h2><strong>{gaps}<small> / {competencies.length}</small></strong></div></section>
        <section className="skill-summary-card"><span className="skill-summary-icon"><CheckCircle2 size={21} aria-hidden="true" /></span><div><h2>{t("mySkillsGap.onTarget")}</h2><strong>{competencies.length - gaps}<small> / {competencies.length}</small></strong></div></section>
      </div>
      <section className="skills-panel skills-radar" aria-labelledby="skills-radar-title">
        <div className="skills-panel-header"><div><h2 id="skills-radar-title">{t("mySkillsGap.skillsRadar")}</h2><p>{t("mySkillsGap.radarScope", { count: radarData.length, total: competencies.length })}</p></div>
          <div className="skills-chart-legend"><span><i />{t("mySkillsGap.yourRating")}</span><span><i className="required" />{t("mySkillsGap.required")}</span></div>
        </div>
        <div className={`skills-comparison ${radarData.length < 3 ? "list-only" : ""}`}>
          {radarData.length >= 3 && <div className="skills-chart" role="img" aria-label={t("mySkillsGap.skillsRadarSubtitle")}>
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="86%">
                <PolarGrid stroke="var(--sg-grid)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: "var(--sg-ink)", fontSize: 12, fontWeight: 600 }} />
                <PolarRadiusAxis domain={[0,5]} tickCount={6} tick={{ fill: "var(--sg-muted)", fontSize: 11 }} axisLine={false} />
                <Radar name={t("mySkillsGap.required")} dataKey="required" stroke="var(--sg-required)" strokeWidth={2} strokeDasharray="5 4" fill="var(--sg-required)" fillOpacity={0.1} isAnimationActive={false} />
                <Radar name={t("mySkillsGap.yourRating")} dataKey="current" stroke="var(--sg-accent)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--sg-accent)" }} fill="var(--sg-accent)" fillOpacity={0.22} isAnimationActive={false} />
                <Tooltip labelFormatter={label => radarData.find(item => item.axis === String(label))?.name || label} contentStyle={{ background: "var(--sg-surface)", border: "1px solid var(--sg-line)", borderRadius: 9, color: "var(--sg-ink)" }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>}
          <ol className="skills-chart-key">{radarData.map(item => <li key={item.axis}><span className="skill-chart-index">{item.axis}</span><span className="skill-chart-name">{item.name}</span><span className="skill-chart-values"><b>{item.current}</b><span> / {item.required}</span></span></li>)}</ol>
        </div>
      </section>
      <section className="skills-panel skills-details" aria-labelledby="skills-details-title">
        <div className="skills-panel-header"><h2 id="skills-details-title">{t("mySkillsGap.competencyDetails")}</h2>
          <div className="skills-filters"><label className="skills-search"><Search size={15} aria-hidden="true" /><input aria-label={t("mySkillsGap.search")} placeholder={t("mySkillsGap.search")} value={search} onChange={event => update("search",event.target.value)} /></label>
            <label className="skills-status-filter"><span className="sr-only">{t("mySkillsGap.statusLabel")}</span><select value={status} onChange={event => update("status", event.target.value)}><option value="all">{t("myReviews.allStatuses")}</option>{["gap","meets","exceeds"].map(value => <option key={value} value={value}>{t(statusKeys[value])}</option>)}</select></label>
          </div>
        </div>
        <div className="skills-table-scroll" role="region" tabIndex={0} aria-label={t("mySkillsGap.competencyDetails")}>
          <table><thead><tr><th scope="col">{t("mySkillsGap.competency")}</th><th scope="col">{t("mySkillsGap.current")}</th><th scope="col">{t("mySkillsGap.progress")}</th><th scope="col">{t("mySkillsGap.required")}</th><th scope="col">{t("mySkillsGap.gap")}</th><th scope="col">{t("mySkillsGap.statusLabel")}</th></tr></thead>
            <tbody>{filtered.map(comp => <tr key={comp.competency_id}><th scope="row">{comp.name}</th><td>{comp.currentRating}</td>
              <td><div className={`skill-gap-track ${comp.status}`} role="progressbar" aria-label={comp.name} aria-valuemin={0} aria-valuemax={5} aria-valuenow={rating(comp.currentRating)} aria-valuetext={`${t("mySkillsGap.current")}: ${comp.currentRating}; ${t("mySkillsGap.requiredValue", { value: comp.requiredRating })}`}><span style={{ width: `${rating(comp.currentRating) * 20}%` }} /><i style={{ insetInlineStart: `calc(${rating(comp.requiredRating) * 20}% - 2px)` }} /></div></td>
              <td>{comp.requiredRating}</td><td>{comp.gap > 0 ? `-${comp.gap}` : comp.gap < 0 ? `+${Math.abs(comp.gap)}` : "0"}</td><td><span className={`skill-status ${comp.status}`}>{t(statusKeys[comp.status])}</span></td></tr>)}</tbody>
          </table>
        </div>
        {!filtered.length && <div className="skills-no-match"><p>{t("mySkillsGap.noMatches")}</p><button type="button" onClick={() => setParams({})}>{t("myGoals.clearFilters")}</button></div>}
      </section>
      {!!result?.recommendations?.length && <section className="skills-panel skills-learning"><div className="skills-panel-header"><h2><Lightbulb size={18} aria-hidden="true" />{t("mySkillsGap.recommendedLearning")}</h2></div><div className="skills-learning-list">{result.recommendations.map((item,index) => <article key={index}><h3>{item.competency}</h3><span>{t("mySkillsGap.gapValue", { value: item.gap })}</span><p>{item.recommendation}</p></article>)}</div></section>}
    </>}
  </div>;
}
