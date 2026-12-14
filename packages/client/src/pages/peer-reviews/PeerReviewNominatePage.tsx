import { isAxiosError } from "axios";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus, Loader2, Search, Check, X, Clock, Users, ShieldCheck } from "lucide-react";
import { apiGet, apiPost } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import { formatDate } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import "./peer-nominate.css";

interface ReviewCycle { id: string; name: string; status: string; }
interface OrgUser { id: number; full_name: string; email: string; }
interface Nomination { id: string; cycle_id: string; employee_id: number; nominee_id: number; status: string; created_at: string; nominee_name?: string; }
interface Paginated<T> { data: T[]; total: number; page: number; perPage: number; totalPages: number; }
const statusIcons: Record<string,typeof Check> = { pending: Clock, approved: Check, declined: X };

export function PeerReviewNominatePage() {
  const { t, i18n } = useTranslation();
  const cache = useQueryClient();
  const user = useAuthStore(state => state.user);
  const [cycleId,setCycleId] = useState("");
  const [selected,setSelected] = useState<OrgUser | null>(null);
  const [input,setInput] = useState("");
  const [search,setSearch] = useState("");
  const [page,setPage] = useState(1);
  const [success,setSuccess] = useState("");
  const cyclesQuery = useQuery({
    queryKey:["review-cycles","for-nominate",user?.empcloudOrgId],
    queryFn:async () => {
      const all: ReviewCycle[] = [];
      let current=1;
      while(true) {
        const result=await apiGet<Paginated<ReviewCycle>>("/review-cycles",{page:current,perPage:100});
        if(!result.success || !result.data) throw new Error("Cycles unavailable");
        all.push(...result.data.data);
        if(current>=result.data.totalPages || !result.data.data.length) break;
        current++;
      }
      return all.filter(cycle=>["active","draft"].includes(cycle.status));
    }, retry:1,
  });
  const usersQuery = useQuery({
    queryKey:["users","nomination",user?.empcloudOrgId,search],
    queryFn:async () => {
      const result=await apiGet<OrgUser[]>("/users",search?{q:search}:undefined);
      if(!result.success || !result.data) throw new Error("Colleagues unavailable");
      return result.data.filter(person=>person.id!==user?.empcloudUserId);
    },retry:1,
  });
  const nominationsQuery = useQuery({
    queryKey:["peer-nominations","mine",user?.empcloudOrgId,user?.empcloudUserId,cycleId,page],
    enabled:!!cycleId && !!user?.empcloudUserId,
    queryFn:async () => {
      const result=await apiGet<Paginated<Nomination>>("/peer-reviews/nominations",{cycleId,employeeId:user!.empcloudUserId,page,perPage:10});
      if(!result.success || !result.data) throw new Error("Nominations unavailable");
      return result.data;
    },retry:1,
  });
  useEffect(()=>{
    if(!nominationsQuery.isSuccess || nominationsQuery.isFetching) return;
    const last=Math.max(1,nominationsQuery.data.totalPages);
    if(page>last) setPage(last);
  },[nominationsQuery.isSuccess,nominationsQuery.isFetching,nominationsQuery.data,page]);
  const mutation=useMutation({
    mutationFn:async (body:{cycle_id:string;employee_id:number;nominee_id:number})=>{
      const result=await apiPost("/peer-reviews/nominate",body);
      if(!result.success) throw new Error(t("peerReviewNominate.nominateError"));
      return result;
    },
    onSuccess:()=>{setSuccess(t("peerReviewNominate.nominateSuccess"));setSelected(null);setInput("");setSearch("");setPage(1);void cache.invalidateQueries({queryKey:["peer-nominations"]});},
  });
  const cycle=cyclesQuery.data?.find(item=>item.id===cycleId);
  const users=usersQuery.data ?? [];
  const knownUsers=cache.getQueryData<OrgUser[]>(["users","nomination",user?.empcloudOrgId,""]) ?? [];
  const nominatedIds=new Set((nominationsQuery.data?.data ?? []).filter(item=>item.status!=="declined").map(item=>item.nominee_id));
  const availableUsers=users.filter(person=>!nominatedIds.has(person.id));
  const options=selected && !availableUsers.some(person=>person.id===selected.id)?[selected,...availableUsers]:availableUsers;
  const retry=(action:()=>unknown,pending:boolean)=><button type="button" className="pn-secondary" disabled={pending} onClick={()=>void action()}>{t("myReviews.retry")}</button>;
  return <div className="peer-nominate-workspace">
    <header className="pn-heading"><span className="pn-heading-icon"><UserPlus size={25} aria-hidden="true" /></span><div><h1>{t("peerReviewNominate.title")}</h1><p>{t("peerNominateUI.subtitle")}</p></div></header>
    <div className="pn-layout">
      <section className="pn-panel" aria-labelledby="pn-form-title"><div className="pn-panel-heading"><span className="pn-small-icon"><Users size={20} aria-hidden="true" /></span><div><h2 id="pn-form-title">{t("peerNominateUI.newNomination")}</h2><p>{t("peerNominateUI.formHelp")}</p></div></div>
        <form className="pn-form" onSubmit={event=>{event.preventDefault();if(cycle && selected && user) {setSuccess("");mutation.mutate({cycle_id:cycleId,employee_id:user.empcloudUserId,nominee_id:selected.id});}}}>
          <div className="pn-field"><label htmlFor="pn-cycle">{t("peerReviewNominate.reviewCycleLabel")} <span aria-hidden="true">*</span></label><select id="pn-cycle" name="cycle" required value={cycleId} disabled={cyclesQuery.isPending || cyclesQuery.isError || mutation.isPending} onChange={event=>{setCycleId(event.target.value);setSelected(null);setInput("");setSearch("");setPage(1);setSuccess("");mutation.reset();}}><option value="">{t(cyclesQuery.isPending?"common.loading":"peerReviewNominate.selectCyclePlaceholder")}</option>{cyclesQuery.data?.map(item=><option value={item.id} key={item.id}>{item.name} ({t(`peerNominateUI.cycleStatus.${item.status}`,{defaultValue:item.status})})</option>)}</select>
            {cyclesQuery.isError?<div className="pn-error" role="alert"><p>{t("peerNominateUI.cyclesError")}</p>{retry(()=>cyclesQuery.refetch(),cyclesQuery.isFetching)}</div>:!cyclesQuery.isPending && !cyclesQuery.data?.length?<p role="status" className="pn-help">{t("peerNominateUI.noCycles")}</p>:null}
          </div>
          <div className="pn-field"><label htmlFor="pn-search">{t("peerReviewNominate.findColleagueLabel")}</label><div className="pn-search"><Search size={17} aria-hidden="true" /><input id="pn-search" name="colleague-search" autoComplete="off" value={input} disabled={mutation.isPending} placeholder={t("peerReviewNominate.searchPlaceholder")} onChange={event=>setInput(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();setSearch(input.trim());}}}/><button type="button" disabled={mutation.isPending} onClick={()=>setSearch(input.trim())}>{t("myGoals.searchAction")}</button></div></div>
          <div className="pn-field"><label htmlFor="pn-peer">{t("peerReviewNominate.peerReviewerLabel")} <span aria-hidden="true">*</span></label><select id="pn-peer" name="peer" required value={selected?.id ?? ""} disabled={usersQuery.isPending || usersQuery.isError || mutation.isPending} onChange={event=>{setSelected(options.find(person=>person.id===Number(event.target.value)) ?? null);mutation.reset();setSuccess("");}}><option value="">{t(usersQuery.isPending?"common.loading":"peerReviewNominate.selectPeerPlaceholder")}</option>{options.map(person=><option value={person.id} key={person.id}>{person.full_name} ({person.email})</option>)}</select>
            {usersQuery.isError?<div className="pn-error" role="alert"><p>{t("peerNominateUI.usersError")}</p>{retry(()=>usersQuery.refetch(),usersQuery.isFetching)}</div>:!usersQuery.isPending && !users.length?<p className="pn-help" role="status">{t("peerNominateUI.noColleagues")}</p>:null}
          </div>
          {selected && <div className="pn-selected"><span aria-hidden="true">{selected.full_name.split(" ").map(word=>word[0]).slice(0,2).join("")}</span><div><strong>{selected.full_name}</strong><p>{selected.email}</p></div><Check size={17} aria-hidden="true" /></div>}
          {mutation.isError && <p role="alert" className="pn-error">{isAxiosError(mutation.error) && typeof mutation.error.response?.data?.error?.message === "string" ? mutation.error.response.data.error.message : t("peerNominateUI.submitError")}</p>}
          <p className="pn-success" role="status">{success}</p>
          <div className="pn-submit"><p><ShieldCheck size={16} aria-hidden="true" />{t("peerNominateUI.approvalNote")}</p><button className="pn-primary" type="submit" disabled={mutation.isPending || cyclesQuery.isError || usersQuery.isError || cyclesQuery.isPending || usersQuery.isPending || !user}>{mutation.isPending?<Loader2 size={16} className="animate-spin" aria-hidden="true"/>:<UserPlus size={16} aria-hidden="true"/>}{t(mutation.isPending?"peerReviewNominate.nominating":"peerReviewNominate.nominatePeer")}</button></div>
        </form>
      </section>
      <aside className="pn-side">
        <section className="pn-guide"><ShieldCheck size={21} aria-hidden="true" /><div><h2>{t("peerNominateUI.guideTitle")}</h2><p>{t("peerNominateUI.guideHelp")}</p></div></section>
        <section className="pn-panel pn-history" aria-labelledby="pn-history-title"><div className="pn-history-heading"><h2 id="pn-history-title">{t("peerReviewNominate.myNominations")}</h2>{cycleId && nominationsQuery.isSuccess && <span>{nominationsQuery.data.total}</span>}</div>
          {!cycleId?<div className="pn-state"><Users size={27} aria-hidden="true" /><h3>{t("peerNominateUI.selectCycleTitle")}</h3><p>{t("peerNominateUI.selectCycleHelp")}</p></div>:nominationsQuery.isPending?<div className="pn-state" role="status"><Loader2 className="animate-spin" size={23} aria-hidden="true" />{t("common.loading")}</div>:nominationsQuery.isError?<div className="pn-state" role="alert"><p>{t("peerNominateUI.historyError")}</p>{retry(()=>nominationsQuery.refetch(),nominationsQuery.isFetching)}</div>:!nominationsQuery.data.data.length?<div className="pn-state"><Users size={27} aria-hidden="true" /><p>{t("peerReviewNominate.noNominations")}</p></div>:<ul className="pn-list">{nominationsQuery.data.data.map(item=>{const Icon=statusIcons[item.status] ?? Clock;const person=users.find(candidate=>candidate.id===item.nominee_id) ?? knownUsers.find(candidate=>candidate.id===item.nominee_id);return <li key={item.id}><div><strong>{item.nominee_name || person?.full_name || t("peerReviewNominate.userNumber",{id:item.nominee_id})}</strong><time dateTime={item.created_at}>{formatDate(item.created_at,i18n.resolvedLanguage)}</time></div><span className={`pn-status ${item.status}`}><Icon size={13} aria-hidden="true" />{t(`peerNominateUI.status.${item.status}`,{defaultValue:item.status})}</span></li>;})}</ul>}
          {cycleId && nominationsQuery.isSuccess && nominationsQuery.data.totalPages>1 && <nav className="pn-pagination" aria-label={t("peerReviewNominate.myNominations")}><span>{t("myReviews.pageSummary",{page,total:nominationsQuery.data.totalPages})}</span><div><button disabled={page<=1 || nominationsQuery.isFetching} onClick={()=>setPage(page-1)}>{t("myReviews.previous")}</button><button disabled={page>=nominationsQuery.data.totalPages || nominationsQuery.isFetching} onClick={()=>setPage(page+1)}>{t("myReviews.next")}</button></div></nav>}
        </section>
      </aside>
    </div>
  </div>;
}
