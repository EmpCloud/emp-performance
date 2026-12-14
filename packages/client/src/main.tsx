import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import App from "./App";
import "./styles/globals.css";
import "./lib/i18n";
import { useAuthStore } from "./lib/auth-store";
import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import { ThemeProvider } from "@/lib/theme";
import { tr, useModuleLocale } from "@/lib/module-translations";

// Restore access through the HttpOnly refresh cookie before protected routes render.
let bootstrap: Promise<void> | undefined;
function SessionBootstrap({ children }: { children: React.ReactNode }) {
  useModuleLocale();
  const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    bootstrap ??= useAuthStore.getState().loadFromStorage();
    bootstrap.then(() => { if (active) setState("ready"); }, () => {
      bootstrap = undefined;
      if (active) setState("error");
    });
    return () => { active = false; };
  }, [attempt]);
  if (state === "loading") return <p role="status">{tr("Loading session…")}</p>;
  if (state === "error") return <div role="alert">{tr("Unable to restore your session.")}{" "}<button onClick={() => {
    setState("loading"); setAttempt((value) => value + 1);
  }}>{tr("Retry")}</button></div>;
  return children;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60 * 1000, retry: 1 },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ConfirmDialogProvider>
            <SessionBootstrap><App /></SessionBootstrap>
          </ConfirmDialogProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              className:
                "!bg-white !text-gray-900 dark:!bg-gray-800 dark:!text-gray-100",
            }}
          />
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </React.StrictMode>
);
