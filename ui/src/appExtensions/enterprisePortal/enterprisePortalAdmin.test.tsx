import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@emotion/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAppTheme } from "@/appExtensions";
import {
  MOCK_AGENTFS_HEALTH,
  MOCK_AUDIT,
  MOCK_EXECUTIONS,
  MOCK_INSTANCES,
  MOCK_KAGENT_DISCOVERY,
  MOCK_OVERVIEW,
  MOCK_QUOTA_LEDGER,
  MOCK_WORKSPACES,
  MOCK_WORKSPACE_BINDINGS,
} from "./api/fixtures";
import type { InstanceView, PortalMeResponse } from "./api/types";
import {
  AdminExecutionsNavItem,
  AdminInstancesNavItem,
  AdminOverviewNavItem,
  AdminWorkspacesNavItem,
  MyAgentsNavItem,
} from "./components/PortalNavItem";
import { enterprisePortalExtension } from "./enterprisePortalExtension";
import { EAP_PATHS } from "./paths";
import { EnterprisePortalProvider } from "./PortalProvider";
import { enterprisePortalTheme } from "./theme";

const ADMIN_ME: PortalMeResponse = {
  tenant_id: "default",
  principal_id: "sub-admin-001",
  is_admin: true,
};

const USER_ME: PortalMeResponse = {
  tenant_id: "default",
  principal_id: "sub-user-002",
  is_admin: false,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderAdminPortal(entry: string, includeNavSidebar = false) {
  const theme = resolveAppTheme([enterprisePortalTheme], "light");
  const navProps = { collapsed: false, isActive: false };

  return render(
    <ThemeProvider theme={theme}>
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={[entry]}>
          <EnterprisePortalProvider>
            {includeNavSidebar ? (
              <nav data-testid="test-eap-nav">
                <MyAgentsNavItem {...navProps} />
                <AdminOverviewNavItem {...navProps} />
                <AdminInstancesNavItem {...navProps} />
                <AdminWorkspacesNavItem {...navProps} />
                <AdminExecutionsNavItem {...navProps} />
              </nav>
            ) : null}
            <Routes>
              {(enterprisePortalExtension.routes ?? []).map((route) => (
                <Route key={route.path} path={route.path} element={route.element} />
              ))}
            </Routes>
          </EnterprisePortalProvider>
        </MemoryRouter>
      </SWRConfig>
    </ThemeProvider>,
  );
}

describe("enterprisePortal Admin Console (T6.2 & Unified Auth RBAC)", () => {
  beforeEach(() => {
    window.environmentVariables = { ENABLE_MOCK_UI: "false" };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    delete window.environmentVariables;
    window.sessionStorage.clear();
  });

  it("renders Platform Overview KPIs with ?scope=tenant, capabilities, discovery, and keeps Workspaces P1 disabled by default", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/overview")) {
        return jsonResponse(MOCK_OVERVIEW);
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return jsonResponse(MOCK_KAGENT_DISCOVERY);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.overview);

    await waitFor(() => {
      expect(screen.getByTestId("eap-kpi-instances")).toHaveTextContent("2");
      expect(screen.getByTestId("eap-discovery-card")).toHaveTextContent("claude-deepseek");
    });
    expect(screen.getByTestId("eap-kpi-always-on")).toHaveTextContent("1 / 10");
    expect(screen.getByTestId("eap-kpi-executions")).toHaveTextContent("2");
    expect(screen.getByTestId("eap-kpi-workspaces")).toHaveTextContent("Disabled (P1)");
    expect(screen.getByTestId("eap-capabilities-card")).toHaveTextContent(
      "Hermes Always-On Agent",
    );
    expect(requestedUrls).toContain("/eap/api/v1/overview?scope=tenant");
    expect(requestedUrls).not.toContain("/eap/api/v1/overview");
  });

  it("renders '—' KPI fallback and explicit Retry banner when Overview BFF fails", async () => {
    let attempts = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/overview")) {
        attempts += 1;
        if (attempts === 1) {
          return jsonResponse({ error: "unavailable", message: "Overview BFF offline" }, 503);
        }
        return jsonResponse(MOCK_OVERVIEW);
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return jsonResponse(MOCK_KAGENT_DISCOVERY);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.overview);

    const errBanner = await screen.findByTestId("eap-overview-error");
    expect(errBanner).toHaveTextContent("Overview BFF offline");
    expect(screen.getByTestId("eap-kpi-instances")).toHaveTextContent("—");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByTestId("eap-kpi-instances")).toHaveTextContent("2");
    });
  });

  it("uses ?scope=tenant on InstancesPage, enforces Hermes always_on lock, supports Wake and forced-disconnect Restart, disables Restart on DEGRADED_READONLY, and shows Details drawer", async () => {
    const instances: InstanceView[] = [
      MOCK_INSTANCES[0],
      {
        ...MOCK_INSTANCES[0],
        id: "inst-claude-suspended",
        runtime_type: "claude",
        actor_name: "claude-default-dev-user-suspended",
        status: "SUSPENDED",
        lifecycle: {
          ...MOCK_INSTANCES[0].lifecycle!,
          instance_id: "inst-claude-suspended",
          lifecycle_policy: "idle_suspend",
          idle_timeout_seconds: 1800,
        },
      },
      {
        ...MOCK_INSTANCES[0],
        id: "inst-codex-degraded",
        runtime_type: "codex",
        actor_name: "codex-default-dev-user-degraded",
        status: "DEGRADED_READONLY",
        lifecycle: {
          ...MOCK_INSTANCES[0].lifecycle!,
          instance_id: "inst-codex-degraded",
          lifecycle_policy: "idle_suspend",
          idle_timeout_seconds: 900,
        },
      },
    ];

    const requestedUrls: string[] = [];
    const postedUrls: { url: string; body?: string }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (init?.method === "POST") {
        postedUrls.push({
          url,
          body: typeof init.body === "string" ? init.body : undefined,
        });
        if (url.includes("/wake")) {
          return jsonResponse({ ...instances[1], status: "READY" });
        }
        if (url.includes("/restart")) {
          return jsonResponse({
            status: "restarting",
            instance_id: MOCK_INSTANCES[0].id,
            runtime_type: "hermes",
          });
        }
        return jsonResponse(instances[0]);
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(instances);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.instances);

    expect(
      await screen.findByTestId("eap-instance-restart-inst-codex-degraded"),
    ).toBeDisabled();
    expect(requestedUrls).toContain("GET /eap/api/v1/instances?scope=tenant");

    // Forced-disconnect uses the existing POST /eap/api/v1/instances/{id}/restart endpoint.
    fireEvent.click(screen.getByTestId(`eap-instance-restart-${MOCK_INSTANCES[0].id}`));
    await waitFor(() => {
      expect(
        postedUrls.some((call) =>
          call.url.endsWith(`/eap/api/v1/instances/${MOCK_INSTANCES[0].id}/restart`),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByTestId("eap-instance-wake-inst-claude-suspended"));
    await waitFor(() => {
      expect(
        postedUrls.some((call) =>
          call.url.includes("/eap/api/v1/instances/inst-claude-suspended/wake"),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByTestId("eap-provision-instance-btn"));
    expect(await screen.findByTestId("eap-provision-hermes-lock")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("eap-provision-submit-btn"));
    await waitFor(() => {
      const provisionCall = postedUrls.find(
        (call) => call.url.endsWith("/eap/api/v1/instances") && call.body !== undefined,
      );
      expect(provisionCall).toBeDefined();
      const parsed = JSON.parse(provisionCall!.body!) as Record<string, unknown>;
      expect(parsed.runtime_type).toBe("hermes");
      expect(parsed.lifecycle_policy).toBe("always_on");
      expect(parsed).not.toHaveProperty("idle_timeout_seconds");
    });

    fireEvent.click(screen.getByTestId(`eap-instance-policy-${MOCK_INSTANCES[0].id}`));
    expect(await screen.findByTestId("eap-hermes-policy-lock")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel" })[0]);

    fireEvent.click(screen.getByTestId(`eap-instance-details-${MOCK_INSTANCES[0].id}`));
    expect(await screen.findByTestId("eap-instance-detail-drawer")).toHaveTextContent(
      "hermes-data-default-dev-user",
    );
  });

  it("uses ?scope=tenant on ExecutionsPage, parses quotas/ledger summary shape, ingests metered usage, and filters Audit events", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/executions")) {
        return jsonResponse(MOCK_EXECUTIONS);
      }
      if (url.includes("/eap/api/v1/quotas/ledger")) {
        return jsonResponse({
          summary: MOCK_QUOTA_LEDGER.quota,
          entries: MOCK_QUOTA_LEDGER.entries,
        });
      }
      if (url.includes("/eap/api/v1/audit")) {
        return jsonResponse({ entries: MOCK_AUDIT });
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(MOCK_INSTANCES);
      }
      if (url.includes("/eap/api/v1/usage/ingest") && init?.method === "POST") {
        return jsonResponse(
          { execution: MOCK_EXECUTIONS[0], quota: MOCK_QUOTA_LEDGER.quota },
          201,
        );
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.executions);

    await waitFor(() => {
      expect(screen.getByTestId("eap-exec-quota-slots")).toHaveTextContent("1 / 10");
    });
    expect(screen.getByTestId("eap-exec-ledger-balance")).toHaveTextContent("1");
    expect(requestedUrls).toContain("GET /eap/api/v1/executions?scope=tenant");
    expect(requestedUrls).toContain("GET /eap/api/v1/instances?scope=tenant");

    fireEvent.click(screen.getByTestId("eap-record-usage-btn"));
    fireEvent.click(await screen.findByTestId("eap-usage-submit-btn"));
    await waitFor(() => {
      expect(
        requestedUrls.some((u) => u.startsWith("POST ") && u.includes("/eap/api/v1/usage/ingest")),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("tab", { name: /Audit Trail/i }));
    const filterInput = await screen.findByTestId("eap-audit-filter-input");
    fireEvent.change(filterInput, { target: { value: "ALWAYS_ON_AUTO_HEAL" } });
    fireEvent.click(screen.getByTestId("eap-audit-filter-apply"));

    await waitFor(() => {
      expect(
        requestedUrls.some((u) =>
          u.includes("/eap/api/v1/audit?limit=50&event_type=ALWAYS_ON_AUTO_HEAL"),
        ),
      ).toBe(true);
    });
  });

  it("skips all Workspace API requests when KAGENT_UI_EXTENSION_ENABLE_WORKSPACES is false", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.workspaces);

    expect(await screen.findByTestId("eap-workspaces-disabled")).toBeInTheDocument();
    expect(requestedUrls).toEqual(["/eap/api/v1/me"]);
  });

  it("uses ?scope=tenant and enforces ADR-015 client-side /data guard in WorkspacesPage when Workspaces feature flag is enabled", async () => {
    window.environmentVariables = {
      ENABLE_MOCK_UI: "false",
      KAGENT_UI_EXTENSION_ENABLE_WORKSPACES: "true",
    };

    const requestedUrls: string[] = [];
    const bindBodies: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/workspaces/backend-health")) {
        return jsonResponse(MOCK_AGENTFS_HEALTH);
      }
      if (url.includes("/bindings") && init?.method === "POST") {
        bindBodies.push(JSON.parse(String(init.body)));
        return jsonResponse(MOCK_WORKSPACE_BINDINGS[0], 201);
      }
      if (url.includes("/bindings")) {
        return jsonResponse(MOCK_WORKSPACE_BINDINGS);
      }
      if (url.includes("/eap/api/v1/workspaces")) {
        return jsonResponse(MOCK_WORKSPACES);
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(MOCK_INSTANCES);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.workspaces);

    expect(await screen.findByTestId("eap-agentfs-health")).toHaveTextContent("Healthy");
    expect(requestedUrls).toContain("GET /eap/api/v1/workspaces?scope=tenant");
    expect(requestedUrls).toContain("GET /eap/api/v1/instances?scope=tenant");

    fireEvent.click(await screen.findByTestId("eap-bind-workspace-btn"));

    const mountInput = await screen.findByTestId("eap-bind-mount-path-input");
    fireEvent.change(mountInput, { target: { value: "/data/hermes" } });

    expect(await screen.findByTestId("eap-adr015-error")).toHaveTextContent("ADR-015");
    expect(screen.getByTestId("eap-bind-submit-btn")).toBeDisabled();

    fireEvent.change(mountInput, { target: { value: "/workspace/code" } });
    await waitFor(() => {
      expect(screen.queryByTestId("eap-adr015-error")).not.toBeInTheDocument();
      expect(screen.getByTestId("eap-bind-submit-btn")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId("eap-bind-submit-btn"));
    await waitFor(() => {
      expect(bindBodies).toHaveLength(1);
      expect((bindBodies[0] as { mount_path: string }).mount_path).toBe("/workspace/code");
    });
  });

  it("reveals PortalRoleSwitch and Admin nav for verified admins without persisting to sessionStorage", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(MOCK_INSTANCES);
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return jsonResponse(MOCK_KAGENT_DISCOVERY);
      }
      if (url.includes("/eap/api/v1/overview")) {
        return jsonResponse(MOCK_OVERVIEW);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.myAgents, true);

    expect(screen.getByTestId("nav-eap-my-agents")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-instances")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-executions")).not.toBeInTheDocument();

    fireEvent.click(await screen.findByText("Admin Console"));

    expect(await screen.findByTestId("eap-admin-overview-page")).toBeInTheDocument();
    expect(window.sessionStorage.getItem("eap.portalRoleView")).toBeNull();
    expect(screen.getByTestId("nav-eap-admin-overview")).toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-admin-instances")).toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-admin-executions")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
    expect(requestedUrls).toContain("/eap/api/v1/overview?scope=tenant");

    // Switching back to End-User navigates back to My Agents and hides Admin nav items.
    fireEvent.click(screen.getByText("End-User"));
    expect(await screen.findByTestId("eap-my-agents-page")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
  });

  it("filters by dsh-web runtime with ?scope=tenant and provisions dsh-web defaulting to always_on while allowing idle_suspend", async () => {
    const requestedUrls: string[] = [];
    const postedBodies: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (init?.method === "POST" && url.endsWith("/eap/api/v1/instances")) {
        postedBodies.push(JSON.parse(String(init.body)));
        return jsonResponse(
          {
            ...MOCK_INSTANCES[0],
            id: "inst-dsh-web-1",
            runtime_type: "dsh-web",
            actor_name: "dsh-web-default-dev-user-01",
            status: "PROVISIONING",
            lifecycle: {
              ...MOCK_INSTANCES[0].lifecycle!,
              instance_id: "inst-dsh-web-1",
              lifecycle_policy: "idle_suspend",
              idle_timeout_seconds: 1800,
            },
          },
          201,
        );
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(MOCK_INSTANCES);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.instances);

    const filterSegmented = await screen.findByTestId("eap-instances-runtime-filter");
    fireEvent.click(within(filterSegmented).getByText("dsh-web"));
    await waitFor(() => {
      expect(
        requestedUrls.some((u) =>
          u.includes("/eap/api/v1/instances?runtime_type=dsh-web&scope=tenant"),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByTestId("eap-provision-instance-btn"));
    const runtimeSegmented = await screen.findByTestId("eap-provision-runtime-select");
    fireEvent.click(within(runtimeSegmented).getByText("dsh-web"));
    expect(screen.queryByTestId("eap-provision-hermes-lock")).not.toBeInTheDocument();

    const policySegmented = screen.getByTestId("eap-provision-policy-select");
    expect(
      within(policySegmented).getByText("always_on").closest("label")?.querySelector("input"),
    ).toBeChecked();

    fireEvent.click(within(policySegmented).getByText("idle_suspend"));
    fireEvent.click(screen.getByTestId("eap-provision-submit-btn"));

    await waitFor(() => {
      expect(postedBodies).toEqual([
        {
          runtime_type: "dsh-web",
          lifecycle_policy: "idle_suspend",
          idle_timeout_seconds: 1800,
        },
      ]);
    });
  });

  it.each([
    ["overview", EAP_PATHS.overview, "eap-admin-overview-page"],
    ["instances", EAP_PATHS.instances, "eap-admin-instances-page"],
    ["workspaces", EAP_PATHS.workspaces, "eap-admin-workspaces-page"],
    ["executions", EAP_PATHS.executions, "eap-admin-executions-page"],
  ])(
    "blocks direct navigation to %s route for non-admin users without firing admin API calls",
    async (_label, adminPath, pageTestId) => {
      window.environmentVariables = {
        ENABLE_MOCK_UI: "false",
        KAGENT_UI_EXTENSION_ENABLE_WORKSPACES: "true",
      };
      window.sessionStorage.setItem("eap.portalRoleView", "admin");
      const requestedUrls: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes("/eap/api/v1/me")) {
          return jsonResponse(USER_ME);
        }
        return jsonResponse({}, 404);
      });

      renderAdminPortal(adminPath, true);

      const blocked = await screen.findByTestId("eap-admin-guard-blocked");
      expect(blocked).toBeInTheDocument();
      expect(screen.getByTestId("eap-admin-guard-back").closest("a")).toHaveAttribute(
        "href",
        EAP_PATHS.myAgents,
      );
      expect(screen.queryByTestId(pageTestId)).not.toBeInTheDocument();
      expect(screen.queryByTestId("eap-role-switch")).not.toBeInTheDocument();
      expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
      expect(requestedUrls).toEqual(["/eap/api/v1/me"]);
    },
  );

  it("blocks direct navigation to admin routes when is_admin is a non-boolean string 'false'", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse({
          tenant_id: "default",
          principal_id: "sub-string-false",
          is_admin: "false",
        });
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.overview, true);

    expect(await screen.findByTestId("eap-admin-guard-blocked")).toBeInTheDocument();
    expect(screen.queryByTestId("eap-admin-overview-page")).not.toBeInTheDocument();
    expect(requestedUrls).toEqual(["/eap/api/v1/me"]);
  });

  it("navigates back to My Agents from mixed-case admin paths like /EAP/overview when switching to End-User", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/overview")) {
        return jsonResponse(MOCK_OVERVIEW);
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return jsonResponse(MOCK_KAGENT_DISCOVERY);
      }
      if (url.includes("/eap/api/v1/instances")) {
        return jsonResponse(MOCK_INSTANCES);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal("/EAP/overview", true);

    expect(await screen.findByTestId("eap-admin-overview-page")).toBeInTheDocument();

    fireEvent.click(screen.getByText("End-User"));
    expect(await screen.findByTestId("eap-my-agents-page")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
  });

  it("blocks direct navigation to admin routes while /eap/api/v1/me is pending and fails closed on error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let resolveMe!: (response: Response) => void;
    const pendingMe = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });
    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return pendingMe;
      }
      return Promise.resolve(jsonResponse({}, 404));
    });

    renderAdminPortal(EAP_PATHS.overview, true);

    expect(screen.getByTestId("eap-admin-guard-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("eap-admin-overview-page")).not.toBeInTheDocument();
    expect(requestedUrls).toEqual(["/eap/api/v1/me"]);

    resolveMe(jsonResponse({ error: "internal", message: "db error" }, 500));

    expect(await screen.findByTestId("eap-admin-guard-blocked")).toBeInTheDocument();
    expect(screen.queryByTestId("eap-admin-overview-page")).not.toBeInTheDocument();
    expect(requestedUrls).toEqual(["/eap/api/v1/me"]);
  });

  it("keeps end-user MyActivityPage caller-scoped (no ?scope=tenant) even for admin users", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse(ADMIN_ME);
      }
      if (url.includes("/eap/api/v1/overview")) {
        return jsonResponse(MOCK_OVERVIEW);
      }
      if (url.includes("/eap/api/v1/executions")) {
        return jsonResponse(MOCK_EXECUTIONS);
      }
      return jsonResponse({}, 404);
    });

    renderAdminPortal(EAP_PATHS.myActivity);

    await waitFor(() => {
      expect(screen.getByTestId("eap-my-quota-tile")).toHaveTextContent("1 / 10");
    });
    expect(requestedUrls).toContain("/eap/api/v1/overview");
    expect(requestedUrls).toContain("/eap/api/v1/executions");
    expect(requestedUrls.some((u) => u.includes("scope=tenant"))).toBe(false);
  });

  it("triggers startReauthentication and fails closed when /eap/api/v1/me returns 401 on an admin route", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const originalLocation = Object.getOwnPropertyDescriptor(window, "location");
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        pathname: EAP_PATHS.instances,
        search: "",
        hash: "",
        replace,
      },
    });
    window.environmentVariables = {
      ENABLE_MOCK_UI: "false",
      SSO_REDIRECT_PATH: "/oauth2/start",
    };

    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return jsonResponse({ error: "unauthorized", message: "session expired" }, 401);
      }
      return jsonResponse({}, 404);
    });

    try {
      renderAdminPortal(EAP_PATHS.instances, true);

      expect(await screen.findByTestId("eap-admin-guard-blocked")).toBeInTheDocument();
      expect(screen.queryByTestId("eap-admin-instances-page")).not.toBeInTheDocument();
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith("/oauth2/start?rd=%2Feap%2Finstances");
      expect(requestedUrls).toEqual(["/eap/api/v1/me"]);
    } finally {
      if (originalLocation) {
        Object.defineProperty(window, "location", originalLocation);
      }
    }
  });
});
