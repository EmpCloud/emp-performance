import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(__dirname, "../.."), "");
  return {
    plugins: [react()],
    envDir: path.resolve(__dirname, "../.."),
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
