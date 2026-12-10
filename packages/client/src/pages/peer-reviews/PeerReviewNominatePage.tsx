import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiGet, apiPost } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import { cn, formatDate, getInitials } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

interface ReviewCycle {
  id: string;
  name: string;
  status: string;
}

interface OrgUser {
  id: number;
  full_name: string;
  email: string;
  designation?: string | null;
  emp_code?: string | null;
}

interface Nomination {
  id: string;
  cycle_id: string;
  employee_id: number;
  nominee_id: number;
  status: string;
  created_at: string;
}

interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

const STATUS_BADGE: Record<string, { className: string; icon: typeof Check }> = {
  pending: {
    className: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    icon: Clock,
  },
  approved: {
    className: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
    icon: Check,
  },
  declined: {
    className: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    icon: X,
  },
};

export function PeerReviewNominatePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  const [cycleId, setCycleId] = useState("");
  const [nomineeId, setNomineeId] = useState("");
  const [selectedPeer, setSelectedPeer] = useState<OrgUser | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ cycle?: string; peer?: string }>({});

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(userSearch.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [userSearch]);

  const {
    data: cyclesData,
    isLoading: cyclesLoading,
    isError: cyclesError,
  } = useQuery({
    queryKey: ["review-cycles", "for-nominate"],
    queryFn: () => apiGet<Paginated<ReviewCycle>>("/review-cycles", { page: 1, perPage: 100 }),
  });

  // The API accepts new nominations only while a cycle is editable.
  const cycles = useMemo(
    () =>
      (cyclesData?.data?.data ?? []).filter((cycle) =>
        ["draft", "active"].includes(cycle.status),
      ),
    [cyclesData],
  );
  const selectedCycle = cycles.find((cycle) => cycle.id === cycleId);

  const {
    data: directoryData,
    isLoading: directoryLoading,
    isError: directoryError,
  } = useQuery({
    queryKey: ["users", "nomination-directory"],
    queryFn: () => apiGet<OrgUser[]>("/users", { limit: 500 }),
  });

  const {
    data: searchData,
    isFetching: searchLoading,
    isError: searchError,
  } = useQuery({
    queryKey: ["users", "nomination-search", debouncedSearch],
    enabled: debouncedSearch.length >= 2,
    queryFn: () => apiGet<OrgUser[]>("/users", { q: debouncedSearch, limit: 100 }),
    placeholderData: (previousData) => previousData,
  });

  const {
    data: nominationsData,
    isLoading: nomLoading,
    isError: nomError,
  } = useQuery({
    queryKey: ["peer-nominations", "mine", cycleId],
    enabled: !!cycleId && !!currentUser?.empcloudUserId,
    queryFn: () =>
      apiGet<Paginated<Nomination>>("/peer-reviews/nominations", {
        cycleId,
        employeeId: currentUser?.empcloudUserId,
        perPage: 50,
      }),
  });
  const nominations = nominationsData?.data?.data ?? [];

  const nominatedPeerIds = useMemo(
    () =>
      new Set(
        nominations
          .filter((nomination) => nomination.status !== "declined")
          .map((nomination) => nomination.nominee_id),
      ),
    [nominations],
  );

  const directoryUsers = directoryData?.data ?? [];
  const remoteSearchUsers = searchData?.data ?? [];
  const visibleUsers = useMemo(() => {
    const normalizedSearch = userSearch.trim().toLowerCase();
    const source = debouncedSearch.length >= 2 ? remoteSearchUsers : directoryUsers;

    return source
      .filter((user) => user.id !== currentUser?.empcloudUserId)
      .filter((user) => !nominatedPeerIds.has(user.id))
      .filter((user) => {
        if (!normalizedSearch || debouncedSearch.length >= 2) return true;
        return [user.full_name, user.email, user.designation, user.emp_code]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedSearch));
      })
      .slice(0, 20);
  }, [
    currentUser?.empcloudUserId,
    debouncedSearch,
    directoryUsers,
    nominatedPeerIds,
    remoteSearchUsers,
    userSearch,
  ]);

  const userById = useMemo(() => {
    const users = new Map<number, OrgUser>();
    [...directoryUsers, ...remoteSearchUsers, ...(selectedPeer ? [selectedPeer] : [])].forEach(
      (user) => users.set(user.id, user),
    );
    return users;
  }, [directoryUsers, remoteSearchUsers, selectedPeer]);

  const nominateMutation = useMutation({
    mutationFn: (body: { cycle_id: string; employee_id: number; nominee_id: number }) =>
      apiPost("/peer-reviews/nominate", body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["peer-nominations"] });
      toast.success(t("peerReviewNominate.nominateSuccess"));
      setNomineeId("");
      setSelectedPeer(null);
      setUserSearch("");
    },
    onError: (err: any) =>
      toast.error(err.response?.data?.error?.message || t("peerReviewNominate.nominateError")),
  });

  function cycleStatusLabel(status: string) {
    if (status === "active") return t("reviewCycleList.statusActive");
    return t("reviewCycleList.statusDraft");
  }

  function nominationStatusLabel(status: string) {
    if (status === "approved") return t("peerReviewQueue.statusApproved");
    if (status === "declined") return t("peerReviewQueue.statusDeclined");
    return t("peerReviewQueue.statusPending");
  }

  function selectCycle(nextCycleId: string) {
    setCycleId(nextCycleId);
    setNomineeId("");
    setSelectedPeer(null);
    setUserSearch("");
    setFieldErrors((current) => ({ ...current, cycle: undefined, peer: undefined }));
  }

  function selectPeer(peer: OrgUser) {
    setNomineeId(String(peer.id));
    setSelectedPeer(peer);
    setFieldErrors((current) => ({ ...current, peer: undefined }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: { cycle?: string; peer?: string } = {};
    if (!cycleId) errors.cycle = t("peerReviewNominate.selectCycleError");
    if (!nomineeId) errors.peer = t("peerReviewNominate.selectPeerError");
    setFieldErrors(errors);
    if (errors.cycle || errors.peer) return;
    if (!currentUser?.empcloudUserId) {
      toast.error(t("peerReviewNominate.nominateError"));
      return;
    }

    nominateMutation.mutate({
      cycle_id: cycleId,
      employee_id: currentUser.empcloudUserId,
      nominee_id: Number(nomineeId),
    });
  }

  const peopleLoading = directoryLoading || searchLoading;
  const peopleError = directoryError || searchError;
  const canSubmit = Boolean(cycleId && nomineeId && !nominateMutation.isPending);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-5 shadow-sm sm:p-6 dark:border-brand-900/40 dark:from-brand-950/30 dark:via-gray-900 dark:to-gray-900">
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-brand-100/60 blur-3xl dark:bg-brand-800/20" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-200 dark:shadow-none">
              <UserPlus className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-gray-950 sm:text-3xl dark:text-white">
                {t("peerReviewNominate.title")}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-600 dark:text-gray-300">
                {t("peerReviewNominate.subtitle")}
              </p>
            </div>
          </div>

          <ol className="grid shrink-0 grid-cols-3 gap-2" aria-label={t("peerReviewNominate.title")}>
            {[
              { number: "1", label: t("peerReviewNominate.reviewCycleLabel") },
              { number: "2", label: t("peerReviewNominate.peerReviewerLabel") },
              { number: "3", label: t("peerReviewNominate.myNominations") },
            ].map((step) => (
              <li
                key={step.number}
                className="flex min-w-0 items-center gap-2 rounded-xl border border-white/80 bg-white/80 px-3 py-2 shadow-sm backdrop-blur dark:border-gray-700 dark:bg-gray-800/80"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900/50 dark:text-brand-200">
                  {step.number}
                </span>
                <span className="hidden max-w-28 truncate text-xs font-medium text-gray-700 sm:block dark:text-gray-200">
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900"
        >
          <section className="p-5 sm:p-6" aria-labelledby="cycle-section-title">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                1
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="cycle-section-title" className="font-semibold text-gray-950 dark:text-white">
                  {t("peerReviewNominate.reviewCycleLabel")}
                </h2>
                <div className="relative mt-3">
                  <CalendarDays
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                    aria-hidden="true"
                  />
                  <select
                    id="review-cycle"
                    value={cycleId}
                    onChange={(event) => selectCycle(event.target.value)}
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.cycle)}
                    aria-describedby={fieldErrors.cycle ? "cycle-error" : undefined}
                    disabled={cyclesLoading}
                    className={cn(
                      "block min-h-11 w-full appearance-none rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-gray-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-gray-50 dark:bg-gray-900 dark:text-white dark:focus:ring-brand-900/40",
                      fieldErrors.cycle ? "border-red-400" : "border-gray-300 dark:border-gray-600",
                    )}
                  >
                    <option value="">
                      {cyclesLoading
                        ? t("common.loading")
                        : t("peerReviewNominate.selectCyclePlaceholder")}
                    </option>
                    {cycles.map((cycle) => (
                      <option key={cycle.id} value={cycle.id}>
                        {cycle.name} · {cycleStatusLabel(cycle.status)}
                      </option>
                    ))}
                  </select>
                </div>
                {fieldErrors.cycle && (
                  <p id="cycle-error" role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.cycle}
                  </p>
                )}
                {cyclesError && (
                  <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                    {t("peerReviewNominate.selectCycleError")}
                  </p>
                )}
                {!cyclesLoading && !cyclesError && cycles.length === 0 && (
                  <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{t("common.noData")}</p>
                )}
              </div>
            </div>
          </section>

          <div className="border-t border-gray-100 dark:border-gray-800" />

          <fieldset className="p-5 sm:p-6">
            <legend className="sr-only">{t("peerReviewNominate.peerReviewerLabel")}</legend>
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                2
              </span>
              <div className="min-w-0 flex-1">
                <label id="peer-section-title" htmlFor="peer-search" className="font-semibold text-gray-950 dark:text-white">
                  {t("peerReviewNominate.findColleagueLabel")}
                  <span className="ml-1 text-red-500" aria-hidden="true">*</span>
                </label>
                <div className="relative mt-3">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                    aria-hidden="true"
                  />
                  <input
                    id="peer-search"
                    type="search"
                    value={userSearch}
                    onChange={(event) => setUserSearch(event.target.value)}
                    disabled={!cycleId}
                    placeholder={t("peerReviewNominate.searchPlaceholder")}
                    autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.peer)}
                    aria-describedby={fieldErrors.peer ? "peer-error" : "candidate-results"}
                    className={cn(
                      "block min-h-11 w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 dark:bg-gray-900 dark:text-white dark:focus:ring-brand-900/40",
                      fieldErrors.peer ? "border-red-400" : "border-gray-300 dark:border-gray-600",
                    )}
                  />
                  {peopleLoading && cycleId && (
                    <Loader2
                      className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-brand-600"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {!cycleId ? (
                  <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-7 text-center dark:border-gray-700 dark:bg-gray-800/40">
                    <CalendarDays className="mx-auto h-6 w-6 text-gray-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                      {t("peerReviewNominate.selectCycleError")}
                    </p>
                  </div>
                ) : peopleError ? (
                  <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    {t("peerReviewNominate.nominateError")}
                  </div>
                ) : (
                  <div className="mt-4">
                    <p id="candidate-results" aria-live="polite" className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {t("peerReviewNominate.peerReviewerLabel")} · {visibleUsers.length}
                    </p>
                    {peopleLoading && visibleUsers.length === 0 ? (
                      <div className="flex min-h-32 items-center justify-center" role="status">
                        <Loader2 className="h-6 w-6 animate-spin text-brand-600" aria-hidden="true" />
                        <span className="sr-only">{t("common.loading")}</span>
                      </div>
                    ) : visibleUsers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800/40 dark:text-gray-400">
                        <Users className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
                        {t("common.noData")}
                      </div>
                    ) : (
                      <div className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                        {visibleUsers.map((peer) => {
                          const isSelected = nomineeId === String(peer.id);
                          return (
                            <button
                              key={peer.id}
                              type="button"
                              onClick={() => selectPeer(peer)}
                              aria-pressed={isSelected}
                              className={cn(
                                "group flex min-h-16 w-full items-center gap-3 rounded-xl border p-3 text-left outline-none transition focus-visible:ring-4 focus-visible:ring-brand-100 dark:focus-visible:ring-brand-900/40",
                                isSelected
                                  ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-950/30"
                                  : "border-gray-200 bg-white hover:border-brand-300 hover:bg-brand-50/50 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-brand-700 dark:hover:bg-brand-950/20",
                              )}
                            >
                              <span className={cn(
                                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                                isSelected
                                  ? "bg-brand-600 text-white"
                                  : "bg-gray-100 text-gray-600 group-hover:bg-brand-100 group-hover:text-brand-700 dark:bg-gray-800 dark:text-gray-300",
                              )}>
                                {getInitials(peer.full_name)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">
                                  {peer.full_name}
                                </span>
                                <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                                  {peer.designation || peer.email}
                                </span>
                                {peer.designation && (
                                  <span className="block truncate text-xs text-gray-400 dark:text-gray-500">
                                    {peer.email}
                                  </span>
                                )}
                              </span>
                              {isSelected && (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {fieldErrors.peer && (
                  <p id="peer-error" role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.peer}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <div className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800 dark:bg-gray-800/40">
            <div className="min-w-0 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("peerReviewNominate.peerReviewerLabel")}
              </p>
              <p className="mt-0.5 truncate font-semibold text-gray-900 dark:text-white">
                {selectedPeer?.full_name || t("peerReviewNominate.selectPeerPlaceholder")}
              </p>
            </div>
            <button
              type="submit"
              disabled={nominateMutation.isPending}
              aria-disabled={!canSubmit}
              className={cn(
                "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 disabled:cursor-wait disabled:opacity-60 sm:w-auto dark:focus-visible:ring-brand-900/50",
                !canSubmit && !nominateMutation.isPending && "opacity-70",
              )}
            >
              {nominateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              {nominateMutation.isPending
                ? t("peerReviewNominate.nominating")
                : t("peerReviewNominate.nominatePeer")}
            </button>
          </div>
        </form>

        <aside className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm xl:sticky xl:top-6 dark:border-gray-700 dark:bg-gray-900" aria-labelledby="nominations-title">
          <div className="border-b border-gray-100 p-5 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-950/40 dark:text-green-300">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 id="nominations-title" className="font-semibold text-gray-950 dark:text-white">
                  {t("peerReviewNominate.myNominations")}
                </h2>
                {selectedCycle && (
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">{selectedCycle.name}</p>
                )}
              </div>
              {selectedCycle && (
                <StatusBadge
                  className="ml-auto"
                  colorClass={selectedCycle.status === "active" ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300" : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200"}
                >
                  {cycleStatusLabel(selectedCycle.status)}
                </StatusBadge>
              )}
            </div>
          </div>

          <div className="p-5">
            {!cycleId ? (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800">
                  <CalendarDays className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {t("peerReviewNominate.reviewCycleLabel")}
                </p>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {t("peerReviewNominate.selectCycleError")}
                </p>
              </div>
            ) : nomLoading ? (
              <div className="flex min-h-40 items-center justify-center" role="status">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" aria-hidden="true" />
                <span className="sr-only">{t("common.loading")}</span>
              </div>
            ) : nomError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {t("peerReviewNominate.nominateError")}
              </div>
            ) : nominations.length === 0 ? (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-500 dark:bg-brand-950/40">
                  <Users className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mx-auto mt-3 max-w-56 text-sm leading-6 text-gray-500 dark:text-gray-400">
                  {t("peerReviewNominate.noNominations")}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {nominations.map((nomination) => {
                  const badge = STATUS_BADGE[nomination.status] || STATUS_BADGE.pending;
                  const BadgeIcon = badge.icon;
                  const peer = userById.get(nomination.nominee_id);

                  return (
                    <article key={nomination.id} className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                      <div className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-brand-950/40 dark:text-brand-200">
                          {peer ? getInitials(peer.full_name) : nomination.nominee_id}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {peer?.full_name || t("peerReviewNominate.userNumber", { id: nomination.nominee_id })}
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            {peer?.email || t("peerReviewNominate.peerReviewerPrefix")}
                          </p>
                        </div>
                        <StatusBadge colorClass={badge.className} icon={<BadgeIcon className="h-3 w-3" aria-hidden="true" />}>
                          {nominationStatusLabel(nomination.status)}
                        </StatusBadge>
                      </div>
                      <p className="mt-3 border-t border-gray-100 pt-2 text-xs text-gray-400 dark:border-gray-800 dark:text-gray-500">
                        {formatDate(nomination.created_at)}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
