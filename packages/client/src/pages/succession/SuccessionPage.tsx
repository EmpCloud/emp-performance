import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import "./succession.css";
import {
  Loader2,
  Plus,
  Users,
  Shield,
  ChevronRight,
  Search,
  X,
  Trash2,
} from "lucide-react";
import { apiGet, apiPost, apiDelete } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/lib/auth-store";
import type { PaginatedResponse } from "@emp-performance/shared";
import { StatusBadge } from "@/components/StatusBadge";
import { Pagination } from "@/components/Pagination";
import { useTranslation } from "react-i18next";

interface SuccessionPlan {
  id: string;
  organization_id: number;
  position_title: string;
  current_holder_id: number | null;
  department: string | null;
  criticality: string;
  status: string;
  candidate_count: number;
  created_at: string;
}

const CRITICALITY_COLORS: Record<string, string> = {
  low: "bg-gray-100 text-gray-700",
  medium: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

const STATUS_COLORS: Record<string, string> = {
  identified: "bg-blue-100 text-blue-700",
  developing: "bg-amber-100 text-amber-700",
  ready: "bg-green-100 text-green-700",
};

export function SuccessionPage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const role = useAuthStore((state) => state.user?.role);
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const user = useAuthStore(state => state.user);
  const [params,setParams] = useSearchParams();
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage>0 ? rawPage : 1;
  const search = params.get("search") || "";
  const criticality = ["low","medium","high","critical"].includes(params.get("criticality") || "") ? params.get("criticality")! : "";
  const status = ["identified","developing","ready"].includes(params.get("status") || "") ? params.get("status")! : "";
  const [input,setInput] = useState(search);
  const dialog = useRef<HTMLDialogElement>(null);
  const update=(key:string,value:string,replace=false)=>{const next=new URLSearchParams(window.location.search);value?next.set(key,value):next.delete(key);if(key!=="page")next.delete("page");setParams(next,{replace});};
  const setPage=(value:number)=>update("page",String(value));
  useEffect(()=>setInput(search),[search]);
  useEffect(()=>{if(input.trim()===search)return;const timer=setTimeout(()=>update("search",input.trim(),true),300);return()=>clearTimeout(timer);},[input,search]);
  useEffect(()=>{if(showCreate && dialog.current && !dialog.current.open)dialog.current.showModal();},[showCreate]);
  const [form, setForm] = useState({
    position_title: "",
    department: "",
    criticality: "medium",
    current_holder_id: "",
  });

  const { data: plansData, isLoading, isError: plansError, isFetching, refetch } = useQuery({
    queryKey: ["succession-plans", user?.empcloudOrgId, user?.empcloudUserId, page, search, criticality, status],
    queryFn: async () => { const result=await apiGet<PaginatedResponse<SuccessionPlan>>("/succession-plans", {
        page,
        perPage: 20,
        ...(search && { search }),
        ...(criticality && { criticality }),
        ...(status && { status }),
      });if(!result.success || !result.data)throw new Error("Plans unavailable");return result;},retry:1,
  });

  const plans = plansData?.data?.data || [];
  const pagination = plansData?.data;
  useEffect(()=>{if(!pagination || isFetching || plansError)return;const last=Math.max(1,pagination.totalPages);if(page>last)update("page",String(last),true);},[pagination,isFetching,plansError,page]);

  const { data: usersData, isError: usersError, refetch: retryUsers } = useQuery({
    queryKey: ["users", "succession", user?.empcloudOrgId],
    queryFn: async () => {
      const result = await apiGet<{ id: number; full_name: string; email: string }[]>("/users");
      if (!result.success || !Array.isArray(result.data)) throw new Error("Employees unavailable");
      return result;
    },
    enabled: showCreate,
  });

  const createMutation = useMutation({
    mutationFn: async (body: any) => {const result=await apiPost("/succession-plans", body);if(!result.success)throw new Error("Creation failed");return result;},
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["succession-plans"] });
      setShowCreate(false);
      setPage(1);
      setForm({ position_title: "", department: "", criticality: "medium", current_holder_id: "" });
      toast.success("Succession plan created");
    },
    onError: (err: any) => toast.error(err.response?.data?.error?.message || "Failed to create succession plan"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {const result=await apiDelete(`/succession-plans/${id}`);if(!result.success)throw new Error("Deletion failed");return result;},
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["succession-plans"] });
      toast.success("Plan deleted");
    },
    onError: (err: any) => toast.error(err.response?.data?.error?.message || "Failed to delete plan"),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      position_title: form.position_title.trim(),
      department: form.department.trim() || undefined,
      criticality: form.criticality,
      current_holder_id: form.current_holder_id ? Number(form.current_holder_id) : undefined,
    });
  };

  return (
    <div className="succession-workspace">
      <header className="su-heading"><span className="su-heading-icon" aria-hidden="true"><Shield size={25}/></span><div><h1>{t("succession.title")}</h1><p>{t("succession.subtitle")}</p></div><button className="su-primary" onClick={()=>{createMutation.reset();setShowCreate(true);}}><Plus size={16} aria-hidden="true"/>{t("succession.newPlan")}</button></header>
      {/* Create Form Modal */}
      {showCreate && (
        <dialog ref={dialog} className="su-dialog" aria-labelledby="su-create-title" onCancel={event=>{if(createMutation.isPending)event.preventDefault();else setShowCreate(false);}}>
          <div className="su-dialog-inner">
            <div className="flex items-center justify-between mb-4">
              <h2 id="su-create-title" className="text-lg font-semibold text-gray-900">{t("succession.createTitle")}</h2>
              <button
                disabled={createMutation.isPending}
                aria-label="Close create plan"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label htmlFor="plan-position" className="block text-sm font-medium text-gray-700 mb-1">
                  {t("succession.positionTitle")} *
                </label>
                <input id="plan-position"
                  type="text"
                  value={form.position_title}
                  onChange={(e) => setForm({ ...form, position_title: e.target.value })}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  placeholder={t("succession.positionPlaceholder")}
                />
              </div>

              <div>
                <label htmlFor="plan-department" className="block text-sm font-medium text-gray-700 mb-1">
                  {t("succession.department")}
                </label>
                <input id="plan-department"
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  placeholder={t("succession.departmentPlaceholder")}
                />
              </div>

              <div>
                <label htmlFor="plan-holder" className="block text-sm font-medium text-gray-700 mb-1">
                  Current holder
                </label>
                <select id="plan-holder"
                  value={form.current_holder_id}
                  onChange={(e) => setForm({ ...form, current_holder_id: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  <option value="">Select an employee (optional)</option>
                  {(usersData?.data ?? []).map((user) => (
                    <option key={user.id} value={user.id}>{user.full_name} ({user.email})</option>
                  ))}
                </select>
                {usersError && <p className="su-error" role="alert">Could not load employees. <button type="button" onClick={()=>void retryUsers()}>Try again</button></p>}
              </div>

              <div>
                <label htmlFor="plan-criticality" className="block text-sm font-medium text-gray-700 mb-1">
                  {t("succession.criticalityLabel")}
                </label>
                <select id="plan-criticality"
                  value={form.criticality}
                  onChange={(e) => setForm({ ...form, criticality: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  <option value="low">{t("succession.criticality.low")}</option>
                  <option value="medium">{t("succession.criticality.medium")}</option>
                  <option value="high">{t("succession.criticality.high")}</option>
                  <option value="critical">{t("succession.criticality.critical")}</option>
                </select>
              </div>

              {createMutation.isError && <p className="su-error" role="alert">Unable to create this plan. Your inputs are kept; please try again.</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={createMutation.isPending}
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  {t("succession.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || !form.position_title.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("succession.createPlan")}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}

      <section className="su-panel" aria-labelledby="su-list-title"><div className="su-toolbar"><form role="search" onSubmit={event=>{event.preventDefault();update("search",input.trim());}}><label htmlFor="plan-search">Search plans</label><div className="su-search"><Search size={17} aria-hidden="true"/><input id="plan-search" name="search" type="search" autoComplete="off" placeholder="Search by position..." value={input} onChange={event=>setInput(event.target.value)}/><button>Search</button></div></form><label>Criticality<select value={criticality} onChange={event=>update("criticality",event.target.value)} aria-label="Criticality"><option value="">{t("succession.allCriticality")}</option>{Object.keys(CRITICALITY_COLORS).map(value=><option key={value} value={value}>{t(`succession.criticality.${value}`)}</option>)}</select></label><label>Status<select value={status} onChange={event=>update("status",event.target.value)} aria-label="Status"><option value="">{t("succession.allStatuses")}</option>{Object.keys(STATUS_COLORS).map(value=><option key={value} value={value}>{t(`succession.status.${value}`)}</option>)}</select></label></div><div className="su-list-heading"><h2 id="su-list-title">Succession plans</h2><span role="status">{isLoading?"Loading...":!plansError&&`${pagination?.total||0} ${pagination?.total===1?"plan":"plans"}`}</span></div>
      {deleteMutation.isError&&<p className="su-error su-list-error" role="alert">Unable to delete this plan. Please try again.</p>}
      {isLoading ? (
        <div className="su-state" role="status" aria-label="Loading plans">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        </div>
      ) : plansError ? (
        <div className="su-state" role="alert">
          Could not load succession plans. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
        </div>
      ) : plans.length === 0 ? (
        <div className="su-state">
          <span className="su-state-icon" aria-hidden="true"><Shield size={28}/></span>
          <h3>{search||criticality||status?"No matching plans":t("succession.emptyTitle")}</h3>
          <p>{search||criticality||status?"Try another search or clear your filters.":t("succession.emptyDescription")}</p>{(search||criticality||status)&&<button onClick={()=>{setInput("");setParams({});}}>Clear filters</button>}
        </div>
      ) : (
        <div className="su-list">
          {plans.map((plan) => (
            <div key={plan.id} className="su-plan">
            <Link
              to={`/succession/${plan.id}`}
              className="su-plan-link"
            >
              <div className="flex-1 min-w-0">
                <div className="su-plan-heading">
                  <h3 className="text-base font-semibold text-gray-900">
                    {plan.position_title}
                  </h3>
                  <StatusBadge colorClass={CRITICALITY_COLORS[plan.criticality] || CRITICALITY_COLORS.medium}>
                    {t(`succession.criticality.${plan.criticality}`)}
                  </StatusBadge>
                  <StatusBadge colorClass={STATUS_COLORS[plan.status] || STATUS_COLORS.identified}>
                    {t(`succession.status.${plan.status}`)}
                  </StatusBadge>
                </div>
                <div className="mt-1 flex items-center gap-4 text-sm text-gray-500">
                  {plan.department && <span>{plan.department}</span>}
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {t("succession.candidateCount", { count: plan.candidate_count })}
                  </span>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-gray-400" />
            </Link>
            {(role === "super_admin" || role === "org_admin" || role === "hr_admin") && (
              <button type="button" className="su-delete"
                aria-label={`Delete ${plan.position_title}`} disabled={deleteMutation.isPending}
                onClick={async () => {
                  if (await confirm({ title: "Delete succession plan?", message: `Delete ${plan.position_title} and all its candidates?`, confirmLabel: "Delete", variant: "danger" })) deleteMutation.mutate(plan.id);
                }}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination && (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
        />
      )}
      </section>
    </div>
  );
}
