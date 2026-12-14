import { tr, useModuleLocale } from "@/lib/module-translations";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Settings, Save, Bell, Star, Award, Send, Loader2, ScrollText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { apiGet, apiPut, apiPost } from "@/api/client";
import { useAuthStore } from "@/lib/auth-store";
import type { PaginatedResponse } from "@emp-performance/shared";
import "./settings.css";

interface ModuleSettings {
  rating_scale: number;
  default_framework: string;
  review_reminders_enabled: boolean;
  pip_reminders_enabled: boolean;
  meeting_reminders_enabled: boolean;
  goal_reminders_enabled: boolean;
  reminder_days_before_deadline: number;
}
type Tab = "general" | "notifications";
const defaults: ModuleSettings = {rating_scale:5,default_framework:"",review_reminders_enabled:true,pip_reminders_enabled:true,meeting_reminders_enabled:true,goal_reminders_enabled:true,reminder_days_before_deadline:3};

export function SettingsPage() {
  useModuleLocale();
  const {t}=useTranslation();
  const user=useAuthStore(state=>state.user);
  const [params,setParams]=useSearchParams();
  const tab: Tab=params.get("tab")==="notifications"?"notifications":"general";
  const query=useQuery({
    queryKey:["performance-settings",user?.empcloudOrgId,user?.empcloudUserId],
    queryFn:async()=>{const result=await apiGet<ModuleSettings>("/notifications/settings");if(!result.success||!result.data)throw new Error("Settings unavailable");return result.data;},
    retry:1,staleTime:Infinity,
  });
  function selectTab(value:Tab){const next=new URLSearchParams(params);value==="general"?next.delete("tab"):next.set("tab",value);setParams(next);}
  return <div className="settings-workspace">
    <header className="st-heading"><span className="st-icon" aria-hidden="true"><Settings size={25}/></span><div><h1>{t("settings.title")}</h1><p>{t("settings.subtitle")}</p></div></header>
    <div className="st-panel">
      <nav className="st-tabs" aria-label={tr("Settings sections")}>{(["general","notifications"] as const).map(value=><button type="button" key={value} aria-current={tab===value?"page":undefined} onClick={()=>selectTab(value)}>{value==="notifications"?<Bell size={16} aria-hidden="true"/>:<Settings size={16} aria-hidden="true"/>}{t(`settings.${value}Tab`)}</button>)}</nav>
      {query.isLoading?<div className="st-state" role="status"><Loader2 className="animate-spin" aria-hidden="true"/>{tr("Loading settings…")}</div>:query.isError?<div className="st-state" role="alert"><h2>{tr("Could not load settings")}</h2><p>{tr("Try again to load your saved configuration before making changes.")}</p><button className="st-secondary" onClick={()=>void query.refetch()}>{tr("Try again")}</button></div>:query.data&&<SettingsForm key={`${user?.empcloudOrgId}:${user?.empcloudUserId}`} initial={query.data} tab={tab}/>}
    </div>
  </div>;
}

function SettingsForm({initial,tab}:{initial:ModuleSettings;tab:Tab}) {
  useModuleLocale();
  const {t}=useTranslation();
  const queryClient=useQueryClient();
  const user=useAuthStore(state=>state.user);
  const [settings,setSettings]=useState<ModuleSettings>({...defaults,...initial});
  const [days,setDays]=useState(String(initial.reminder_days_before_deadline??3));
  const [saved,setSaved]=useState<ModuleSettings>({...defaults,...initial});
  const [saving,setSaving]=useState(false);
  const [result,setResult]=useState<{tab:Tab;error:boolean;message:string}|null>(null);
  const [sending,setSending]=useState(false);
  const [testResult,setTestResult]=useState<{error:boolean;message:string}|null>(null);
  const generalDirty=settings.rating_scale!==saved.rating_scale||settings.default_framework!==saved.default_framework;
  const notificationDirty=days!==String(saved.reminder_days_before_deadline)||(["review_reminders_enabled","pip_reminders_enabled","meeting_reminders_enabled","goal_reminders_enabled"] as const).some(key=>settings[key]!==saved[key]);
  const dirty=generalDirty||notificationDirty;
  useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  function discard(){
    setResult(null);
    if(tab==="general")setSettings(current=>({...current,rating_scale:saved.rating_scale,default_framework:saved.default_framework}));
    else {setSettings(current=>({...current,review_reminders_enabled:saved.review_reminders_enabled,pip_reminders_enabled:saved.pip_reminders_enabled,meeting_reminders_enabled:saved.meeting_reminders_enabled,goal_reminders_enabled:saved.goal_reminders_enabled}));setDays(String(saved.reminder_days_before_deadline));}
  }
  async function save(event:React.FormEvent){
    event.preventDefault();setSaving(true);setResult(null);
    const payload=tab==="general"?{rating_scale:settings.rating_scale,default_framework:settings.default_framework.trim()}:{review_reminders_enabled:settings.review_reminders_enabled,pip_reminders_enabled:settings.pip_reminders_enabled,meeting_reminders_enabled:settings.meeting_reminders_enabled,goal_reminders_enabled:settings.goal_reminders_enabled,reminder_days_before_deadline:Number(days)};
    try{const response=await apiPut("/notifications/settings",payload);if(!response.success)throw new Error("Save failed");setSaved(current=>({...current,...payload}));queryClient.setQueryData<ModuleSettings>(["performance-settings",user?.empcloudOrgId,user?.empcloudUserId],current=>current?{...current,...payload}:current);if(tab==="general")setSettings(current=>({...current,default_framework:settings.default_framework.trim()}));setResult({tab,error:false,message:t(tab==="general"?"settings.saveSuccess":"settings.notificationSaveSuccess")});}
    catch{setResult({tab,error:true,message:tr("{{value0}}. Your changes are kept; please try again.", {value0: t(tab==="general"?"settings.saveError":"settings.notificationSaveError")})});}
    finally{setSaving(false);}
  }
  async function sendTest(){setSending(true);setTestResult(null);try{const response=await apiPost("/notifications/send-test-email");if(!response.success)throw new Error("Test failed");setTestResult({error:false,message:t("settings.testEmailSuccess")});}catch{setTestResult({error:true,message:t("settings.testEmailError",{detail:t("settings.checkSmtp")})});}finally{setSending(false);}}
  return <>
    <form onSubmit={save}>
      <fieldset disabled={saving} className="st-fields">
        <div hidden={tab!=="general"}>
          <section className="st-section"><div className="st-section-copy"><Star size={19} aria-hidden="true"/><h2>{t("settings.ratingScale")}</h2><p id="rating-help">{t("settings.ratingHelp")}</p></div><div className="st-control"><label htmlFor="rating-scale">{t("settings.maximumRating")}</label><select id="rating-scale" name="rating_scale" value={settings.rating_scale} aria-describedby="rating-help" onChange={event=>setSettings({...settings,rating_scale:Number(event.target.value)})}>{[3,4,5,10].map(max=><option key={max} value={max}>{t("settings.scale",{max})}</option>)}</select></div></section>
          <section className="st-section"><div className="st-section-copy"><Award size={19} aria-hidden="true"/><h2>{t("settings.defaultFramework")}</h2><p id="framework-help">{t("settings.frameworkHelp")}</p></div><div className="st-control"><label htmlFor="default-framework">{t("settings.defaultCompetencyFramework")}</label><FrameworkSelect value={settings.default_framework} enabled={tab==="general"} onChange={value=>setSettings({...settings,default_framework:value})}/><p id="framework-optional">{tr("Optional. Choose a framework, or select no default.")}</p><Link className="st-text-link" to="/competencies">{tr("View competency frameworks")}</Link></div></section>
        </div>
        <div hidden={tab!=="notifications"}>
          <section className="st-section"><div className="st-section-copy"><Bell size={19} aria-hidden="true"/><h2>{t("settings.emailReminders")}</h2><p>{tr("Choose which automated email reminders employees and managers receive.")}</p></div><div className="st-toggles">{([
            ["review_reminders_enabled","reviewReminders","reviewRemindersHelp"],
            ["pip_reminders_enabled","pipReminders","pipRemindersHelp"],
            ["meeting_reminders_enabled","meetingReminders","meetingRemindersHelp"],
            ["goal_reminders_enabled","goalReminders","goalRemindersHelp"],
          ] as const).map(([key,label,help])=><label className="st-toggle-row" key={key}><span><span className="st-toggle-title">{t(`settings.${label}`)}</span><span className="st-toggle-help" id={`${key}-help`}>{t(`settings.${help}`)}</span></span><input type="checkbox" role="switch" aria-label={t(`settings.${label}`)} name={key} checked={settings[key]} aria-describedby={`${key}-help`} onChange={event=>setSettings({...settings,[key]:event.target.checked})}/></label>)}</div></section>
          <section className="st-section"><div className="st-section-copy"><h2>{t("settings.reminderTiming")}</h2><p id="days-help">{t("settings.reminderTimingHelp")}</p></div><div className="st-control"><label htmlFor="reminder-days">{t("settings.daysBeforeDeadline")}</label><div className="st-number"><input id="reminder-days" name="reminder_days_before_deadline" type="number" min={1} max={14} step={1} required={tab==="notifications"} disabled={tab!=="notifications"} value={days} aria-describedby="days-help" onChange={event=>setDays(event.target.value)}/><span>{tr("days")}</span></div></div></section>
        </div>
      </fieldset>
      <footer className="st-save-bar"><div>{result?.tab===tab&&(result.error||!(tab==="general"?generalDirty:notificationDirty))?<p className={result.error?"st-error":"st-success"} role={result.error?"alert":"status"}>{result.message}</p>:<span className="st-save-hint">{(tab==="general"?generalDirty:notificationDirty)?tr("Unsaved changes"):tr("No unsaved changes")}</span>}</div><div className="st-save-actions">{(tab==="general"?generalDirty:notificationDirty)&&<button className="st-secondary" type="button" disabled={saving} onClick={discard}>{tr("Discard changes")}</button>}<button className="st-primary" type="submit" disabled={saving}>{saving?<Loader2 className="animate-spin" size={16} aria-hidden="true"/>:<Save size={16} aria-hidden="true"/>}{saving?tr("Saving…"):t(tab==="general"?"settings.saveSettings":"settings.saveNotificationSettings")}</button></div></footer>
    </form>
    {tab==="notifications"&&<div className="st-tools"><section><span className="st-tool-icon" aria-hidden="true"><ScrollText size={19}/></span><h2>{t("settings.deliveryLog")}</h2><p>{t("settings.deliveryLogHelp")}</p><Link className="st-secondary" to="/settings/notification-log">{t("settings.viewNotificationLog")}</Link></section><section><span className="st-tool-icon" aria-hidden="true"><Send size={19}/></span><h2>{t("settings.testEmailConfiguration")}</h2><p>{t("settings.testEmailHelp")}</p><button className="st-secondary" type="button" disabled={sending} onClick={()=>void sendTest()}>{sending&&<Loader2 className="animate-spin" size={16} aria-hidden="true"/>}{sending?tr("Sending…"):t("settings.sendTestEmail")}</button>{testResult&&<p role={testResult.error?"alert":"status"} className={testResult.error?"st-error":"st-success"}>{testResult.message}</p>}</section></div>}
  </>;
}


interface FrameworkOption { id:string; name:string; }
function FrameworkSelect({value,onChange,enabled}:{value:string;onChange:(value:string)=>void;enabled:boolean}){
  useModuleLocale();
  const user=useAuthStore(state=>state.user);
  const frameworks=useQuery({
    queryKey:["settings-framework-options",user?.empcloudOrgId,user?.empcloudUserId],enabled,retry:1,
    queryFn:async()=>{
      const options:FrameworkOption[]=[];
      let page=1,totalPages=1;
      do {
        const response=await apiGet<PaginatedResponse<FrameworkOption>>("/competencies",{page,perPage:100,is_active:"true",sort:"name",order:"asc"});
        if(!response.success||!response.data||!Array.isArray(response.data.data))throw new Error("Frameworks unavailable");
        options.push(...response.data.data);totalPages=response.data.totalPages;page++;
      }while(page<=totalPages);
      return options;
    },
  });
  const options=frameworks.data||[];
  const missing=value&&!options.some(option=>option.id===value);
  return <><select id="default-framework" name="default_framework" value={value} aria-describedby="framework-help framework-optional framework-state" disabled={frameworks.isLoading||frameworks.isError} onChange={event=>onChange(event.target.value)}>
    <option value="">{tr("No default framework")}</option>
    {missing&&<option value={value}>{tr("Saved framework (not in active list)")}</option>}
    {options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
  </select><div id="framework-state">{frameworks.isLoading?<p role="status">{tr("Loading frameworks...")}</p>:frameworks.isError?<p className="st-error" role="alert">{tr("Could not load frameworks. Your saved selection is kept.")}{" "}<button className="st-retry" type="button" onClick={()=>void frameworks.refetch()}>{tr("Try again")}</button></p>:missing?<p>{tr("The saved framework is unavailable or inactive. Choose another if needed.")}</p>:options.length===0?<p>{tr("No active frameworks yet. Add one in Competencies to use a default.")}</p>:null}</div></>;
}
