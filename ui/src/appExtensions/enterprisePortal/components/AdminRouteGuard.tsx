import { useEffect } from "react";
import type { ReactNode } from "react";
import { Alert, Button, Card, Spin } from "antd";
import { Link } from "react-router-dom";
import { PageFrame } from "@/components/Structure/PageFrame";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";

/**
 * Blocks unauthorized rendering (and data fetching) of Admin Console routes.
 * Fails closed while `/eap/api/v1/me` is in flight or returns `is_admin: false` / an error.
 */
export function AdminRouteGuard({ children }: { children: ReactNode }) {
  const { isAdmin, meLoaded, roleView, setRoleView } = usePortalContext();

  useEffect(() => {
    if (meLoaded && isAdmin) {
      setRoleView("admin");
    }
  }, [isAdmin, meLoaded, setRoleView]);

  if (!meLoaded) {
    return (
      <PageFrame title="Admin Console" description="Verifying administrator permissions…">
        <div
          data-testid="eap-admin-guard-loading"
          css={{ display: "flex", justifyContent: "center", padding: "48px 0" }}
        >
          <Spin />
        </div>
      </PageFrame>
    );
  }

  if (!isAdmin) {
    return (
      <PageFrame
        title="Admin Console Access Restricted"
        description="Administrator privileges are required to view tenant-wide platform management pages."
      >
        <Card size="small" data-testid="eap-admin-guard-blocked">
          <Alert
            type="warning"
            showIcon
            title="Administrator access required"
            description="Your account does not belong to an authorized platform administrator group. Return to My Agents to manage your own workspaces and assistants."
            action={
              <Link to={EAP_PATHS.myAgents}>
                <Button type="primary" size="small" data-testid="eap-admin-guard-back">
                  Return to My Agents
                </Button>
              </Link>
            }
          />
        </Card>
      </PageFrame>
    );
  }

  if (roleView !== "admin") {
    return (
      <PageFrame title="Admin Console" description="Opening Admin Console…">
        <div
          data-testid="eap-admin-guard-loading"
          css={{ display: "flex", justifyContent: "center", padding: "48px 0" }}
        >
          <Spin />
        </div>
      </PageFrame>
    );
  }

  return <>{children}</>;
}
