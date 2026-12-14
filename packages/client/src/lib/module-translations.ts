import { useSyncExternalStore } from "react";
import i18n from "@/lib/i18n";
import sourceKeys from "@/lib/module-ui-source.json";

let revision = 0;
const listeners = new Set<() => void>();
i18n.on("languageChanged loaded", () => {
  revision++;
  listeners.forEach(listener => listener());
});
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => revision;

/** Keep open forms and dialogs mounted while their static copy changes language. */
export function useModuleLocale() {
  useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Static source copy only. Names, saved content, identifiers and API values are never translated. */
export function tr(source: string, values?: Record<string, unknown>): string {
  const key = (sourceKeys as Record<string, string>)[source];
  return key ? String(i18n.t(`moduleUi.${key}`, { defaultValue: source, ...values })) : source;
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(i18n.resolvedLanguage || i18n.language || "en", options).format(value);
}

/** API messages may be English; keep a translated, action-specific fallback. */
export function localizedError(message: unknown, fallback: string): string {
  if (typeof message !== "string" || !message.trim()) return fallback;
  if ((i18n.resolvedLanguage || i18n.language).split("-")[0] === "en") return message;
  return (sourceKeys as Record<string, string>)[message] ? tr(message) : fallback;
}

const enumCopy: Record<string, string> = {
  sent: "Sent", failed: "Failed", pending: "Pending", draft: "Draft", submitted: "Submitted", active: "Active",
  in_review: "In Review", calibration: "Calibration", completed: "Completed",
  cancelled: "Cancelled", scheduled: "Scheduled", open: "Open", done: "Done",
  not_started: "Not Started", in_progress: "In Progress", at_risk: "At Risk",
  identified: "Identified", developing: "Developing", ready: "Ready",
  low: "Low", medium: "Medium", high: "High", critical: "Critical",
  annual: "Annual", quarterly: "Quarterly", mid_year: "Mid-year",
  "360_degree": "360 Degree", probation: "Probation",
  individual: "Individual", team: "Team", company: "Company", department: "Department",
  self: "Self Assessment", manager: "Manager", peer: "Peer",
  admin: "Administrator", hr_admin: "HR Administrator", org_admin: "Organization Administrator",
  employee: "Employee", super_admin: "Super Administrator",
  ready_now: "Ready Now", "1_2_years": "1-2 Years", "3_5_years": "3-5 Years",
};

/** Only documented API enum values, never names or saved free text. */
export function enumLabel(value: string | null | undefined): string {
  return value ? tr(enumCopy[value] || value) : "—";
}
