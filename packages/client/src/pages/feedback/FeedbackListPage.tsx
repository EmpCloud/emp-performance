import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Globe2, Heart, Lightbulb, Loader2, LockKeyhole, MessageSquare, Search, Send, Trash2 } from "lucide-react";
import { apiGet, apiDelete } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialog";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/auth-store";
import toast from "react-hot-toast";
import "./feedback-list.css";

interface FeedbackItem {
  id: string; from_user_id: number | null; from_user_name: string | null;
  to_user_id: number; to_user_name: string | null; type: string; visibility: string;
  message: string; tags: string | string[] | null; is_anonymous: boolean; created_at: string;
}
interface FeedbackPage { data: FeedbackItem[]; total: number; page: number; perPage: number; totalPages: number; }
const admins = new Set(["super_admin", "org_admin", "hr_admin", "hr_manager"]);
const types = ["all", "kudos", "constructive", "general"];
const icons = { kudos: Heart, constructive: MessageSquare, general: Lightbulb };
function parseTags(value: FeedbackItem["tags"]): string[] {
  try {
    const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? [...new Set(parsed.filter((tag): tag is string => typeof tag === "string" && !!tag.trim()))] : [];
  } catch { return []; }
}
function FeedbackCard({ item }: { item: FeedbackItem }) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore(state => state.user);
  const confirm = useConfirm();
  const cache = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const type = item.type in icons ? item.type as keyof typeof icons : "general";
  const Icon = icons[type];
  const sender = item.is_anonymous || item.from_user_id == null ? t("myFeedback.anonymous") : item.from_user_name || t("myFeedback.userNumber", { id: item.from_user_id });
  const recipient = item.to_user_name || t("myFeedback.userNumber", { id: item.to_user_id });
  const canDelete = !!user && (admins.has(user.role) || item.from_user_id === user.empcloudUserId);
  const deletion = useMutation({
    mutationFn: async () => { const response = await apiDelete(`/feedback/${item.id}`); if (!response.success) throw new Error("Delete failed"); },
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ["feedback"] }); toast.success(t("myFeedback.deleteSuccess")); },
  });
  const validDate = Number.isFinite(new Date(item.created_at).getTime());
  return <article className={`af-card af-${type}`} aria-label={t("allFeedbackUI.postFor", { name: recipient })}>
    <span className="af-type-icon" aria-hidden="true"><Icon size={19} /></span>
    <div className="af-content">
      <header className="af-card-heading"><div className="af-people"><strong>{sender}</strong><ArrowRight size={14} aria-label={t("allFeedbackUI.to")} /><strong>{recipient}</strong></div>
        <div className="af-metadata"><span className="af-type">{t(`myFeedback.types.${item.type}`, { defaultValue: item.type })}</span><span className="af-visibility">{item.visibility === "public" ? <Globe2 size={12} aria-hidden="true" /> : <LockKeyhole size={12} aria-hidden="true" />}{t(`allFeedbackUI.visibility.${item.visibility}`, { defaultValue: item.visibility })}</span><time dateTime={validDate ? item.created_at : undefined}>{validDate ? formatDate(item.created_at, i18n.resolvedLanguage) : t("allFeedbackUI.noDate")}</time></div>
      </header>
      <p id={`feedback-${item.id}`} className={`af-message${!expanded && item.message.length > 450 ? " af-clamped" : ""}`}>{item.message}</p>
      {item.message.length > 450 && <button className="af-more" aria-expanded={expanded} aria-controls={`feedback-${item.id}`} onClick={() => setExpanded(value => !value)}>{t(expanded ? "kudosWall.showLess" : "kudosWall.showMore")}</button>}
      {parseTags(item.tags).length > 0 && <ul className="af-tags" aria-label={t("allFeedbackUI.tags")}>{parseTags(item.tags).map(tag => <li key={tag}>#{tag}</li>)}</ul>}
      {deletion.isError && <p className="af-error" role="alert">{t("allFeedbackUI.deleteError")}</p>}
    </div>
    <div className="af-card-side">
      {canDelete && <button className="af-delete" aria-label={t("allFeedbackUI.deleteFor", { name: recipient })} title={t("myFeedback.deleteAction")} disabled={deletion.isPending} onClick={async () => {
        if (await confirm({ title: t("myFeedback.deleteTitle"), message: t("myFeedback.deleteMessage"), confirmLabel: t("common.delete"), variant: "danger" })) deletion.mutate();
      }}>{deletion.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}</button>}
    </div>
  </article>;
}
export function FeedbackListPage() {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const type = types.includes(params.get("type") || "") ? params.get("type")! : "all";
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const [input, setInput] = useState(search);
  function update(key: string, value: string, replace = false) {
    const next = new URLSearchParams(window.location.search);
    value ? next.set(key, value) : next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace });
  }
  useEffect(() => setInput(search), [search]);
  useEffect(() => { if (input.trim() === search) return; const timer = setTimeout(() => update("search", input.trim(), true), 300); return () => clearTimeout(timer); }, [input, search]);
  const query = useQuery({
    queryKey: ["feedback", "all", user?.empcloudOrgId, user?.empcloudUserId, type, search, page],
    queryFn: async () => {
      const response = await apiGet<FeedbackPage>("/feedback", { page, perPage: 20, type: type === "all" ? undefined : type, search: search || undefined });
      if (!response.success || !response.data) throw new Error("Feedback unavailable");
      return response.data;
    }, retry: 1,
  });
  useEffect(() => {
    if (!query.isSuccess || query.isFetching) return;
    const last = Math.max(1, query.data.totalPages);
    if (page > last) update("page", String(last), true);
  }, [query.isSuccess, query.isFetching, query.data, page]);
  const filtered = !!search || type !== "all";
  function clear() { setInput(""); setParams({}); }
  return <div className="af-workspace">
    <header className="af-heading"><span className="af-heading-icon" aria-hidden="true"><MessageSquare size={24} /></span><div><h1>{t("allFeedbackUI.title")}</h1><p>{t("allFeedbackUI.subtitle")}</p></div><Link className="af-primary" to="/feedback/give"><Send size={16} aria-hidden="true" />{t("myFeedback.giveFeedback")}</Link></header>
    <section className="af-panel" aria-labelledby="feedback-list-title">
      <div className="af-toolbar"><div className="af-filters" role="group" aria-label={t("allFeedbackUI.filterType")}>{types.map(value => <button key={value} aria-pressed={type === value} onClick={() => update("type", value === "all" ? "" : value)}>{t(value === "all" ? "allFeedbackUI.all" : `myFeedback.types.${value}`)}</button>)}</div>
        <form role="search" onSubmit={event => { event.preventDefault(); update("search", input.trim()); }}><div className="af-search"><Search size={17} aria-hidden="true" /><input type="search" name="feedback-search" autoComplete="off" aria-label={t("allFeedbackUI.search")} placeholder={t("allFeedbackUI.searchPlaceholder")} value={input} onChange={event => setInput(event.target.value)} /><button type="submit">{t("myGoals.searchAction")}</button></div></form>
      </div>
      <div className="af-list-heading"><h2 id="feedback-list-title">{t("allFeedbackUI.listTitle")}</h2><span role="status">{query.isPending ? t("common.loading") : !query.isError && t("allFeedbackUI.count", { count: query.data?.total || 0 })}</span></div>
      {query.isPending ? <div className="af-state" role="status"><Loader2 className="animate-spin" aria-hidden="true" />{t("common.loading")}</div> : query.isError ? <div className="af-state" role="alert"><MessageSquare size={28} aria-hidden="true" /><h3>{t("allFeedbackUI.loadError")}</h3><p>{t("allFeedbackUI.retryHelp")}</p><button disabled={query.isFetching} onClick={() => void query.refetch()}>{t("myReviews.retry")}</button></div> : !query.data.data.length ? <div className="af-state"><MessageSquare size={28} aria-hidden="true" /><h3>{t(filtered ? "allFeedbackUI.filteredEmpty" : "allFeedbackUI.empty")}</h3><p>{t(filtered ? "allFeedbackUI.filterHelp" : "allFeedbackUI.emptyHelp")}</p>{filtered ? <button onClick={clear}>{t("myGoals.clearFilters")}</button> : <Link className="af-primary" to="/feedback/give">{t("myFeedback.giveFeedback")}</Link>}</div> : <div className="af-list">{query.data.data.map(item => <FeedbackCard key={item.id} item={item} />)}</div>}
      {query.isSuccess && query.data.totalPages > 1 && <nav className="af-pagination" aria-label={t("allFeedbackUI.pagination")}><span>{t("myReviews.pageSummary", { page, total: query.data.totalPages })}</span><div><button disabled={page <= 1 || query.isFetching} onClick={() => update("page", String(page - 1))}>{t("myReviews.previous")}</button><button disabled={page >= query.data.totalPages || query.isFetching} onClick={() => update("page", String(page + 1))}>{t("myReviews.next")}</button></div></nav>}
    </section>
  </div>;
}
