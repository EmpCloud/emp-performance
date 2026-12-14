import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Heart, Search, Send, Pencil, Trash2, Loader2 } from "lucide-react";
import { apiGet, apiPut, apiDelete } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import { formatDate } from "@/lib/utils";
import "./kudos-wall.css";

interface FeedbackItem {
  id: string; from_user_id: number | null; from_user_name: string | null;
  to_user_id: number; to_user_name: string | null; type: string; message: string;
  tags: string | string[] | null; is_anonymous: boolean; created_at: string; can_manage?: boolean;
}
interface FeedbackPage { data: FeedbackItem[]; total: number; page: number; perPage: number; totalPages: number; }
function parseTags(value: FeedbackItem["tags"]): string[] {
  try { const tags: unknown = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === "string") : [];
  } catch { return []; }
}
const admins = new Set(["super_admin", "org_admin", "hr_admin", "hr_manager"]);

export function KudosWallPage() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore(state => state.user);
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const pageValue = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const [input, setInput] = useState(search);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const editor = useRef<HTMLTextAreaElement>(null);
  const update = (values: Record<string, string>) => setParams(current => {
    const next = new URLSearchParams(current); next.delete("page");
    Object.entries(values).forEach(([key,value]) => value ? next.set(key,value) : next.delete(key)); return next;
  });
  useEffect(() => { setInput(search); setEditing(null); setDeleting(null); }, [search,page]);
  useEffect(() => { if (editing) editor.current?.focus(); }, [editing]);
  const query = useQuery({
    queryKey: ["feedback", "wall", user?.empcloudOrgId, user?.empcloudUserId, search, page],
    queryFn: async () => {
      const result = await apiGet<FeedbackPage>("/feedback/wall", { page, perPage: 12, ...(search ? { search } : {}) });
      if (!result.success || !result.data) throw new Error("Wall unavailable"); return result.data;
    }, retry: 1,
  });
  useEffect(() => {
    if (!query.isSuccess || query.isFetching || !query.data) return;
    const last = Math.max(1,query.data.totalPages);
    if (page > last) setParams(current => { const next = new URLSearchParams(current); next.set("page",String(last)); return next; }, { replace: true });
  }, [query.isSuccess,query.isFetching,query.data,page,setParams]);
  const save = useMutation({
    mutationFn: async ({ id, text }: { id: string; text: string }) => {const result=await apiPut(`/feedback/${id}`, { message: text });if(!result.success)throw new Error("Update failed");return result;},
    onSuccess: () => { setEditing(null); setNotice("saved"); void cache.invalidateQueries({ queryKey: ["feedback"] }); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {const result=await apiDelete(`/feedback/${id}`);if(!result.success)throw new Error("Delete failed");return result;},
    onSuccess: () => { setDeleting(null); setNotice("deleted"); void cache.invalidateQueries({ queryKey: ["feedback"] }); },
  });
  const busy = save.isPending || remove.isPending;
  const reset = () => { save.reset(); remove.reset(); setNotice(""); };
  return <div className="kudos-workspace">
    <header className="kudos-heading"><span className="kudos-heading-icon"><Heart size={25} aria-hidden="true" /></span><div><h1>{t("nav.kudosWall")}</h1><p>{t("kudosWall.subtitle")}</p></div><Link className="kudos-primary" to="/feedback/give?returnTo=wall"><Send size={16} aria-hidden="true" />{t("kudosWall.give")}</Link></header>
    <section className="kudos-panel" aria-labelledby="wall-heading">
      <div className="kudos-toolbar"><form role="search" onSubmit={event => { event.preventDefault(); update({search: input.trim()}); }}><label className="kudos-search"><Search size={17} aria-hidden="true" /><input name="wall-search" aria-label={t("kudosWall.search")} placeholder={t("kudosWall.search")} value={input} onChange={event => setInput(event.target.value)} /><button type="submit" disabled={busy}>{t("common.search")}</button></label></form><span className="kudos-public">{t("kudosWall.public")}</span></div>
      <div className="kudos-list-heading"><h2 id="wall-heading">{t("kudosWall.recent")}</h2><span role="status">{query.isPending ? t("common.loading") : !query.isError && t("kudosWall.count",{count:query.data?.total ?? 0})}</span></div>
      <p className="kudos-notice" role="status">{notice?t(`kudosWall.${notice}`):""}</p>
      {query.isPending ? <div className="kudos-state" role="status"><Loader2 className="animate-spin" aria-hidden="true" />{t("common.loading")}</div>
      : query.isError ? <div className="kudos-state" role="alert"><h3>{t("kudosWall.loadError")}</h3><button disabled={query.isFetching} onClick={() => void query.refetch()}>{t("kudosWall.retry")}</button></div>
      : !query.data?.data.length ? <div className="kudos-state"><Heart size={30} aria-hidden="true" /><h3>{t(search ? "kudosWall.noResults" : "kudosWall.empty")}</h3><p>{t(search ? "kudosWall.searchHelp" : "kudosWall.emptyHelp")}</p>{search && <button onClick={() => update({search:""})}>{t("kudosWall.clearFilters")}</button>}</div>
      : <div className="kudos-grid">{query.data.data.map(item => {
        const canManage = item.can_manage ?? (admins.has(user?.role ?? "") || (item.from_user_id != null && item.from_user_id === user?.empcloudUserId));
        const sender = item.is_anonymous || item.from_user_id == null ? t("myFeedback.anonymous") : item.from_user_name || t("myFeedback.userNumber",{id:item.from_user_id});
        const recipient = item.to_user_name || t("myFeedback.userNumber",{id:item.to_user_id});
        return <article className="kudos-card" key={item.id} aria-label={t("kudosWall.postFor",{name:recipient})}>
          <div className="kudos-card-heading"><span className="kudos-recipient-avatar" aria-hidden="true">{recipient.split(" ").map(word => word[0]).slice(0,2).join("")}</span><div><h3>{recipient}</h3><span>{t("myFeedback.types."+item.type,{defaultValue:item.type})}</span></div><time dateTime={item.created_at}>{formatDate(item.created_at,i18n.resolvedLanguage)}</time></div>
          {editing === item.id ? <form className="kudos-editor" onSubmit={event => { event.preventDefault(); if(message.trim()) save.mutate({id:item.id,text:message.trim()}); }}>
            <label htmlFor={`message-${item.id}`}>{t("kudosWall.message")}</label><textarea ref={editor} id={`message-${item.id}`} name="message" required maxLength={5000} value={message} onChange={event => setMessage(event.target.value)} disabled={save.isPending} />
            {save.isError && <p role="alert" className="kudos-error">{t("kudosWall.saveError")}</p>}
            <div className="kudos-edit-actions"><button type="button" disabled={save.isPending} onClick={() => setEditing(null)}>{t("common.cancel")}</button><button className="kudos-primary" disabled={save.isPending || !message.trim()}>{save.isPending ? t("kudosWall.saving") : t("kudosWall.save")}</button></div>
          </form> : <div className="kudos-message-block"><p id={`post-message-${item.id}`} className={`kudos-message ${item.message.length > 350 && !expanded.includes(item.id) ? "kudos-clamped" : ""}`}>{item.message}</p>{item.message.length > 350 && <button className="kudos-read-more" aria-expanded={expanded.includes(item.id)} aria-controls={`post-message-${item.id}`} onClick={() => setExpanded(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current,item.id])}>{t(expanded.includes(item.id) ? "kudosWall.showLess" : "kudosWall.showMore")}</button>}</div>}
          <div className="kudos-tags">{parseTags(item.tags).map((tag,index) => <span key={`${tag}-${index}`}>#{tag}</span>)}</div>
          <footer className="kudos-card-footer"><span className="kudos-sender">{t("kudosWall.from")} <strong>{sender}</strong></span>{canManage && <div className="kudos-card-actions"><button disabled={busy} aria-label={t("kudosWall.editFor",{name:recipient})} onClick={() => {reset(); setDeleting(null); setMessage(item.message); setEditing(item.id);}}><Pencil size={14} aria-hidden="true" />{t("common.edit")}</button><button disabled={busy} aria-label={t("kudosWall.deleteFor",{name:recipient})} onClick={() => {reset(); setEditing(null); setDeleting(item.id);}}><Trash2 size={14} aria-hidden="true" />{t("common.delete")}</button></div>}</footer>
          {deleting === item.id && <div className="kudos-delete" role="group" aria-label={t("kudosWall.deleteTitle")}><strong>{t("kudosWall.deleteTitle")}</strong><p>{t("kudosWall.deleteHelp")}</p>{remove.isError && <p className="kudos-error" role="alert">{t("kudosWall.deleteError")}</p>}<div className="kudos-edit-actions"><button autoFocus disabled={remove.isPending} onClick={() => setDeleting(null)}>{t("common.cancel")}</button><button className="kudos-danger" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>{remove.isPending ? t("kudosWall.deleting") : t("kudosWall.confirmDelete")}</button></div></div>}
        </article>;
      })}</div>}
      {query.data && !query.isError && query.data.totalPages > 1 && <nav className="kudos-pagination" aria-label={t("nav.kudosWall")}><span>{t("kudosWall.pageSummary",{page:new Intl.NumberFormat(i18n.resolvedLanguage).format(page),total:new Intl.NumberFormat(i18n.resolvedLanguage).format(query.data.totalPages)})}</span><div><button disabled={page<=1 || query.isFetching || busy} onClick={() => update({page:String(page-1)})}>{t("kudosWall.previous")}</button><button disabled={page>=query.data.totalPages || query.isFetching || busy} onClick={() => update({page:String(page+1)})}>{t("kudosWall.next")}</button></div></nav>}
    </section>
  </div>;
}
