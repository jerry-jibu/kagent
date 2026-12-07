import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@emotion/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import type { InstanceView } from "./api/types";
import {
  AdminExecutionsNavItem,
  AdminInstancesNavItem,
  AdminOverviewNavItem,
  AdminWorkspacesNavItem,
  MyAgentsNavItem,
} from "./components/PortalNavItem";
import { ExecutionsPage } from "./pages/ExecutionsPage";
import { InstancesPage } from "./pages/InstancesPage";
import { MyAgentsPage } from "./pages/MyAgentsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { WorkspacesPage } from "./pages/WorkspacesPage";
import { EAP_PATHS } from "./paths";
import { EnterprisePortalProvider } from "./PortalProvider";
import { enterprisePortalTheme } from "./theme";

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
              <Route path={EAP_PATHS.myAgents} element={<MyAgentsPage />} />
              <Route path={EAP_PATHS.overview} element={<OverviewPage />} />
              <Route path={EAP_PATHS.instances} element={<InstancesPage />} />
              <Route path={EAP_PATHS.executions} element={<ExecutionsPage />} />
              <Route path={EAP_PATHS.workspaces} element={<WorkspacesPage />} />
            </Routes>
          </EnterprisePortalProvider>
        </MemoryRouter>
      </SWRConfig>
    </ThemeProvider>,
  );
}

describe("enterprisePortal Admin Console (T6.2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.environmentVariables;
    window.sessionStorage.clear();
  });

  it("renders Platform Overview KPIs, capabilities, discovery, and keeps Workspaces P1 disabled by default", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/overview")) {
        return new Response(JSON.stringify(MOCK_OVERVIEW), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.overview);

    expect(await screen.findByTestId("eap-kpi-instances")).toHaveTextContent("2");
    expect(screen.getByTestId("eap-kpi-always-on")).toHaveTextContent("1 / 10");
    expect(screen.getByTestId("eap-kpi-executions")).toHaveTextContent("2");
    expect(screen.getByTestId("eap-kpi-workspaces")).toHaveTextContent("Disabled (P1)");
    expect(screen.getByTestId("eap-capabilities-card")).toHaveTextContent(
      "Hermes Always-On Agent",
    );
    expect(screen.getByTestId("eap-discovery-card")).toHaveTextContent("claude-deepseek");
  });

  it("renders '—' KPI fallback and explicit Retry banner when Overview BFF fails", async () => {
    let attempts = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/overview")) {
        attempts += 1;
        if (attempts === 1) {
          return new Response(
            JSON.stringify({ error: "unavailable", message: "Overview BFF offline" }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify(MOCK_OVERVIEW), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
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

  it("enforces Hermes always_on lock, allows Wake on SUSPENDED, disables Restart on DEGRADED_READONLY, and shows Details drawer", async () => {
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

    const postedUrls: { url: string; body?: string }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        postedUrls.push({
          url,
          body: typeof init.body === "string" ? init.body : undefined,
        });
        if (url.includes("/wake")) {
          return new Response(JSON.stringify({ ...instances[1], status: "READY" }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify(instances[0]), { status: 200 });
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(instances), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.instances);

    expect(
      await screen.findByTestId("eap-instance-restart-inst-codex-degraded"),
    ).toBeDisabled();

    fireEvent.click(screen.getByTestId("eap-instance-wake-inst-claude-suspended"));
    await waitFor(() => {
      expect(
        postedUrls.some((call) => call.url.includes("/eap/api/v1/instances/inst-claude-suspended/wake")),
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

  it("parses quotas/ledger summary shape, ingests metered usage, and filters Audit events", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/eap/api/v1/executions")) {
        return new Response(JSON.stringify(MOCK_EXECUTIONS), { status: 200 });
      }
      if (url.includes("/eap/api/v1/quotas/ledger")) {
        return new Response(
          JSON.stringify({
            summary: MOCK_QUOTA_LEDGER.quota,
            entries: MOCK_QUOTA_LEDGER.entries,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/eap/api/v1/audit")) {
        return new Response(JSON.stringify({ entries: MOCK_AUDIT }), { status: 200 });
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/usage/ingest") && init?.method === "POST") {
        return new Response(
          JSON.stringify({ execution: MOCK_EXECUTIONS[0], quota: MOCK_QUOTA_LEDGER.quota }),
          { status: 201 },
        );
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.executions);

    expect(await screen.findByTestId("eap-exec-quota-slots")).toHaveTextContent("1 / 10");
    expect(screen.getByTestId("eap-exec-ledger-balance")).toHaveTextContent("1");

    fireEvent.click(screen.getByTestId("eap-record-usage-btn"));
    fireEvent.click(await screen.findByTestId("eap-usage-submit-btn"));
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.startsWith("POST ") && u.includes("/eap/api/v1/usage/ingest"))).toBe(
        true,
      );
    });

    fireEvent.click(screen.getByRole("tab", { name: /Audit Trail/i }));
    const filterInput = await screen.findByTestId("eap-audit-filter-input");
    fireEvent.change(filterInput, { target: { value: "ALWAYS_ON_AUTO_HEAL" } });
    fireEvent.click(screen.getByTestId("eap-audit-filter-apply"));

    await waitFor(() => {
      expect(
        requestedUrls.some((u) => u.includes("/eap/api/v1/audit?limit=50&event_type=ALWAYS_ON_AUTO_HEAL")),
      ).toBe(true);
    });
  });

  it("skips all Workspace API requests when KAGENT_UI_EXTENSION_ENABLE_WORKSPACES is false", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderAdminPortal(EAP_PATHS.workspaces);

    expect(screen.getByTestId("eap-workspaces-disabled")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces ADR-015 client-side /data guard in WorkspacesPage when Workspaces feature flag is enabled", async () => {
    window.environmentVariables = {
      KAGENT_UI_EXTENSION_ENABLE_WORKSPACES: "true",
    };

    const bindBodies: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/workspaces/backend-health")) {
        return new Response(JSON.stringify(MOCK_AGENTFS_HEALTH), { status: 200 });
      }
      if (url.includes("/bindings") && init?.method === "POST") {
        bindBodies.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify(MOCK_WORKSPACE_BINDINGS[0]), { status: 201 });
      }
      if (url.includes("/bindings")) {
        return new Response(JSON.stringify(MOCK_WORKSPACE_BINDINGS), { status: 200 });
      }
      if (url.includes("/eap/api/v1/workspaces")) {
        return new Response(JSON.stringify(MOCK_WORKSPACES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.workspaces);

    expect(await screen.findByTestId("eap-agentfs-health")).toHaveTextContent("Healthy");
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

  it("hides Admin nav items by default and reveals Admin nav (except gated Workspaces) when PortalRoleSwitch toggles to admin", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      if (url.includes("/eap/api/v1/overview")) {
        return new Response(JSON.stringify(MOCK_OVERVIEW), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.myAgents, true);

    expect(screen.getByTestId("nav-eap-my-agents")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-instances")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-executions")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Admin Console"));

    expect(await screen.findByTestId("eap-admin-overview-page")).toBeInTheDocument();
    expect(window.sessionStorage.getItem("eap.portalRoleView")).toBe("admin");
    expect(screen.getByTestId("nav-eap-admin-overview")).toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-admin-instances")).toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-admin-executions")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
  });

  it("filters by dsh-web runtime and provisions dsh-web defaulting to always_on while allowing idle_suspend", async () => {
    const requestedUrls: string[] = [];
    const postedBodies: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? "GET"} ${url}`);
      if (init?.method === "POST" && url.endsWith("/eap/api/v1/instances")) {
        postedBodies.push(JSON.parse(String(init.body)));
        return new Response(
          JSON.stringify({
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
          }),
          { status: 201 },
        );
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderAdminPortal(EAP_PATHS.instances);

    const filterSegmented = await screen.findByTestId("eap-instances-runtime-filter");
    fireEvent.click(within(filterSegmented).getByText("dsh-web"));
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes("/eap/api/v1/instances?runtime_type=dsh-web"))).toBe(
        true,
      );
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
});
