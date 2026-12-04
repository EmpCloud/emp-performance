import { create } from "zustand";
import axios from "axios";
import { apiGet } from "@/api/client";
import { getAccessToken, setAccessToken, refreshSession } from "./session";
import type { CanonicalRole } from "@emp-performance/shared";
import { sanitizeEmpCloudReturnUrl } from "./sso-return-url";

export interface AuthUser {
  id: number;
  empcloudUserId: number;
  empcloudOrgId: number;
  orgId: number;
  performanceProfileId: string | null;
  role: CanonicalRole;
  email: string;
  firstName: string;
  lastName: string;
  orgName: string;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  login: (user: AuthUser, tokens: { accessToken: string }) => void;
  logout: () => void;
  loadFromStorage: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,

  login: (user, tokens) => {
    setAccessToken(tokens.accessToken);
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    set({
      user: { ...user, id: user.empcloudUserId, orgId: user.empcloudOrgId },
      accessToken: tokens.accessToken,
      isAuthenticated: true,
    });
  },

  logout: async () => {
    setAccessToken(null);
    localStorage.removeItem("user");
    localStorage.removeItem("sso_source");
    localStorage.removeItem("empcloud_return_url");
    set({ user: null, accessToken: null, isAuthenticated: false });
    const base = (import.meta as any).env?.VITE_API_URL || "/api/v1";
    try {
      await fetch(`${base}/auth/logout`, {
        method: "POST", credentials: "include", keepalive: true,
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      // Local teardown is complete even if the server cannot be reached.
    }
    window.location.href = "/login";
  },

  loadFromStorage: async () => {
    setAccessToken(null);
    localStorage.removeItem("user");
    // SSO establishes its own session; avoid rotating an unrelated old cookie.
    if (new URLSearchParams(window.location.search).has("sso_token")) return;
    try {
      const token = await refreshSession();
      const result = await apiGet<Omit<AuthUser, "id" | "orgId">>("/auth/me");
      if (!result.data) throw new Error("Missing session identity");
      const user = { ...result.data, id: result.data.empcloudUserId, orgId: result.data.empcloudOrgId };
      set({ user, accessToken: token, isAuthenticated: true });
    } catch (error) {
      setAccessToken(null);
      if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) return;
      throw error;
    }
  },
}));

/**
 * Extract the SSO token from the URL query string (if present).
 * Returns the raw token string, or null if not found.
 * The token will be exchanged server-side by SSOGate — we no longer
 * store the EMP Cloud RS256 JWT directly.
 */
export function extractSSOToken(): string | null {
  const params = new URLSearchParams(window.location.search);
  const ssoToken = params.get("sso_token");
  if (!ssoToken) return null;

  // Mark that this session came from EMP Cloud SSO
  localStorage.setItem('sso_source', 'empcloud');
  const returnUrl = sanitizeEmpCloudReturnUrl(params.get("return_url"));
  localStorage.setItem("empcloud_return_url", returnUrl);

  // Clean the URL immediately so the token doesn't linger
  const url = new URL(window.location.href);
  url.searchParams.delete("sso_token");
  url.searchParams.delete("return_url");
  window.history.replaceState({}, "", url.pathname + url.hash);

  return ssoToken;
}

/**
 * Handle SSO token from EmpCloud redirect.
 * Called by SSOGate in App.tsx.
 */
export function handleSSOToken(token: string): string {
  return token;
}

// Convenience helpers (non-hook)
export function getUser(): AuthUser | null {
  return useAuthStore.getState().user;
}
export function getToken(): string | null {
  return getAccessToken();
}

export function isLoggedIn(): boolean {
  return !!getToken();
}
