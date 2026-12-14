import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send } from "lucide-react";
import { apiGet, apiPost } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";

interface OrgUser {
  id: number;
  full_name: string;
  email: string;
}

export function GiveFeedbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnToWall = params.get("returnTo") === "wall";
  const cache = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [toUserId, setToUserId] = useState("");
  const [type, setType] = useState("kudos");
  const [visibility, setVisibility] = useState("public");
  const [message, setMessage] = useState("");
  const [tagsStr, setTagsStr] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);

  const { data: usersData, isError: usersError, refetch: retryUsers } = useQuery({
    queryKey: ["users", "feedback", currentUser?.empcloudOrgId],
    retry: 1,
    queryFn: async () => {const result=await apiGet<OrgUser[]>("/users");if(!result.success||!Array.isArray(result.data))throw new Error("Employees unavailable");return result;},
  });
  const orgUsers: OrgUser[] = (usersData?.data ?? []).filter(
    (u) => u.id !== currentUser?.empcloudUserId,
  );

  const mutation = useMutation({
    mutationFn: async (body: any) => {const result=await apiPost("/feedback",body);if(!result.success)throw new Error("Send failed");return result;},
    onSuccess: () => {
      toast.success(t("giveFeedback.success"));
      void cache.invalidateQueries({ queryKey: ["feedback"] });
      navigate(returnToWall ? "/feedback/wall" : "/feedback");
    },
    onError: () => toast.error(t("giveFeedback.error")),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!toUserId) {
      toast.error(t("giveFeedback.selectRecipient"));
      return;
    }
    mutation.mutate({
      to_user_id: parseInt(toUserId),
      type,
      message: message.trim(),
      visibility,
      tags: tagsStr ? tagsStr.split(",").map((t) => t.trim()).filter(Boolean) : undefined,
      is_anonymous: isAnonymous,
    });
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          aria-label={t("common.back")}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t("giveFeedback.title")}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t("giveFeedback.subtitle")}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 max-w-xl rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
      >
        <div>
          <label htmlFor="feedback-recipient" className="block text-sm font-medium text-gray-700">{t("giveFeedback.recipient")} <span className="text-red-500">*</span></label>
          <select
            id="feedback-recipient" name="feedback-recipient"
            value={toUserId}
            onChange={(e) => setToUserId(e.target.value)}
            required
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">{t("giveFeedback.selectEmployee")}</option>
            {orgUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.email})
              </option>
            ))}
          </select>
          {usersError&&<p role="alert" className="mt-2 text-sm text-red-700">{t("giveFeedback.usersError")} <button type="button" className="underline" onClick={()=>void retryUsers()}>{t("kudosWall.retry")}</button></p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="feedback-type" className="block text-sm font-medium text-gray-700">{t("giveFeedback.type")}</label>
            <select
              id="feedback-type" name="feedback-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="kudos">{t("myFeedback.types.kudos")}</option>
              <option value="constructive">{t("myFeedback.types.constructive")}</option>
              <option value="general">{t("myFeedback.types.general")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="feedback-visibility" className="block text-sm font-medium text-gray-700">{t("giveFeedback.visibility")}</label>
            <select
              id="feedback-visibility" name="feedback-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="public">{t("giveFeedback.public")}</option>
              <option value="manager_visible">{t("giveFeedback.managerOnly")}</option>
              <option value="private">{t("giveFeedback.private")}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="feedback-message" className="block text-sm font-medium text-gray-700">{t("giveFeedback.message")}</label>
          <textarea
            id="feedback-message" name="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            maxLength={5000}
            required
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            placeholder={t("giveFeedback.messagePlaceholder")}
          />
        </div>

        <div>
          <label htmlFor="feedback-tags" className="block text-sm font-medium text-gray-700">{t("giveFeedback.tags")}</label>
          <input
            id="feedback-tags" name="feedback-tags"
            value={tagsStr}
            onChange={(e) => setTagsStr(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            placeholder={t("giveFeedback.tagsPlaceholder")}
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="anonymous"
            checked={isAnonymous}
            onChange={(e) => setIsAnonymous(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
          />
          <label htmlFor="anonymous" className="text-sm text-gray-700">
            {t("giveFeedback.anonymous")}
          </label>
        </div>

        {mutation.isError&&<p role="alert" className="text-sm text-red-700">{t("giveFeedback.error")}</p>}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={mutation.isPending}
            className="flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {mutation.isPending ? t("giveFeedback.sending") : t("giveFeedback.send")}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
