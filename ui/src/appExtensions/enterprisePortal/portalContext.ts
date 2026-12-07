import { createContext, useContext } from "react";
import type { AuthUser } from "@/auth/types";
import type { PortalScope } from "./api/types";
import { getPortalConfig } from "./config";
import type { PortalConfig } from "./config";

export type PortalRoleView = "end-user" | "admin";

export type PortalMeStatus = "loading" | "ready" | "error" | "mock";

export interface PortalContextValue {
  readonly config: PortalConfig;
  readonly roleView: PortalRoleView;
  readonly setRoleView: (next: PortalRoleView) => void;
  readonly meStatus: PortalMeStatus;
  readonly meLoaded: boolean;
  readonly isAdmin: boolean;
  readonly listScope: PortalScope | undefined;
  readonly workspacesEnabled: boolean;
  readonly webIdeEnabled: boolean;
  readonly user: AuthUser | null;
}

const DEFAULT_CONFIG = getPortalConfig();

export const PortalContext = createContext<PortalContextValue>({
  config: DEFAULT_CONFIG,
  roleView: "end-user",
  setRoleView: () => {},
  meStatus: "loading",
  meLoaded: false,
  isAdmin: false,
  listScope: undefined,
  workspacesEnabled: DEFAULT_CONFIG.enableWorkspaces,
  webIdeEnabled: DEFAULT_CONFIG.enableWebIde,
  user: null,
});

export function usePortalContext(): PortalContextValue {
  return useContext(PortalContext);
}
