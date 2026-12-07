import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/auth";
import { fetchPortalMe } from "./api/client";
import type { PortalScope } from "./api/types";
import { getPortalConfig } from "./config";
import { isLoginRoute } from "./paths";
import { PortalContext } from "./portalContext";
import type { PortalContextValue, PortalRoleView } from "./portalContext";

type PortalMeState =
  | { readonly status: "loading" }
  | { readonly status: "mock" }
  | { readonly status: "ready"; readonly isAdmin: boolean }
  | { readonly status: "error" };

export function EnterprisePortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const config = useMemo(() => getPortalConfig(), []);
  const [roleView, setRoleViewState] = useState<PortalRoleView>("end-user");
  const [meState, setMeState] = useState<PortalMeState>(() =>
    config.mockMode ? { status: "mock" } : { status: "loading" },
  );

  useEffect(() => {
    if (config.mockMode || isLoginRoute()) return;
    let active = true;

    fetchPortalMe(config.eapBaseUrl)
      .then((res) => {
        if (!active) return;
        const admin = res.is_admin === true;
        setMeState({ status: "ready", isAdmin: admin });
        if (!admin) {
          setRoleViewState("end-user");
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        console.warn(
          "[enterprise-portal] failed to fetch /eap/api/v1/me; locking portal to end-user view",
          err,
        );
        setMeState({ status: "error" });
        setRoleViewState("end-user");
      });

    return () => {
      active = false;
    };
  }, [config.eapBaseUrl, config.mockMode]);

  const meStatus = meState.status;
  const meLoaded = meStatus !== "loading";
  const isAdmin = meState.status === "mock" || (meState.status === "ready" && meState.isAdmin);

  const setRoleView = useCallback(
    (next: PortalRoleView) => {
      if (next === "admin" && !isAdmin) {
        setRoleViewState("end-user");
        return;
      }
      setRoleViewState(next);
    },
    [isAdmin],
  );

  const value = useMemo<PortalContextValue>(() => {
    const effectiveRoleView: PortalRoleView = isAdmin ? roleView : "end-user";
    const listScope: PortalScope | undefined =
      isAdmin && effectiveRoleView === "admin" ? "tenant" : undefined;

    return {
      config,
      roleView: effectiveRoleView,
      setRoleView,
      meStatus,
      meLoaded,
      isAdmin,
      listScope,
      workspacesEnabled: config.enableWorkspaces,
      webIdeEnabled: config.enableWebIde,
      user,
    };
  }, [config, isAdmin, meLoaded, meStatus, roleView, setRoleView, user]);

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}
