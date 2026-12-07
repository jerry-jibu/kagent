import type { AppExtensionConfig } from "@/appExtensions";
import { EnterprisePortalProvider } from "./PortalProvider";
import { AdminRouteGuard } from "./components/AdminRouteGuard";
import {
  AdminExecutionsNavItem,
  AdminInstancesNavItem,
  AdminOverviewNavItem,
  AdminWorkspacesNavItem,
  ConnectLocalNavItem,
  MyActivityNavItem,
  MyAgentsNavItem,
} from "./components/PortalNavItem";
import { getPortalConfig } from "./config";
import { EAP_PATHS } from "./paths";
import { ConnectLocalCliPage } from "./pages/ConnectLocalCliPage";
import { ExecutionsPage } from "./pages/ExecutionsPage";
import { HermesEmbeddedPage } from "./pages/HermesEmbeddedPage";
import { InstancesPage } from "./pages/InstancesPage";
import { MyActivityPage } from "./pages/MyActivityPage";
import { MyAgentsPage } from "./pages/MyAgentsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { WorkspacesPage } from "./pages/WorkspacesPage";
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
    {
      key: "eap-admin-overview",
      order: 110,
      path: EAP_PATHS.overview,
      label: "Platform Overview",
      Component: AdminOverviewNavItem,
    },
    {
      key: "eap-admin-instances",
      order: 210,
      path: EAP_PATHS.instances,
      label: "Runtime Instances",
      Component: AdminInstancesNavItem,
    },
    {
      key: "eap-admin-workspaces",
      order: 220,
      path: EAP_PATHS.workspaces,
      label: "Workspaces",
      Component: AdminWorkspacesNavItem,
    },
    {
      key: "eap-admin-executions",
      order: 230,
      path: EAP_PATHS.executions,
      label: "Executions & Audit",
      Component: AdminExecutionsNavItem,
    },
  ],
  routes: [
    { path: EAP_PATHS.myAgents, element: <MyAgentsPage /> },
    { path: EAP_PATHS.hermesEmbedded, element: <HermesEmbeddedPage /> },
    { path: EAP_PATHS.connectLocal, element: <ConnectLocalCliPage /> },
    { path: EAP_PATHS.myActivity, element: <MyActivityPage /> },
    {
      path: EAP_PATHS.overview,
      element: (
        <AdminRouteGuard>
          <OverviewPage />
        </AdminRouteGuard>
      ),
    },
    {
      path: EAP_PATHS.instances,
      element: (
        <AdminRouteGuard>
          <InstancesPage />
        </AdminRouteGuard>
      ),
    },
    {
      path: EAP_PATHS.workspaces,
      element: (
        <AdminRouteGuard>
          <WorkspacesPage />
        </AdminRouteGuard>
      ),
    },
    {
      path: EAP_PATHS.executions,
      element: (
        <AdminRouteGuard>
          <ExecutionsPage />
        </AdminRouteGuard>
      ),
    },
  ],
};
