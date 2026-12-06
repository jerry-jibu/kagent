import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/auth";
import { getPortalConfig } from "./config";
import { PortalContext } from "./portalContext";
import type { PortalContextValue, PortalRoleView } from "./portalContext";

export function EnterprisePortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const config = useMemo(() => getPortalConfig(), []);
  const [roleView, setRoleView] = useState<PortalRoleView>("end-user");

  const value = useMemo<PortalContextValue>(
    () => ({
      config,
      roleView,
      setRoleView,
      workspacesEnabled: config.enableWorkspaces,
      webIdeEnabled: config.enableWebIde,
      user,
    }),
    [config, roleView, user],
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}
