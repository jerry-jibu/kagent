import { Segmented } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";
import type { PortalRoleView } from "../portalContext";

const END_USER_PATHS: readonly string[] = [
  EAP_PATHS.myAgents,
  EAP_PATHS.hermesEmbedded,
  EAP_PATHS.connectLocal,
  EAP_PATHS.myActivity,
];

const ADMIN_PATHS: readonly string[] = [
  EAP_PATHS.overview,
  EAP_PATHS.instances,
  EAP_PATHS.workspaces,
  EAP_PATHS.executions,
];

/**
 * Switches between the uncluttered End-User workspace (default) and the Admin Console
 * governance pages while navigating safely to the corresponding landing view.
 */
export function PortalRoleSwitch() {
  const navigate = useNavigate();
  const location = useLocation();
  const { roleView, setRoleView, isAdmin, meLoaded } = usePortalContext();

  if (!meLoaded || !isAdmin) {
    return null;
  }

  function handleChange(next: PortalRoleView) {
    const pathname = (location.pathname.replace(/\/+$/, "") || "/").toLowerCase();
    setRoleView(next);
    if (next === "admin" && END_USER_PATHS.includes(pathname)) {
      navigate(EAP_PATHS.overview);
    } else if (next === "end-user" && ADMIN_PATHS.includes(pathname)) {
      navigate(EAP_PATHS.myAgents);
    }
  }

  return (
    <Segmented<PortalRoleView>
      size="small"
      value={roleView}
      onChange={handleChange}
      data-testid="eap-role-switch"
      options={[
        { label: "End-User", value: "end-user" },
        { label: "Admin Console", value: "admin" },
      ]}
    />
  );
}
