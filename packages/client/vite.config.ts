import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig(({ mode }) => {
  const envDir = path.resolve(__dirname, "../..");
  const env = { ...loadEnv(mode, envDir, ["VITE_", "API_PROXY_TARGET"]), ...process.env };
  const apiUrl = env.VITE_API_URL || "/api/v1";
  if (mode === "production" && !/^\/(?!\/)/.test(apiUrl)) {
    let secure = false;
    try { const url = new URL(apiUrl); secure = url.protocol === "https:" && !url.username && !url.password; } catch {}
    if (!secure) throw new Error("Production VITE_API_URL must use HTTPS or a same-origin path");
  }
  return {
    plugins: [react()],
    envDir,
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@shared": path.resolve(__dirname, "../shared/src"),
      },
    },
    server: {
      port: 5177,
      allowedHosts: true,
      proxy: {
        "/api": {
          target: env.API_PROXY_TARGET || "http://localhost:4300",
          changeOrigin: true,
          cookieDomainRewrite: "",
          // In opt-in remote development, Host and Origin must both describe
          // the upstream so cookie-backed login/refresh passes its origin check.
          headers: env.API_PROXY_TARGET
            ? { origin: new URL(env.API_PROXY_TARGET).origin }
            : undefined,
        },
      },
    },
  };
});
