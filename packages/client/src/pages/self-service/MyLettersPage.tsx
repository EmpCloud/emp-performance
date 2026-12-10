import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FileText, Download, Loader2, Mail, Search, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { apiGet, api } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import { formatDate } from "@/lib/utils";
import "./my-letters.css";

interface PerformanceLetter {
  id: string; type: string; content: string; sent_at: string | null; created_at: string; cycle_id: string | null;
}
interface LetterPage { data: PerformanceLetter[]; total: number; page: number; perPage: number; totalPages: number; }
const TYPE_OPTIONS = ["appraisal", "increment", "promotion", "confirmation", "warning"];
async function downloadLetter(id: string, type: string) {
  const result = await api.get(`/letters/${id}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(result.data as Blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = `letter_${type}_${id}.html`;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MyLettersPage() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const type = TYPE_OPTIONS.includes(params.get("type") || "") ? params.get("type")! : "";
  const pageValue = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const [searchInput, setSearchInput] = useState(search);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  useEffect(() => { setSearchInput(search); setExpandedId(null); }, [search, type, page]);
  const update = (values: Record<string,string>) => setParams(current => {
    const next = new URLSearchParams(current); next.delete("page");
    Object.entries(values).forEach(([key,value]) => value ? next.set(key,value) : next.delete(key));
    return next;
  });
  const query = useQuery({
    queryKey: ["my-letters", user?.empcloudOrgId, user?.empcloudUserId, page, search, type],
    queryFn: async () => {
      const result = await apiGet<LetterPage>("/letters/my", { page, perPage: 10, ...(search ? { search } : {}), ...(type ? { type } : {}) });
      if (!result.success || !result.data) throw new Error("Letters unavailable");
      return result.data;
    },
    enabled: Boolean(user?.empcloudUserId && user?.empcloudOrgId), retry: 1,
  });
  const pagination = query.data;
  useEffect(() => {
    if (!query.isSuccess || query.isFetching || !pagination) return;
    const lastPage = Math.max(1,pagination.totalPages);
    if (page > lastPage) setParams(current => { const next = new URLSearchParams(current); next.set("page",String(lastPage)); return next; }, { replace: true });
  }, [query.isSuccess, query.isFetching, pagination, page, setParams]);
  const download = useMutation({
    mutationFn: ({ id, type }: { id: string; type: string }) => downloadLetter(id,type),
    onError: () => toast.error(t("myLetters.downloadError")),
  });
  const typeLabel = (value: string) => TYPE_OPTIONS.includes(value) ? t(`myLetters.types.${value}`) : value;
  return <div className="letters-workspace">
    <header className="letters-heading"><span className="letters-heading-icon"><FileText size={25} aria-hidden="true" /></span><div><h1>{t("myLetters.title")}</h1><p>{t("myLetters.subtitle")}</p></div></header>
    <section className="letters-panel" aria-labelledby="letters-list-heading">
      <div className="letters-toolbar">
        <form role="search" onSubmit={event => { event.preventDefault(); update({ search: searchInput.trim() }); }}>
          <label className="letters-search"><Search size={16} aria-hidden="true" /><input name="letter-search" aria-label={t("myLetters.searchLabel")} placeholder={t("myLetters.searchLabel")} value={searchInput} onChange={event => setSearchInput(event.target.value)} /><button type="submit">{t("myGoals.searchAction")}</button></label>
        </form>
        <label className="letters-type-filter">{t("myLetters.letterType")}<select value={type} onChange={event => update({ type: event.target.value })}><option value="">{t("myLetters.allTypes")}</option>{TYPE_OPTIONS.map(value => <option key={value} value={value}>{typeLabel(value)}</option>)}</select></label>
      </div>
      <div className="letters-list-heading"><h2 id="letters-list-heading">{t("myLetters.title")}</h2><span role="status">{query.isPending ? t("common.loading") : !query.isError && t("myLetters.resultCount", { count: pagination?.total ?? 0 })}</span></div>
      {query.isPending ? <div className="letters-state" role="status"><Loader2 size={24} className="animate-spin" aria-hidden="true" /><p>{t("common.loading")}</p></div>
      : query.isError ? <div className="letters-state" role="alert"><FileText size={27} aria-hidden="true" /><h3>{t("myLetters.loadError")}</h3><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("myReviews.retry")}</button></div>
      : !pagination?.data.length ? <div className="letters-state"><span className="letters-empty-icon"><FileText size={27} aria-hidden="true" /></span><h3>{t(search || type ? "myLetters.emptyFiltered" : "myLetters.empty")}</h3><p>{t(search || type ? "myLetters.filteredHelp" : "myLetters.emptyHelp")}</p>{(search || type) && <button type="button" onClick={() => update({ search: "", type: "" })}>{t("myGoals.clearFilters")}</button>}</div>
      : <div className="personal-letters-list">{pagination.data.map(letter => <article className="personal-letter" key={letter.id}>
        <div className="letter-row">
          <button type="button" className="letter-preview-toggle" aria-expanded={expandedId === letter.id} aria-controls={`letter-content-${letter.id}`} onClick={() => setExpandedId(current => current === letter.id ? null : letter.id)}>
            <span className={`letter-type-icon ${letter.type}`}><FileText size={21} aria-hidden="true" /></span>
            <span className="letter-identity"><strong>{typeLabel(letter.type)}</strong><span>{t("myLetters.issuedOn", { date: formatDate(letter.created_at,i18n.resolvedLanguage) })}</span></span>
            {letter.sent_at && <span className="letter-sent"><Mail size={13} aria-hidden="true" />{t("myLetters.sent")}</span>}
            <span className="letter-view-label">{t("myLetters.viewLetter")}{expandedId === letter.id ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}</span>
          </button>
          <button type="button" className="letter-download" onClick={() => download.mutate({ id: letter.id, type: letter.type })} disabled={download.isPending} aria-label={`${t("myLetters.download")}: ${typeLabel(letter.type)}`}><Download size={15} aria-hidden="true" />{download.isPending && download.variables?.id === letter.id ? t("common.loading") : t("myLetters.download")}</button>
        </div>
        {expandedId === letter.id && <div id={`letter-content-${letter.id}`} className="letter-content" role="region" aria-label={typeLabel(letter.type)}>
          <div className="letter-document">{letter.content}</div>
        </div>}
      </article>)}</div>}
      {pagination && !query.isError && pagination.totalPages > 1 && <nav className="letters-pagination" aria-label={t("myLetters.title")}><span>{t("myReviews.pageSummary", { page: pagination.page, total: pagination.totalPages })}</span><div><button type="button" disabled={page <= 1 || query.isFetching} onClick={() => update({ page: String(page-1) })}>{t("myReviews.previous")}</button><button type="button" disabled={page >= pagination.totalPages || query.isFetching} onClick={() => update({ page: String(page+1) })}>{t("myReviews.next")}</button></div></nav>}
    </section>
  </div>;
}
