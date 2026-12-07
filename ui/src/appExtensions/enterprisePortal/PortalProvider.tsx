import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/auth";
import { fetchPortalMe } from "./api/client";
import { MOCK_ME } from "./api/fixtures";
import type { PortalMeResponse } from "./api/types";
import { getPortalConfig } from "./config";
import { PortalContext } from "./portalContext";
import type { PortalContextValue, PortalRoleView } from "./portalContext";

export function EnterprisePortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const config = useMemo(() => getPortalConfig(), []);
  const [roleView, setRoleViewState] = useState<PortalRoleView>("end-user");
  const [me, setMe] = useState<PortalMeResponse | null>(() => (config.mockMode ? MOCK_ME : null));
  const [isAdmin, setIsAdmin] = useState<boolean>(() => config.mockMode);
  const [meLoaded, setMeLoaded] = useState<boolean>(() => config.mockMode);

  useEffect(() => {
    if (config.mockMode) return;
    let active = true;

    fetchPortalMe(config.eapBaseUrl)
      .then((res) => {
        if (!active) return;
        const admin = Boolean(res.is_admin);
        setMe(res);
        setIsAdmin(admin);
        setMeLoaded(true);
        if (!admin) {
          setRoleViewState("end-user");
        }
      })
      .catch(() => {
        if (!active) return;
        setMe(null);
        setIsAdmin(false);
        setMeLoaded(true);
        setRoleViewState("end-user");
      });

    return () => {
      active = false;
    };
  }, [config.eapBaseUrl, config.mockMode]);

  const setRoleView = useCallback(
    (next: PortalRoleView) => {
      if (next === "admin" && (!meLoaded || !isAdmin)) {
        setRoleViewState("end-user");
        return;
      }
      setRoleViewState(next);
    },
    [isAdmin, meLoaded],
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      config,
      roleView: meLoaded && isAdmin ? roleView : "end-user",
      setRoleView,
      isAdmin,
      meLoaded,
      me,
      workspacesEnabled: config.enableWorkspaces,
      webIdeEnabled: config.enableWebIde,
      user,
    }),
    [config, isAdmin, me, meLoaded, roleView, setRoleView, user],
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}
