import type { AppExtensionConfig } from "@/appExtensions";
import { EnterprisePortalProvider } from "./PortalProvider";
import {
  ConnectLocalNavItem,
  MyActivityNavItem,
  MyAgentsNavItem,
} from "./components/PortalNavItem";
import { getPortalConfig } from "./config";
import { EAP_PATHS } from "./paths";
import { ConnectLocalCliPage } from "./pages/ConnectLocalCliPage";
import { HermesEmbeddedPage } from "./pages/HermesEmbeddedPage";
import { MyActivityPage } from "./pages/MyActivityPage";
import { MyAgentsPage } from "./pages/MyAgentsPage";
import { enterprisePortalTheme } from "./theme";

export const enterprisePortalExtension: AppExtensionConfig = {
  id: "enterprise-agent-platform",
  name: "Enterprise AI Workspace",
  branding: {
    appName: getPortalConfig().brandName,
  },
  theme: enterprisePortalTheme,
  providers: [EnterprisePortalProvider],
  navItems: [
    {
      key: "eap-my-agents",
      order: 50,
      path: EAP_PATHS.myAgents,
      label: "My Agents",
      Component: MyAgentsNavItem,
    },
    {
      key: "eap-connect-local",
      order: 60,
      path: EAP_PATHS.connectLocal,
      label: "Connect Local CLI & IDE",
      Component: ConnectLocalNavItem,
    },
    {
      key: "eap-my-activity",
      order: 70,
      path: EAP_PATHS.myActivity,
      label: "My Sessions & Quota",
      Component: MyActivityNavItem,
    },
  ],
  routes: [
    { path: EAP_PATHS.myAgents, element: <MyAgentsPage /> },
    { path: EAP_PATHS.hermesEmbedded, element: <HermesEmbeddedPage /> },
    { path: EAP_PATHS.connectLocal, element: <ConnectLocalCliPage /> },
    { path: EAP_PATHS.myActivity, element: <MyActivityPage /> },
  ],
};
