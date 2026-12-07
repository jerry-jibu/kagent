import { createContext, useContext } from "react";
import type { AuthUser } from "@/auth/types";
import type { PortalMeResponse } from "./api/types";
import { getPortalConfig } from "./config";
import type { PortalConfig } from "./config";

export type PortalRoleView = "end-user" | "admin";

export interface PortalContextValue {
  readonly config: PortalConfig;
  readonly roleView: PortalRoleView;
  readonly setRoleView: (next: PortalRoleView) => void;
  readonly isAdmin: boolean;
  readonly meLoaded: boolean;
  readonly me: PortalMeResponse | null;
  readonly workspacesEnabled: boolean;
  readonly webIdeEnabled: boolean;
  readonly user: AuthUser | null;
}

const DEFAULT_CONFIG = getPortalConfig();

export const PortalContext = createContext<PortalContextValue>({
  config: DEFAULT_CONFIG,
  roleView: "end-user",
  setRoleView: () => {},
  isAdmin: false,
  meLoaded: false,
  me: null,
  workspacesEnabled: DEFAULT_CONFIG.enableWorkspaces,
  webIdeEnabled: DEFAULT_CONFIG.enableWebIde,
  user: null,
});

export function usePortalContext(): PortalContextValue {
  return useContext(PortalContext);
}
