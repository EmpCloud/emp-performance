import { localizedError } from "@/lib/module-translations";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Users,
  Calendar,
  Clock,
  CheckCircle2,
  Loader2,
  Plus,
  X,
  ArrowUpRight,
} from "lucide-react";
import { apiGet, apiPost } from "@/api/client";
import { formatDate } from "@/lib/utils";
import { EmptyState } from "@/components/EmptyState";
import { useAuthStore } from "@/lib/auth-store";
import toast from "react-hot-toast";
import "./my-one-on-ones.css";

interface Meeting {
  id: string;
  title: string;
  employee_id: number;
  manager_id: number;
  employee_name: string | null;
  manager_name: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
}

interface OrgUser {
  id: number;
  full_name: string;
  email: string;
}

export function MyOneOnOnesPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [showRequest, setShowRequest] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["meetings", "my", user?.empcloudOrgId, user?.empcloudUserId, page],
    queryFn: async () => {
      const result = await apiGet<{ data: Meeting[]; total: number; page: number; totalPages: number }>("/meetings", {
        employeeId: user?.empcloudUserId,
        perPage: 100,
        page,
      });
      if (!result.success || !result.data) throw new Error("Meetings unavailable");
      return result;
    },
    enabled: !!user,
  });

  const pagination = data?.data;
  useEffect(() => {
    if (isLoading || isFetching || isError || !pagination) return;
    const lastPage = Math.max(1, pagination.totalPages);
    if (page > lastPage) setPage(lastPage);
  }, [isLoading, isFetching, isError, pagination, page]);
  const meetings = data?.data?.data || [];
  const upcoming = meetings.filter((m) => m.status === "scheduled" || m.status === "requested").sort((a,b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  const past = meetings.filter((m) => m.status === "completed" || m.status === "cancelled").sort((a,b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at));

  return (
    <div className="one-on-ones-workspace">
      <header className="one-on-ones-heading">
        <span className="one-on-ones-heading-icon"><Users size={25} aria-hidden="true" /></span>
        <div>
          <h1>{t("myOneOnOnes.title")}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t("myOneOnOnes.workspaceSubtitle")}
          </p>
        </div>
        <button
          onClick={() => setShowRequest((v) => !v)}
          aria-expanded={showRequest}
          aria-controls="request-meeting-form"
          className="meeting-request-button"
        >
          {showRequest ? <X aria-hidden="true" className="h-4 w-4" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
          {showRequest ? t("common.close") : t("myOneOnOnes.requestOneOnOne")}
        </button>
      </header>

      {showRequest && (
        <RequestMeetingForm
          onDone={() => {
            setShowRequest(false);
            queryClient.invalidateQueries({ queryKey: ["meetings", "my"] });
          }}
        />
      )}

      {isLoading ? (
        <div className="meetings-loading" role="status" aria-label={t("common.loading")}>
          <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-brand-600" />
        </div>
      ) : isError ? (
        <div role="alert" className="meetings-error">{t("myOneOnOnes.loadError")}
          <button disabled={isFetching} onClick={() => { void refetch(); }}>{t("myReviews.retry")}</button>
        </div>
      ) : meetings.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("myOneOnOnes.emptyTitle")}
          description={t("myOneOnOnes.emptyDescription")}
        />
      ) : (
        <div className="meetings-sections">
          {upcoming.length > 0 && (
            <section className="meetings-section" aria-labelledby="open-meetings-heading">
              <h2 id="open-meetings-heading">
                <Calendar size={18} aria-hidden="true" />{t("myOneOnOnes.openMeetings", { count: upcoming.length })}
              </h2>
              <div className="meeting-list">
                {upcoming.map((m) => (
                  <MeetingRow key={m.id} meeting={m} />
                ))}
              </div>
            </section>
          )}

          {past.length > 0 && (
            <section className="meetings-section" aria-labelledby="meeting-history-heading">
              <h2 id="meeting-history-heading">
                <CheckCircle2 size={18} aria-hidden="true" />{t("myOneOnOnes.history", { count: past.length })}
              </h2>
              <div className="meeting-list">
                {past.map((m) => (
                  <MeetingRow key={m.id} meeting={m} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      {!isError && pagination && pagination.totalPages > 1 && (
        <div className="mt-6">
          <p className="mb-2 text-sm text-gray-500">{t("myOneOnOnes.pageCounts")}</p>
          <nav className="meetings-pagination" aria-label={t("myOneOnOnes.title")}>
            <span>{t("myReviews.pageSummary", { page: pagination.page, total: pagination.totalPages })}</span>
            <div><button type="button" disabled={page <= 1 || isFetching} onClick={() => setPage(page - 1)}>{t("myReviews.previous")}</button><button type="button" disabled={page >= pagination.totalPages || isFetching} onClick={() => setPage(page + 1)}>{t("myReviews.next")}</button></div>
          </nav>
        </div>
      )}
    </div>
  );
}

function RequestMeetingForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const [managerId, setManagerId] = useState("");
  const [title, setTitle] = useState(() => t("myOneOnOnes.defaultRequestTitle"));
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState(30);

  const { data: usersData } = useQuery({
    queryKey: ["users", "list", user?.empcloudOrgId],
    queryFn: () => apiGet<OrgUser[]>("/users"),
  });
  const orgUsers: OrgUser[] = usersData?.data ?? [];

  const mutation = useMutation({
    mutationFn: (body: any) => apiPost("/meetings/request", body),
    onSuccess: () => {
      toast.success(t("myOneOnOnes.requestSuccess"));
      onDone();
    },
    onError: (err: any) =>
      toast.error(localizedError(err.response?.data?.error?.message, t("myOneOnOnes.requestError"))),
  });

  return (
    <form
      id="request-meeting-form"
      aria-label={t("myOneOnOnes.requestOneOnOne")}
      onSubmit={(e) => {
        e.preventDefault();
        if (!managerId) return toast.error(t("myOneOnOnes.selectManagerError"));
        if (!date) return toast.error(t("myOneOnOnes.pickDateError"));
        const scheduled_at = new Date(`${date}T${time || "10:00"}:00`).toISOString();
        mutation.mutate({
          manager_id: Number(managerId),
          title: title.trim() || t("myOneOnOnes.defaultRequestTitle"),
          scheduled_at,
          duration_minutes: Number(duration) || 30,
        });
      }}
      className="meeting-request-form space-y-4"
    >
      <div>
        <label htmlFor="meeting-manager" className="block text-sm font-medium text-gray-700">
          {t("myOneOnOnes.manager")} <span className="text-red-500">*</span>
        </label>
        <select
          id="meeting-manager"
          value={managerId}
          onChange={(e) => setManagerId(e.target.value)}
          required
          className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">{t("myOneOnOnes.selectManager")}</option>
          {orgUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name} ({u.email})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="meeting-topic" className="block text-sm font-medium text-gray-700">{t("myOneOnOnes.topicTitle")}</label>
        <input
          id="meeting-topic"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          minLength={2}
          maxLength={200}
          className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="meeting-date" className="block text-sm font-medium text-gray-700">
            {t("myOneOnOnes.date")} <span className="text-red-500">*</span>
          </label>
          <input
            id="meeting-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            min={new Intl.DateTimeFormat("en-CA").format(new Date())}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label htmlFor="meeting-time" className="block text-sm font-medium text-gray-700">{t("myOneOnOnes.time")}</label>
          <input
            id="meeting-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label htmlFor="meeting-duration" className="block text-sm font-medium text-gray-700">{t("myOneOnOnes.durationMinutes")}</label>
          <select
            id="meeting-duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            {[15, 30, 45, 60].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="submit"
        disabled={mutation.isPending}
        className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {mutation.isPending ? t("myOneOnOnes.requesting") : t("myOneOnOnes.sendRequest")}
      </button>
    </form>
  );
}

function MeetingRow({ meeting }: { meeting: Meeting }) {
  const { t, i18n } = useTranslation();
  const date = new Date(meeting.scheduled_at);
  const validDate = Number.isFinite(date.getTime());
  const locale = i18n.resolvedLanguage || "en";
  const statusClass = ["completed", "cancelled", "requested", "scheduled"].includes(meeting.status) ? meeting.status : "scheduled";
  return <Link to={`/my/one-on-ones/${meeting.id}`} className={`personal-meeting-row ${statusClass}`}>
    <span className="meeting-date-tile" aria-hidden="true">
      <span>{validDate ? new Intl.DateTimeFormat(locale, { month: "short" }).format(date) : "-"}</span>
      <strong>{validDate ? new Intl.DateTimeFormat(locale, { day: "numeric" }).format(date) : "-"}</strong>
    </span>
    <div className="meeting-identity"><h3>{meeting.title}</h3>
      <p><Users size={13} aria-hidden="true" />{t("myOneOnOnes.withManager", { name: meeting.manager_name ?? `#${meeting.manager_id}` })}</p>
    </div>
    <div className="meeting-schedule"><span><Calendar size={13} aria-hidden="true" />{validDate ? formatDate(meeting.scheduled_at, locale) : "-"}</span>
      <span><Clock size={13} aria-hidden="true" />{validDate ? new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(date) : "-"}<span className="meeting-duration">{t("myOneOnOnes.minutes", { count: meeting.duration_minutes })}</span></span>
    </div>
    <span className={`meeting-status ${statusClass}`}>{meeting.status === "completed" ? <CheckCircle2 size={13} aria-hidden="true" /> : meeting.status === "cancelled" ? <X size={13} aria-hidden="true" /> : <Clock size={13} aria-hidden="true" />}{t(`myOneOnOnes.status.${meeting.status}`, { defaultValue: meeting.status })}</span>
    <ArrowUpRight className="meeting-open-icon" size={18} aria-hidden="true" />
  </Link>;
}
