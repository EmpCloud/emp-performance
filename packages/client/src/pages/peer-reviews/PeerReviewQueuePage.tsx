import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Loader2, Check, X, Clock, ShieldCheck, Users, Trash2, RefreshCw } from "lucide-react";
import { apiGet, apiPut, apiDelete } from "@/api/client";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/auth-store";
import { useConfirm } from "@/components/ConfirmDialog";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import "./peer-queue.css";

interface ReviewCycle { id: string; name: string; status: string; }
interface Person { id: number; full_name: string; }
interface Nomination { id: string; cycle_id: string; employee_id: number; nominee_id: number; status: string; created_at: string; }
interface Paginated<T> { data: T[]; total: number; page: number; totalPages: number; }
const filters = ["pending", "approved", "declined", "all"];
const managers = new Set(["super_admin", "org_admin", "hr_admin", "hr_manager"]);
const statusKeys: Record<string,string> = { pending:"statusPending", approved:"statusApproved", declined:"statusDeclined", all:"statusAll" };
function NominationRow({item, names, canManage}: {item:Nomination; names:Map<number,string>; canManage:boolean}) {
  const {t,i18n}=useTranslation(); const cache=useQueryClient(); const confirm=useConfirm();
  const employee=names.get(item.employee_id) || t("peerReviewQueue.userLabel",{id:item.employee_id});
  const nominee=names.get(item.nominee_id) || t("peerReviewQueue.userLabel",{id:item.nominee_id});
  const mutation=useMutation({
    mutationFn:async(action:"approve"|"decline"|"delete")=>{
      const result=action==="delete"?await apiDelete(`/peer-reviews/${item.id}`):await apiPut(`/peer-reviews/${item.id}/${action}`,{});
      if(!result.success) throw new Error("Nomination update failed");
    },
    onSuccess:(_data,action)=>{void cache.invalidateQueries({queryKey:["peer-nominations"]});void cache.invalidateQueries({queryKey:["peer-review-response"]});toast.success(t(action==="delete"?"peerQueueUI.deleted":action==="approve"?"peerReviewQueue.toastApproved":"peerReviewQueue.toastDeclined"));},
  });
  const Icon=item.status==="approved"?Check:item.status==="declined"?X:Clock;
  const validDate=Number.isFinite(new Date(item.created_at).getTime());
  return <tr>
    <td data-label={t("peerReviewQueue.colEmployee")}><span className="pq-person"><span className="pq-avatar" aria-hidden="true"><Users size={16}/></span><strong>{employee}</strong></span></td>
    <td data-label={t("peerReviewQueue.colPeerReviewer")}><strong>{nominee}</strong></td>
    <td data-label={t("peerReviewQueue.colNominated")}><time dateTime={validDate?item.created_at:undefined}>{validDate?formatDate(item.created_at,i18n.resolvedLanguage):t("peerQueueUI.noDate")}</time></td>
    <td data-label={t("common.status")}><span className={`pq-status ${item.status}`}><Icon size={13} aria-hidden="true"/>{t(`peerReviewQueue.${statusKeys[item.status]}`,{defaultValue:item.status})}</span></td>
    <td data-label={t("common.actions")}><div className="pq-actions">{canManage && item.status==="pending" && <><button className="pq-approve" disabled={mutation.isPending} aria-label={t("peerQueueUI.approveFor",{name:nominee})} onClick={()=>mutation.mutate("approve")}>{mutation.isPending&&mutation.variables==="approve"?<Loader2 size={14} className="animate-spin" aria-hidden="true"/>:<Check size={14} aria-hidden="true"/>}{t("peerReviewQueue.approve")}</button><button disabled={mutation.isPending} aria-label={t("peerQueueUI.declineFor",{name:nominee})} onClick={()=>mutation.mutate("decline")}><X size={14} aria-hidden="true"/>{t("peerReviewQueue.decline")}</button></>}
      {canManage?<button className="pq-delete" disabled={mutation.isPending} aria-label={t("peerQueueUI.deleteFor",{name:nominee})} title={t("common.delete")} onClick={async()=>{if(await confirm({title:t("peerQueueUI.deleteTitle"),message:t("peerQueueUI.deleteHelp"),confirmLabel:t("common.delete"),variant:"danger"}))mutation.mutate("delete");}}>{mutation.isPending&&mutation.variables==="delete"?<Loader2 size={15} className="animate-spin" aria-hidden="true"/>:<Trash2 size={15} aria-hidden="true"/>}</button>:<span className="pq-readonly">{t("peerQueueUI.readOnly")}</span>}</div>{mutation.isError&&<p className="pq-action-error" role="alert">{t("peerQueueUI.actionError")}</p>}</td>
  </tr>;
}
export function PeerReviewQueuePage(){
  const {t}=useTranslation();const user=useAuthStore(state=>state.user);const [params,setParams]=useSearchParams();
  const cycleId=params.get("cycleId")||"";const status=filters.includes(params.get("status")||"")?params.get("status")!:"pending";
  const raw=Number(params.get("page")||1);const page=Number.isSafeInteger(raw)&&raw>0?raw:1;
  function update(key:string,value:string,replace=false){const next=new URLSearchParams(window.location.search);value?next.set(key,value):next.delete(key);if(key!=="page")next.delete("page");setParams(next,{replace});}
  const cycles=useQuery({queryKey:["review-cycles","for-queue",user?.empcloudOrgId],queryFn:async()=>{
    const all:ReviewCycle[]=[];let current=1;while(true){const result=await apiGet<Paginated<ReviewCycle>>("/review-cycles",{page:current,perPage:100});if(!result.success||!result.data)throw new Error("Cycles unavailable");all.push(...result.data.data);if(current>=result.data.totalPages||!result.data.data.length)break;current++;}return all;
  },retry:1});
  const people=useQuery({queryKey:["users","peer-queue",user?.empcloudOrgId],enabled:!!cycleId,queryFn:async()=>{const result=await apiGet<Person[]>("/users");if(!result.success||!result.data)throw new Error("Names unavailable");return result.data;},retry:1});
  const query=useQuery({queryKey:["peer-nominations","queue",user?.empcloudOrgId,user?.empcloudUserId,cycleId,status,page],enabled:!!cycleId,queryFn:async()=>{
    const result=await apiGet<Paginated<Nomination>>("/peer-reviews/nominations",{cycleId,page,perPage:20,status:status==="all"?undefined:status});if(!result.success||!result.data)throw new Error("Queue unavailable");return result.data;
  },retry:1});
  useEffect(()=>{if(!query.isSuccess||query.isFetching)return;const last=Math.max(1,query.data.totalPages);if(page>last)update("page",String(last),true);},[query.isSuccess,query.isFetching,query.data,page]);
  const names=new Map((people.data||[]).map(person=>[person.id,person.full_name]));
  const cycle=cycles.data?.find(item=>item.id===cycleId);
  const retry=(action:()=>unknown,busy:boolean)=><button disabled={busy} onClick={()=>void action()}><RefreshCw size={14} aria-hidden="true"/>{t("myReviews.retry")}</button>;
  return <div className="peer-queue-workspace">
    <header className="pq-heading"><span className="pq-heading-icon" aria-hidden="true"><ShieldCheck size={25}/></span><div><h1 id="pq-heading-title">{t("peerReviewQueue.title")}</h1><p>{t("peerReviewQueue.subtitle")}</p></div></header>
    <section className="pq-panel" aria-labelledby="pq-heading-title">
      <div className="pq-toolbar"><div className="pq-cycle"><label htmlFor="queue-cycle">{t("peerQueueUI.cycle")}</label><select id="queue-cycle" name="cycleId" value={cycleId} disabled={cycles.isPending||cycles.isError||!cycles.data?.length} onChange={event=>update("cycleId",event.target.value)}><option value="">{t(cycles.isPending?"peerQueueUI.loadingCycles":"peerQueueUI.chooseCycle")}</option>{cycleId&&!cycle&&<option value={cycleId}>{t("peerQueueUI.selectedCycle")}</option>}{cycles.data?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div className="pq-filter"><span>{t("common.status")}</span><div className="pq-tabs" role="group" aria-label={t("peerQueueUI.filterStatus")}>{filters.map(value=><button key={value} aria-pressed={status===value} onClick={()=>update("status",value)}>{t(`peerReviewQueue.${statusKeys[value]}`)}</button>)}</div></div>
      </div>
      {cycles.isError?<div className="pq-state" role="alert"><h2>{t("peerQueueUI.cycleError")}</h2><p>{t("peerQueueUI.retryHelp")}</p>{retry(()=>cycles.refetch(),cycles.isFetching)}</div>:cycles.isPending?<div className="pq-state" role="status"><Loader2 className="animate-spin" aria-hidden="true"/>{t("peerQueueUI.loadingCycles")}</div>:!cycles.data.length?<div className="pq-state"><ShieldCheck size={30} aria-hidden="true"/><h2>{t("peerQueueUI.noCycles")}</h2><p>{t("peerQueueUI.noCyclesHelp")}</p></div>:!cycleId?<div className="pq-state"><span className="pq-state-icon" aria-hidden="true"><ShieldCheck size={28}/></span><h2>{t("peerReviewQueue.selectCycleTitle")}</h2><p>{t("peerReviewQueue.selectCycleDesc")}</p></div>:<>
        <div className="pq-list-heading"><div><h2 id="pq-title">{cycle?.name||t("peerQueueUI.nominations")}</h2><p>{t("peerQueueUI.listHelp")}</p></div><span role="status">{query.isPending?t("common.loading"):!query.isError&&t("peerQueueUI.count",{count:query.data?.total||0})}</span></div>
        {query.isPending?<div className="pq-state" role="status"><Loader2 className="animate-spin" aria-hidden="true"/>{t("common.loading")}</div>:query.isError?<div className="pq-state" role="alert"><h3>{t("peerQueueUI.loadError")}</h3><p>{t("peerQueueUI.retryHelp")}</p>{retry(()=>query.refetch(),query.isFetching)}</div>:!query.data?.data.length?<div className="pq-state"><Clock size={28} aria-hidden="true"/><h3>{t("peerReviewQueue.noNominationsTitle")}</h3><p>{t("peerQueueUI.emptyHelp",{status:t(`peerReviewQueue.${statusKeys[status]}`).toLocaleLowerCase()})}</p>{status!=="all"&&<button onClick={()=>update("status","all")}>{t("peerQueueUI.viewAll")}</button>}</div>:<>
          {people.isError&&<p className="pq-names-notice">{t("peerQueueUI.namesHelp")}</p>}
          <div className="pq-table-wrap"><table><caption className="sr-only">{t("peerQueueUI.nominations")}</caption><thead><tr>{["peerReviewQueue.colEmployee","peerReviewQueue.colPeerReviewer","peerReviewQueue.colNominated","common.status","common.actions"].map(key=><th scope="col" key={key}>{t(key)}</th>)}</tr></thead><tbody>{query.data.data.map(item=><NominationRow key={item.id} item={item} names={names} canManage={!!user&&managers.has(user.role)}/>)}</tbody></table></div>
          {query.data.totalPages>1&&<nav className="pq-pagination" aria-label={t("peerQueueUI.pagination")}><span>{t("myReviews.pageSummary",{page,total:query.data.totalPages})}</span><div><button disabled={page<=1||query.isFetching} onClick={()=>update("page",String(page-1))}>{t("myReviews.previous")}</button><button disabled={page>=query.data.totalPages||query.isFetching} onClick={()=>update("page",String(page+1))}>{t("myReviews.next")}</button></div></nav>}
        </>}
      </>}
    </section>
  </div>;
}
