import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  FileText,
  Send,
  Download,
  Loader2,
  Plus,
  Eye,
  X,
  Mail,
  Settings,
  Search,
  RefreshCw,
  Ban,
} from "lucide-react";
import { apiGet, apiPost, api } from "@/api/client";
import { DeleteRecordButton } from "@/components/DeleteRecordButton";
import { useConfirm } from "@/components/ConfirmDialog";
import { formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/lib/auth-store";
import toast from "react-hot-toast";
import "../self-service/my-letters.css";
import "./generated-letters.css";
import type {
  GeneratedPerformanceLetter,
  PerformanceLetterTemplate,
  PaginatedResponse,
  ReviewCycle,
} from "@emp-performance/shared";

interface OrgUser {
  id: number;
  full_name: string;
  email: string;
}

const TYPE_COLORS: Record<string, string> = {
  appraisal: "bg-blue-100 text-blue-700",
  increment: "bg-green-100 text-green-700",
  promotion: "bg-purple-100 text-purple-700",
  confirmation: "bg-amber-100 text-amber-700",
  warning: "bg-red-100 text-red-700",
};

const TYPE_LABELS: Record<string, string> = {
  appraisal: "Appraisal",
  increment: "Increment",
  promotion: "Promotion",
  confirmation: "Confirmation",
  warning: "Warning",
};

async function downloadLetter(letter: GeneratedPerformanceLetter) {
  const res = await api.get(`/letters/${letter.id}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `letter_${letter.type}_employee_${letter.employee_id}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function GeneratedLettersPage() {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const filterType = Object.hasOwn(TYPE_LABELS, params.get("type") || "") ? params.get("type")! : "";
  const filterStatus = ["draft", "sent", "voided"].includes(params.get("status") || "") ? params.get("status")! : "";
  const search = params.get("search") || "";
  const [searchInput, setSearchInput] = useState(search);
  function update(values: Record<string,string>, replace = false) {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in values)) next.delete("page");
    Object.entries(values).forEach(([key,value]) => value ? next.set(key,value) : next.delete(key));
    setParams(next, { replace });
  }
  useEffect(() => setSearchInput(search), [search]);
  const setPage = (value: number) => update({ page: String(value) });
  const preview = useRef<HTMLDialogElement>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [viewingLetter, setViewingLetter] = useState<GeneratedPerformanceLetter | null>(null);

  // Generate form state
  const [genEmployeeId, setGenEmployeeId] = useState("");
  const [genTemplateId, setGenTemplateId] = useState("");
  const [genCycleId, setGenCycleId] = useState("");
  const [genTypeFilter, setGenTypeFilter] = useState("");

  const { data: usersData, isError: usersError, refetch: retryUsers } = useQuery({
    queryKey: ["users", "letters", user?.empcloudOrgId],
    queryFn: () => apiGet<OrgUser[]>("/users"),
  });
  const orgUsers: OrgUser[] = usersData?.data ?? [];

  const { data: cyclesData } = useQuery({
    queryKey: ["review-cycles", "letters-picker", user?.empcloudOrgId],
    queryFn: () => apiGet<PaginatedResponse<ReviewCycle>>("/review-cycles", { perPage: 100 }),
  });
  const cycles: ReviewCycle[] = cyclesData?.data?.data ?? [];

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["generated-letters", user?.empcloudOrgId, user?.empcloudUserId, page, filterType, filterStatus, search],
    queryFn: async () => {
      const result = await apiGet<PaginatedResponse<GeneratedPerformanceLetter>>("/letters", {
        page,
        perPage: 20,
        ...(filterType && { type: filterType }),
        ...(filterStatus && { status: filterStatus }),
        ...(search && { search }),
      });
      if (!result.success || !result.data) throw new Error("Letters unavailable");
      return result;
    },
    retry: 1,
  });

  const letters = data?.data?.data ?? [];
  const pagination = data?.data;
  useEffect(() => { if (!pagination || isFetching || isError) return; const last = Math.max(1, pagination.totalPages); if (page > last) update({ page: String(last) }, true); }, [pagination, isFetching, isError, page]);
  useEffect(() => { if (viewingLetter && preview.current && !preview.current.open) preview.current.showModal(); }, [viewingLetter]);
  useEffect(() => { if (!viewingLetter || !data?.data) return; const current = data.data.data.find(letter => letter.id === viewingLetter.id); if (current && current !== viewingLetter) setViewingLetter(current); }, [data]);
  const downloadMutation = useMutation({ mutationFn: downloadLetter, onError: () => toast.error(t("myLetters.downloadError")) });
  const filtered = !!(filterType || filterStatus || search);
  function clearFilters() { setSearchInput(""); setParams({}); }


  const { data: templatesData, isError: templatesError, refetch: retryTemplates } = useQuery({
    queryKey: ["letter-templates-all", user?.empcloudOrgId],
    queryFn: () =>
      apiGet<PaginatedResponse<PerformanceLetterTemplate>>("/letters/templates", {
        perPage: 100,
      }),
  });

  const templates = templatesData?.data?.data ?? [];

  // When generating, narrow the template dropdown by letter type so the
  // user picks a template that matches the letter they intend to send (#20).
  const visibleTemplates = useMemo(() => {
    if (!genTypeFilter) return templates;
    return templates.filter((t) => t.type === genTypeFilter);
  }, [templates, genTypeFilter]);

  // L6: pre-select the default template for the chosen type when available.
  useEffect(() => {
    if (genTemplateId) return;
    const def = visibleTemplates.find((t) => t.is_default);
    if (def) setGenTemplateId(def.id);
  }, [visibleTemplates, genTemplateId]);

  const generateMutation = useMutation({
    mutationFn: async (body: { employee_id: number; template_id: string; cycle_id?: string }) => {
      const result = await apiPost<GeneratedPerformanceLetter>("/letters/generate", body);
      if (!result.success) throw new Error("Generation failed");
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["generated-letters"] });
      setShowGenerate(false);
      setGenEmployeeId("");
      setGenTemplateId("");
      setGenCycleId("");
    },
  });

  const sendMutation = useMutation({
    mutationFn: async (letterId: string) => { const result = await apiPost(`/letters/${letterId}/send`); if (!result.success) throw new Error("Letter update failed"); return result; },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["generated-letters"] });
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: async (letterId: string) => { const result = await apiPost(`/letters/${letterId}/regenerate`); if (!result.success) throw new Error("Letter update failed"); return result; },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["generated-letters"] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: async (letterId: string) => { const result = await apiPost(`/letters/${letterId}/void`); if (!result.success) throw new Error("Letter update failed"); return result; },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["generated-letters"] });
      setViewingLetter(null);
    },
  });

  return (
    <div className="letters-workspace gl-workspace">
      <header className="letters-heading"><span className="letters-heading-icon" aria-hidden="true"><FileText size={25} /></span><div><h1>{t("generatedLettersUI.title")}</h1><p>{t("generatedLettersUI.subtitle")}</p></div>
        <div className="gl-heading-actions"><Link className="gl-secondary" to="/letters/templates"><Settings size={16} aria-hidden="true"/>{t("generatedLettersUI.manageTemplates")}</Link><button className="gl-primary" disabled={generateMutation.isPending} onClick={() => { generateMutation.reset(); setShowGenerate(value => !value); }} aria-expanded={showGenerate} aria-controls="letter-generator"><Plus size={16} aria-hidden="true"/>{t("generatedLettersUI.generateLetter")}</button></div>
      </header>
      {/* Generate Form */}
      {showGenerate && (
        <div id="letter-generator" className="gl-generator">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Generate Letter</h2>
          {(usersError || templatesError) && <div role="alert" className="gl-error">Unable to load employees or templates. <button className="gl-secondary" onClick={() => {void retryUsers();void retryTemplates();}}>Try again</button></div>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              generateMutation.mutate({
                employee_id: Number(genEmployeeId),
                template_id: genTemplateId,
                ...(genCycleId && { cycle_id: genCycleId }),
              });
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="gen-employee" className="block text-sm font-medium text-gray-700 mb-1">
                Employee <span className="text-red-500">*</span>
              </label>
              <select id="gen-employee"
                value={genEmployeeId}
                onChange={(e) => setGenEmployeeId(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">— Select an employee —</option>
                {orgUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="gen-type" className="block text-sm font-medium text-gray-700 mb-1">
                  Letter Type
                </label>
                <select id="gen-type"
                  value={genTypeFilter}
                  onChange={(e) => {
                    setGenTypeFilter(e.target.value);
                    setGenTemplateId("");
                  }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  <option value="">All types</option>
                  {Object.entries(TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gen-template" className="block text-sm font-medium text-gray-700 mb-1">
                  Template <span className="text-red-500">*</span>
                </label>
                <select id="gen-template"
                  value={genTemplateId}
                  onChange={(e) => setGenTemplateId(e.target.value)}
                  required
                  disabled={visibleTemplates.length === 0}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-gray-50"
                >
                  <option value="">
                    {visibleTemplates.length === 0
                      ? genTypeFilter
                        ? `No ${TYPE_LABELS[genTypeFilter] ?? genTypeFilter} templates yet`
                        : "No templates yet"
                      : "— Select a template —"}
                  </option>
                  {visibleTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({TYPE_LABELS[t.type] ?? t.type})
                      {t.is_default ? " · default" : ""}
                    </option>
                  ))}
                </select>
                {visibleTemplates.length === 0 && (
                  <p className="mt-1 text-xs text-gray-500">
                    <Link
                      to="/letters/templates"
                      className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700"
                    >
                      <Settings className="h-3 w-3" />
                      Manage templates
                    </Link>{" "}
                    to add one before generating.
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="gen-cycle" className="block text-sm font-medium text-gray-700 mb-1">
                Review Cycle (optional)
              </label>
              <select id="gen-cycle"
                value={genCycleId}
                onChange={(e) => setGenCycleId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">— No cycle —</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {generateMutation.isError && <p role="alert" className="gl-error">{t("generatedLettersUI.generateError")}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={generateMutation.isPending}
                onClick={() => setShowGenerate(false)}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={generateMutation.isPending || !genEmployeeId || !genTemplateId}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {generateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Generate
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Letter Preview Modal */}
      {viewingLetter && (
        <dialog ref={preview} className="gl-preview" aria-labelledby="letter-preview-title" onCancel={() => setViewingLetter(null)}>
          <div className="gl-preview-inner">
            <button
              aria-label={t("common.close")}
              onClick={() => setViewingLetter(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 id="letter-preview-title" className="text-lg font-semibold text-gray-900 mb-1">{t("generatedLettersUI.preview")}</h2>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <StatusBadge
                colorClass={TYPE_COLORS[viewingLetter.type] ?? "bg-gray-100 text-gray-700"}
                className="px-2"
              >
                {TYPE_LABELS[viewingLetter.type] ?? viewingLetter.type}
              </StatusBadge>
              <span className="text-xs text-gray-400">
                Employee #{viewingLetter.employee_id}
              </span>
              <span className="text-xs text-gray-400">
                Generated {formatDate(viewingLetter.created_at, i18n.resolvedLanguage)}
              </span>
            </div>
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="whitespace-pre-wrap text-sm text-gray-800 leading-relaxed">
                {viewingLetter.content}
              </div>
            </div>
            {(sendMutation.isError || regenerateMutation.isError || voidMutation.isError) && <p role="alert" className="gl-error">{t("generatedLettersUI.actionError")}</p>}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                disabled={downloadMutation.isPending}
                onClick={() => downloadMutation.mutate(viewingLetter)}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4" />
                Download
              </button>
              {!viewingLetter.sent_at && !viewingLetter.voided_at && (
                <button
                  onClick={() => regenerateMutation.mutate(viewingLetter.id)}
                  disabled={regenerateMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  Regenerate
                </button>
              )}
              {!viewingLetter.voided_at && (
                <button
                  onClick={async () => {
                    preview.current?.close();
                    if (
                      await confirm({
                        title: "Void letter?",
                        message: "Void this letter? This cannot be undone.",
                        confirmLabel: "Void",
                        variant: "danger",
                      })
                    ) {
                      voidMutation.mutate(viewingLetter.id);
                    }
                    preview.current?.showModal();
                  }}
                  disabled={voidMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Ban className="h-4 w-4" />
                  Void
                </button>
              )}
              {!viewingLetter.sent_at && !viewingLetter.voided_at && (
                <button
                  disabled={sendMutation.isPending}
                  onClick={() => {
                    sendMutation.mutate(viewingLetter.id);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
                >
                  <Send className="h-4 w-4" />
                  Send
                </button>
              )}
            </div>
          </div>
        </dialog>
      )}

      <section className="letters-panel" aria-labelledby="generated-list-heading">
        <div className="gl-toolbar"><form role="search" onSubmit={event => { event.preventDefault(); update({ search: searchInput.trim() }); }}><label htmlFor="generated-search">{t("generatedLettersUI.search")}</label><div className="letters-search"><Search size={17} aria-hidden="true"/><input id="generated-search" type="search" name="search" autoComplete="off" value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder={t("generatedLettersUI.searchPlaceholder")}/><button>{t("myGoals.searchAction")}</button></div></form>
          <label>{t("generatedLettersUI.type")}<select value={filterType} onChange={event => update({ type: event.target.value })}><option value="">{t("generatedLettersUI.allTypes")}</option>{Object.keys(TYPE_LABELS).map(value => <option key={value} value={value}>{t(`myLetters.types.${value}`, {defaultValue:TYPE_LABELS[value]})}</option>)}</select></label>
          <label>{t("common.status")}<select value={filterStatus} onChange={event => update({ status: event.target.value })}><option value="">{t("generatedLettersUI.allStatuses")}</option>{["draft","sent","voided"].map(value => <option key={value} value={value}>{t(`generatedLettersUI.status.${value}`)}</option>)}</select></label>
        </div>
        <div className="letters-list-heading"><h2 id="generated-list-heading">{t("generatedLettersUI.listTitle")}</h2><span role="status">{isLoading?t("common.loading"):!isError&&t("generatedLettersUI.count",{count:pagination?.total||0})}</span></div>
        {(sendMutation.isError || regenerateMutation.isError || voidMutation.isError) && <p role="alert" className="gl-error gl-list-error">{t("generatedLettersUI.actionError")}</p>}
        {isLoading?<div className="letters-state" role="status"><Loader2 className="animate-spin" aria-hidden="true"/>{t("common.loading")}</div>:isError?<div className="letters-state" role="alert"><h3>{t("generatedLettersUI.loadError")}</h3><p>{t("generatedLettersUI.retryHelp")}</p><button disabled={isFetching} onClick={() => void refetch()}>{t("myReviews.retry")}</button></div>:!letters.length?<div className="letters-state"><span className="letters-empty-icon" aria-hidden="true"><FileText size={28}/></span><h3>{t(filtered?"generatedLettersUI.filteredEmpty":"generatedLettersUI.empty")}</h3><p>{t(filtered?"generatedLettersUI.filterHelp":"generatedLettersUI.emptyHelp")}</p>{filtered?<button onClick={clearFilters}>{t("myGoals.clearFilters")}</button>:<button className="gl-primary" onClick={() => {setShowGenerate(true);generateMutation.reset();}}><Plus size={15} aria-hidden="true"/>{t("generatedLettersUI.generateLetter")}</button>}</div>:<div className="gl-list">{letters.map(letter => {
          const name=orgUsers.find(person => person.id===letter.employee_id)?.full_name || t("generatedLettersUI.employeeNumber",{id:letter.employee_id});
          const status=letter.voided_at?"voided":letter.sent_at?"sent":"draft";
          return <article key={letter.id} className="gl-letter"><span className="gl-letter-icon" aria-hidden="true"><FileText size={21}/></span><div className="gl-identity"><h3>{name}<span className={`gl-status ${status}`}>{t(`generatedLettersUI.status.${status}`)}</span></h3><p><span className="gl-type">{t(`myLetters.types.${letter.type}`,{defaultValue:TYPE_LABELS[letter.type]||letter.type})}</span><span>{t("generatedLettersUI.generated")} <time dateTime={letter.created_at}>{formatDate(letter.created_at,i18n.resolvedLanguage)}</time></span></p></div><div className="gl-letter-actions"><button aria-label={t("generatedLettersUI.viewFor",{name})} onClick={() => {sendMutation.reset();regenerateMutation.reset();voidMutation.reset();setViewingLetter(letter);}}><Eye size={15} aria-hidden="true"/>{t("generatedLettersUI.view")}</button><button disabled={downloadMutation.isPending} aria-label={t("generatedLettersUI.downloadFor",{name})} onClick={() => downloadMutation.mutate(letter)}><Download size={15} aria-hidden="true"/><span>{t("generatedLettersUI.download")}</span></button>{status==="draft"&&<button className="gl-send" disabled={sendMutation.isPending} aria-label={t("generatedLettersUI.sendFor",{name})} onClick={() => sendMutation.mutate(letter.id)}><Send size={15} aria-hidden="true"/>{t("generatedLettersUI.send")}</button>}<DeleteRecordButton url={`/letters/${letter.id}`} queryKey="generated-letters" name={`letter for ${name}`} message="Delete this letter? The employee will no longer be able to access it in Performance. A copy already sent by email cannot be recalled."/></div></article>;
        })}</div>}
        {pagination && !isError && pagination.totalPages>1 && <nav className="letters-pagination" aria-label={t("generatedLettersUI.pagination")}><span>{t("myReviews.pageSummary",{page,total:pagination.totalPages})}</span><div><button disabled={page<=1||isFetching} onClick={() => setPage(page-1)}>{t("myReviews.previous")}</button><button disabled={page>=pagination.totalPages||isFetching} onClick={() => setPage(page+1)}>{t("myReviews.next")}</button></div></nav>}
      </section>
    </div>
  );
}
