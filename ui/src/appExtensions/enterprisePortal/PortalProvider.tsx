import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/auth";
import { getPortalConfig } from "./config";
import { PortalContext } from "./portalContext";
import type { PortalContextValue, PortalRoleView } from "./portalContext";

const ROLE_STORAGE_KEY = "eap.portalRoleView";

function readStoredRoleView(): PortalRoleView {
  try {
    if (typeof window !== "undefined") {
      const stored = window.sessionStorage.getItem(ROLE_STORAGE_KEY);
      if (stored === "admin" || stored === "end-user") {
        return stored;
      }
    }
  } catch {
    // Ignore storage access failures in restricted browser contexts.
  }
  return "end-user";
}

export function EnterprisePortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const config = useMemo(() => getPortalConfig(), []);
  const [roleView, setRoleViewState] = useState<PortalRoleView>(readStoredRoleView);

  const setRoleView = useCallback((next: PortalRoleView) => {
    setRoleViewState(next);
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(ROLE_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage write failures.
    }
  }, []);

  const value = useMemo<PortalContextValue>(
    () => ({
      config,
      roleView,
      setRoleView,
      workspacesEnabled: config.enableWorkspaces,
      webIdeEnabled: config.enableWebIde,
      user,
    }),
    [config, roleView, setRoleView, user],
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}
