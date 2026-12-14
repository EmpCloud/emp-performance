import { localizedError, tr, useModuleLocale, formatNumber } from "@/lib/module-translations";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Grid3X3, X, Users, Plus, Trash2, Pencil } from "lucide-react";
import toast from "react-hot-toast";
import { useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/lib/auth-store";
import "./nine-box.css";
import { apiGet, apiPost, apiDelete } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialog";
import type { NineBoxPosition } from "@emp-performance/shared";

interface OrgUser {
  id: number;
  full_name: string;
}

interface PotentialAssessment {
  id: string;
  employee_id: number;
  potential_rating: number;
  notes: string | null;
  employee_name?: string;
}

interface NineBoxEmployee {
  id: number;
  name: string;
  department: string | null;
  rating: number;
  potential: number;
}

interface NineBoxCell {
  employees: NineBoxEmployee[];
  count: number;
}

interface NineBoxData {
  boxes: Record<NineBoxPosition, NineBoxCell>;
  totalEmployees: number;
}

interface ReviewCycle {
  id: string;
  name: string;
  status: string;
}

// Grid layout: rows = potential (high to low top-to-bottom), cols = performance (low to high left-to-right)
const GRID_LAYOUT: { row: number; col: number; name: NineBoxPosition; color: string; bgColor: string }[] = [
  // Row 0: High Potential
  { row: 0, col: 0, name: "Inconsistent", color: "border-amber-400", bgColor: "bg-amber-50 hover:bg-amber-100" },
  { row: 0, col: 1, name: "High Potential", color: "border-blue-400", bgColor: "bg-blue-50 hover:bg-blue-100" },
  { row: 0, col: 2, name: "Star", color: "border-green-500", bgColor: "bg-green-50 hover:bg-green-100" },
  // Row 1: Medium Potential
  { row: 1, col: 0, name: "Improvement Needed", color: "border-orange-400", bgColor: "bg-orange-50 hover:bg-orange-100" },
  { row: 1, col: 1, name: "Core Player", color: "border-yellow-400", bgColor: "bg-yellow-50 hover:bg-yellow-100" },
  { row: 1, col: 2, name: "High Performer", color: "border-green-400", bgColor: "bg-green-50 hover:bg-green-100" },
  // Row 2: Low Potential
  { row: 2, col: 0, name: "Action Required", color: "border-red-500", bgColor: "bg-red-50 hover:bg-red-100" },
  { row: 2, col: 1, name: "Average", color: "border-orange-300", bgColor: "bg-orange-50 hover:bg-orange-100" },
  { row: 2, col: 2, name: "Solid Performer", color: "border-yellow-400", bgColor: "bg-yellow-50 hover:bg-yellow-100" },
];

const POTENTIAL_LABELS = ["High Potential", "Medium Potential", "Low Potential"];
const PERFORMANCE_LABELS = ["Low Performance", "Medium Performance", "High Performance"];

export function NineBoxPage() {
  useModuleLocale();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const user = useAuthStore(state => state.user);
  const scope = [user?.empcloudOrgId, user?.empcloudUserId];
  const [params, setParams] = useSearchParams();
  const selectedCycleId = params.get("cycleId") || "";
  const boxValue = params.get("box");
  const selectedBox = GRID_LAYOUT.some(cell => cell.name === boxValue) ? boxValue as NineBoxPosition : null;
  const setSelectedCycleId = (value: string) => { const next = new URLSearchParams(window.location.search); value ? next.set("cycleId", value) : next.delete("cycleId"); next.delete("box"); setParams(next); };
  const setSelectedBox = (value: NineBoxPosition | null) => { const next = new URLSearchParams(window.location.search); value ? next.set("box", value) : next.delete("box"); setParams(next); };

  // A5: potential-assessment form state
  const [formEmployeeId, setFormEmployeeId] = useState<string>("");
  const [formRating, setFormRating] = useState<number>(3);
  const [formNotes, setFormNotes] = useState<string>("");

  const cyclesQuery = useQuery({
    queryKey: ["review-cycles-list", "nine-box", ...scope],
    queryFn: async () => {
      const all: ReviewCycle[] = []; let page = 1;
      while (true) {
        const result = await apiGet<{ data: ReviewCycle[]; totalPages?: number }>("/review-cycles", { page, perPage: 100 });
        if (!result.success || !result.data) throw new Error("Cycles unavailable");
        all.push(...result.data.data);
        if (page >= (result.data.totalPages ?? 1) || !result.data.data.length) break;
        page++;
      }
      return all;
    }, retry: 1,
  });

  const cycles = cyclesQuery.data || [];

  // Wait for the user to pick a cycle — auto-selecting the most recent
  // one was misleading, since the page presented data without the user
  // realising it (#23).
  const activeCycleId = selectedCycleId;

  const nineBoxQuery = useQuery({
    queryKey: ["nine-box", ...scope, activeCycleId],
    queryFn: async () => { const result = await apiGet<NineBoxData>("/analytics/nine-box", { cycleId: activeCycleId }); if (!result.success || !result.data) throw new Error("Grid unavailable"); return result; },
    retry: 1,
    enabled: !!activeCycleId,
  });

  const boxes = nineBoxQuery.data?.data?.boxes;
  const totalEmployees = nineBoxQuery.data?.data?.totalEmployees ?? 0;

  const selectedBoxData = selectedBox && boxes ? boxes[selectedBox] : null;

  useEffect(() => { setFormEmployeeId(""); setFormRating(3); setFormNotes(""); }, [activeCycleId]);

  // A5: org users for the employee picker
  const usersQuery = useQuery({
    queryKey: ["org-users-picker", ...scope],
    queryFn: async () => { const result = await apiGet<OrgUser[]>("/users", { limit: 500 }); if (!result.success || !result.data) throw new Error("Employees unavailable"); return result; },
    retry: 1,
    enabled: !!activeCycleId,
  });
  const orgUsers = usersQuery.data?.data || [];

  // A5: existing potential assessments for the cycle
  const assessmentsQuery = useQuery({
    queryKey: ["potential-assessments", ...scope, activeCycleId],
    queryFn: async () => { const result = await apiGet<PotentialAssessment[]>("/analytics/potential-assessments", { cycleId: activeCycleId }); if (!result.success || !result.data) throw new Error("Assessments unavailable"); return result; },
    retry: 1,
    enabled: !!activeCycleId,
  });
  const assessments = assessmentsQuery.data?.data || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["potential-assessments"] });
    queryClient.invalidateQueries({ queryKey: ["nine-box"] });
  };

  const saveMutation = useMutation({
    mutationFn: async (body: { cycle_id: string; employee_id: number; potential_rating: number; notes?: string }) => { const result = await apiPost("/analytics/potential-assessments", body); if (!result.success) throw new Error("Save failed"); return result; },
    onSuccess: () => {
      toast.success(tr("Potential assessment saved"));
      setFormEmployeeId("");
      setFormRating(3);
      setFormNotes("");
      invalidate();
    },
    onError: (err: any) =>
      toast.error(localizedError(err.response?.data?.error?.message, tr("Failed to save assessment"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { const result = await apiDelete(`/analytics/potential-assessments/${id}`); if (!result.success) throw new Error("Delete failed"); return result; },
    onSuccess: () => {
      toast.success(tr("Assessment removed"));
      invalidate();
    },
    onError: (err: any) =>
      toast.error(localizedError(err.response?.data?.error?.message, tr("Failed to remove assessment"))),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmployeeId) {
      toast.error(tr("Select an employee"));
      return;
    }
    saveMutation.mutate({
      cycle_id: activeCycleId,
      employee_id: Number(formEmployeeId),
      potential_rating: formRating,
      notes: formNotes.trim() || undefined,
    });
  };

  const startEdit = (a: PotentialAssessment) => {
    setFormEmployeeId(String(a.employee_id));
    setFormRating(a.potential_rating);
    setFormNotes(a.notes || "");
    saveMutation.reset();
    document.getElementById("potential-employee")?.focus();
  };

  return (
    <div className="nine-box-workspace">
      <header className="nb-heading"><span className="nb-heading-icon" aria-hidden="true"><Grid3X3 size={25}/></span><div><h1>{tr("9-Box Grid")}</h1><p>{tr("Explore performance and potential across your organization.")}</p></div></header>
      <section className="nb-selector-panel" aria-label={tr("Review cycle selection")}><div className="nb-cycle"><label htmlFor="nine-box-cycle">{tr("Review cycle")}</label><select id="nine-box-cycle" name="cycleId" aria-label={tr("Review cycle")} value={activeCycleId} disabled={cyclesQuery.isLoading || cyclesQuery.isError || !cycles.length || saveMutation.isPending || deleteMutation.isPending} onChange={event => { setSelectedCycleId(event.target.value); setFormEmployeeId(""); setFormRating(3); setFormNotes(""); saveMutation.reset(); deleteMutation.reset(); }}><option value="">{cyclesQuery.isLoading ? tr("Loading review cycles…") : cycles.length ? tr("Select a review cycle") : tr("No review cycles available")}</option>{activeCycleId && !cycles.some(cycle => cycle.id === activeCycleId) && <option value={activeCycleId}>{tr("Selected cycle")}</option>}{cycles.map(cycle => <option key={cycle.id} value={cycle.id}>{cycle.name}</option>)}</select></div><p>{tr("Employees appear when both a finalized performance rating and a potential assessment are available for the cycle.")}</p></section>
      {cyclesQuery.isError ? (
        <QueryError message={tr("Unable to load review cycles.")} onRetry={() => void cyclesQuery.refetch()} />
      ) : !activeCycleId ? (
        <div className="nb-state nb-panel">
          <span className="nb-state-icon" aria-hidden="true"><Grid3X3 size={28}/></span>
          <h2>{cyclesQuery.isLoading ? tr("Loading review cycles…") : cycles.length ? tr("Select a review cycle") : tr("No review cycles available")}</h2>
          <p>{cycles.length ? tr("Choose a cycle above to explore the talent matrix and its assessments.") : tr("Review cycles will appear here when they are created.")}</p>
        </div>
      ) : nineBoxQuery.isLoading ? (
        <div className="nb-state nb-panel" role="status" aria-label={tr("Loading talent matrix")}>
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        </div>
      ) : nineBoxQuery.isError ? (
        <QueryError message={tr("Unable to load the 9-box grid.")} onRetry={() => void nineBoxQuery.refetch()} />
      ) : (
        <div className="nb-content">
          <section className={`nb-panel nb-matrix-panel${totalEmployees === 0 ? " nb-matrix-empty" : ""}`} aria-labelledby="nb-matrix-title"><header className="nb-panel-heading"><div><h2 id="nb-matrix-title">{tr("Talent matrix")}</h2><p>{totalEmployees === 0 ? tr("No employees mapped for this cycle. Add potential assessments to get started.") : tr("Select a box to view its employees.")}</p></div><div className="nb-matrix-summary"><span role="status">{formatNumber(totalEmployees)} {totalEmployees === 1 ? tr("employee mapped") : tr("employees mapped")}</span>{totalEmployees === 0 && <a href="#potential-assessment-form" className="nb-assess-link" onClick={event => { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); document.getElementById("potential-employee")?.focus(); }}>{tr("Assess potential")}</a>}</div></header>
          <p className="nb-scroll-hint">{tr("Scroll horizontally to explore all nine boxes.")}</p><div className="nb-matrix-scroll" tabIndex={0} role="region" aria-label={tr("Performance and potential matrix")}><div className="nb-matrix flex items-stretch gap-3">
            {/* Y-axis: vertical "Potential" title + per-row labels */}
            <div className="flex shrink-0 items-stretch gap-2">
              <div className="flex items-center">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-600 [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">{tr("Potential ↑")}</span>
              </div>
              <div className="flex w-14 sm:w-24 flex-col">
                {POTENTIAL_LABELS.map((label) => (
                  <div
                    key={tr(label)}
                    className="flex flex-1 items-center justify-end pr-2 text-right"
                  >
                    <span className="text-xs font-medium text-gray-500 leading-tight">
                      {tr(label)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              {/* The 3x3 grid */}
              <div className="grid grid-cols-3 gap-2">
                {GRID_LAYOUT.map((cell) => {
                  const boxData = boxes?.[cell.name];
                  const count = boxData?.count ?? 0;
                  const isSelected = selectedBox === cell.name;

                  return (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      key={cell.name}
                      onClick={() => setSelectedBox(isSelected ? null : cell.name)}
                      data-tone={cell.col === 2 ? "green" : cell.row === 2 && cell.col === 0 ? "rose" : cell.col === 1 ? "blue" : "amber"}
                      aria-label={`${tr(cell.name)}: ${formatNumber(count)} ${count === 1 ? tr("employee") : tr("employees")}`}
                      className={`
                        nine-box-cell relative rounded-xl border-2 p-2 sm:p-4 text-left transition-colors min-h-[140px] overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500
                        ${cell.bgColor} ${cell.color}
                        ${isSelected ? "ring-2 ring-brand-500 ring-offset-2 shadow-lg" : "shadow-sm"}
                      `}
                    >
                      <div className="text-sm font-semibold text-gray-800 break-words">{tr(cell.name)}</div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <Users className="h-4 w-4 text-gray-500 shrink-0" />
                        <span className="text-2xl font-bold text-gray-900">{formatNumber(count)}</span>
                      </div>
                      {count > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1 overflow-hidden max-h-[52px]">
                          {boxData!.employees.slice(0, 3).map((emp) => (
                            <span
                              key={emp.id}
                              className="inline-block rounded-full bg-white/70 dark:bg-gray-900/70 px-2 py-0.5 text-xs text-gray-600 border border-gray-200 truncate max-w-full"
                            >
                              {emp.name}
                            </span>
                          ))}
                          {count > 3 && (
                            <span className="inline-block rounded-full bg-white/70 dark:bg-gray-900/70 px-2 py-0.5 text-xs text-gray-500 border border-gray-200">
                              {tr("+{{count, number}} more", {count: count - 3})}</span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* X-axis labels */}
              <div className="grid grid-cols-3 gap-2 mt-2">
                {PERFORMANCE_LABELS.map((label) => (
                  <div key={label} className="text-center">
                    <span className="text-xs font-medium text-gray-500">{tr(label)}</span>
                  </div>
                ))}
              </div>
              <div className="text-center mt-1">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{tr("Performance →")}</span>
              </div>
            </div>
          </div>

          </div></section>

          {/* Selected Box Detail Panel */}
          {selectedBox && selectedBoxData && (
            <div className="nb-panel nb-details">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{tr(selectedBox)}</h3>
                  <p className="text-sm text-gray-500">
                    {tr(selectedBoxData.count === 1 ? "{{count, number}} employee" : "{{count, number}} employees", {count: selectedBoxData.count})}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedBox(null)}
                  aria-label={tr("Close box details")}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {selectedBoxData.employees.length === 0 ? (
                <div className="px-6 py-8 text-center text-sm text-gray-400">{tr("No employees in this box.")}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-xs font-medium uppercase text-gray-500">
                        <th className="px-6 py-3">{tr("Employee")}</th>
                        <th className="px-6 py-3">{tr("Department")}</th>
                        <th className="px-6 py-3">{tr("Performance")}</th>
                        <th className="px-6 py-3">{tr("Potential")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBoxData.employees.map((emp) => (
                        <tr key={emp.id} className="border-b border-gray-50 hover:bg-gray-50">
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 text-xs font-semibold">
                                {emp.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                              </div>
                              <span className="text-sm font-medium text-gray-900">{emp.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-600">{emp.department || "N/A"}</td>
                          <td className="px-6 py-3">
                            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                              {formatNumber(Number(emp.rating), {minimumFractionDigits:1, maximumFractionDigits:1})}
                            </span>
                          </td>
                          <td className="px-6 py-3">
                            <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
                              {formatNumber(Number(emp.potential), {minimumFractionDigits:1, maximumFractionDigits:1})}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* A5: Potential Assessment form + list */}
          <div className="nb-assessment-layout grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="nb-panel nb-assessment-panel">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                <Plus className="h-5 w-5 text-brand-600" />{tr("Assess Potential")}</h3>
              <p className="mt-1 text-sm text-gray-500">{tr("Rate an employee's potential (1–5) for this cycle. Saving an existing employee updates their rating.")}</p>
              <form id="potential-assessment-form" onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="potential-employee" className="block text-sm font-medium text-gray-700">{tr("Employee")}</label>
                  <select
                    id="potential-employee"
                    disabled={usersQuery.isLoading || usersQuery.isError}
                    value={formEmployeeId}
                    onChange={(e) => setFormEmployeeId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="">{usersQuery.isLoading ? tr("Loading employees…") : tr("Select employee…")}</option>
                    {orgUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                  {usersQuery.isError && (
                    <QueryError message={tr("Unable to load employees.")} onRetry={() => void usersQuery.refetch()} />
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">{tr("Potential Rating:")}{" "}<span className="font-bold text-brand-600">{formRating}</span>
                  </label>
                  <div className="mt-2 flex gap-2">
                    {[1, 2, 3, 4, 5].map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-label={tr("Potential rating {{value0}}", {value0: r})}
                        aria-pressed={formRating === r}
                        onClick={() => setFormRating(r)}
                        className={`flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold transition-colors ${
                          formRating === r
                            ? "border-brand-500 bg-brand-50 text-brand-700"
                            : "border-gray-300 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="potential-notes" className="block text-sm font-medium text-gray-700">{tr("Notes (optional)")}</label>
                  <textarea
                    id="potential-notes"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                    placeholder={tr("Rationale for the potential rating...")}
                  />
                </div>
                {saveMutation.isError && <p className="nb-action-error" role="alert">{tr("Unable to save this assessment. Your inputs are kept; please try again.")}</p>}
                <button
                  type="submit"
                  disabled={saveMutation.isPending || usersQuery.isLoading || usersQuery.isError || !formEmployeeId}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}{tr("Save Assessment")}</button>
              </form>
            </div>

            <div className="nb-panel nb-assessment-panel">
              <h3 className="text-lg font-semibold text-gray-900">{tr("Assessments (")}{assessments.length})
              </h3>
              {deleteMutation.isError && <p className="nb-action-error" role="alert">{tr("Unable to remove this assessment. Please try again.")}</p>}
              {assessmentsQuery.isLoading ? (
                <p className="mt-4 text-sm text-gray-500" role="status">{tr("Loading potential assessments…")}</p>
              ) : assessmentsQuery.isError ? (
                <QueryError message={tr("Unable to load potential assessments.")} onRetry={() => void assessmentsQuery.refetch()} />
              ) : assessments.length === 0 ? (
                <p className="mt-4 text-sm text-gray-500">{tr("No potential assessments yet for this cycle.")}</p>
              ) : (
                <ul className="mt-4 divide-y divide-gray-100">
                  {assessments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {a.employee_name || tr("Employee {{value0}}", {value0: a.employee_id})}
                        </p>
                        {a.notes && <p className="truncate text-xs text-gray-500">{a.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
                          {a.potential_rating}/5
                        </span>
                        <button
                          disabled={saveMutation.isPending || deleteMutation.isPending}
                          aria-label={tr("Edit assessment for {{value0}}", {value0: a.employee_name || `employee ${a.employee_id}`})}
                          onClick={() => startEdit(a)}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                          title={tr("Edit")}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          disabled={deleteMutation.isPending || saveMutation.isPending}
                          aria-label={tr("Delete assessment for {{value0}}", {value0: a.employee_name || `employee ${a.employee_id}`})}
                          onClick={async () => {
                            if (
                              await confirm({
                                title: tr("Remove assessment?"),
                                message: tr("Remove this potential assessment?"),
                                confirmLabel: tr("Remove"),
                                variant: "danger",
                              })
                            ) {
                              deleteMutation.mutate(a.id);
                            }
                          }}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          title={tr("Delete")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  useModuleLocale();
  return (
    <div className="nb-query-error" role="alert">
      <p>{message}</p>
      <button type="button" onClick={onRetry} className="mt-2 rounded px-3 py-2 font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600">{tr("Retry")}</button>
    </div>
  );
}
