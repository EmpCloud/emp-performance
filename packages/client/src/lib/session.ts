import axios from "axios";

export const API_BASE = import.meta.env.VITE_API_URL || "/api/v1";
let accessToken: string | null = null;
let generation = 0;
let refresh: Promise<string> | null = null;
export function getSessionGeneration() { return generation; }
export function getAccessToken() { return accessToken; }
export function setAccessToken(token: string | null) {
  generation++;
  accessToken = token;
  refresh = null;
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}
export function refreshSession(): Promise<string> {
  if (refresh) return refresh;
  const started = generation;
  const pending = axios.post(`${API_BASE}/auth/refresh-token`, {}, {
    withCredentials: true, timeout: 30000,
  }).then(({ data }) => {
    if (started !== generation) throw new axios.CanceledError("Session changed during refresh");
    if (!data.success || (typeof data.data?.accessToken !== "string" || !data.data.accessToken)) throw new Error("Invalid refresh response");
    accessToken = data.data.accessToken;
    return accessToken!;
  }).catch((error) => {
    if (started !== generation) throw new axios.CanceledError("Session changed during refresh");
    throw error;
  }).finally(() => { if (refresh === pending) refresh = null; });
  refresh = pending;
  return pending;
}
