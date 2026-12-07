import type { ReactNode } from "react";
import { Menu } from "antd";
import {
  Activity,
  Bot,
  FolderGit2,
  LayoutDashboard,
  ScrollText,
  Server,
  Terminal,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useThemeMode } from "@/appExtensions";
import type { ExtensionNavItemProps } from "@/appExtensions";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";
import type { PortalRoleView } from "../portalContext";

interface PortalNavRowProps extends ExtensionNavItemProps {
  itemKey: string;
  path: string;
  label: string;
  icon: ReactNode;
  minRole?: PortalRoleView;
  requiresWorkspaces?: boolean;
}

function PortalNavRow({
  isActive,
  collapsed,
  itemKey,
  path,
  label,
  icon,
  minRole = "end-user",
  requiresWorkspaces = false,
}: PortalNavRowProps) {
  const { mode } = useThemeMode();
  const navigate = useNavigate();
  const { roleView, isAdmin, meLoaded, workspacesEnabled } = usePortalContext();

  if (minRole === "admin" && (!meLoaded || !isAdmin || roleView !== "admin")) return null;
  if (requiresWorkspaces && !workspacesEnabled) return null;

  return (
    <Menu
      theme={mode === "light" ? "light" : "dark"}
      mode="inline"
      inlineCollapsed={collapsed}
      selectedKeys={isActive ? [itemKey] : []}
      css={{ borderInlineEnd: "none" }}
      onClick={({ domEvent }) => {
        if ((domEvent.target as HTMLElement).closest("a")) return;
        navigate(path);
      }}
      items={[
        {
          key: itemKey,
          icon,
          label: (
            <Link to={path} css={{ color: "inherit" }}>
              {label}
            </Link>
          ),
          "data-testid": `nav-${itemKey}`,
        },
      ]}
    />
  );
}

export function MyAgentsNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-my-agents"
      path={EAP_PATHS.myAgents}
      label="My Agents"
      icon={<Bot size={16} />}
    />
  );
}

export function ConnectLocalNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-connect-local"
      path={EAP_PATHS.connectLocal}
      label="Connect Local CLI & IDE"
      icon={<Terminal size={16} />}
    />
  );
}

export function MyActivityNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-my-activity"
      path={EAP_PATHS.myActivity}
      label="My Sessions & Quota"
      icon={<Activity size={16} />}
    />
  );
}

export function AdminOverviewNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-admin-overview"
      path={EAP_PATHS.overview}
      label="Platform Overview"
      icon={<LayoutDashboard size={16} />}
      minRole="admin"
    />
  );
}

export function AdminInstancesNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-admin-instances"
      path={EAP_PATHS.instances}
      label="Runtime Instances"
      icon={<Server size={16} />}
      minRole="admin"
    />
  );
}

export function AdminWorkspacesNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-admin-workspaces"
      path={EAP_PATHS.workspaces}
      label="Workspaces"
      icon={<FolderGit2 size={16} />}
      minRole="admin"
      requiresWorkspaces
    />
  );
}

export function AdminExecutionsNavItem(props: ExtensionNavItemProps) {
  return (
    <PortalNavRow
      {...props}
      itemKey="eap-admin-executions"
      path={EAP_PATHS.executions}
      label="Executions & Audit"
      icon={<ScrollText size={16} />}
      minRole="admin"
    />
  );
}
