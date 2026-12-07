import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@emotion/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveAppTheme,
  validateAppExtensions,
  validateExtensionConfig,
} from "@/appExtensions";
import { reservedRoutePaths } from "@/router/router";
import * as copyModule from "@/components/common/copyText";
import {
  EapApiError,
  asArray,
  fetchExecutions,
  fetchInstances,
  fetchOverview,
  fetchPortalMe,
  fetchWorkspaces,
  validateMountPathADR015,
} from "./api/client";
import { MOCK_INSTANCES, MOCK_KAGENT_DISCOVERY, MOCK_OVERVIEW } from "./api/fixtures";
import {
  AdminExecutionsNavItem,
  AdminInstancesNavItem,
  AdminOverviewNavItem,
  AdminWorkspacesNavItem,
  MyAgentsNavItem,
} from "./components/PortalNavItem";
import {
  getPortalConfig,
  resolveDshUrl,
  resolveEapApiUrl,
  resolveHermesUrl,
  resolveWebIdeUrl,
} from "./config";
import { enterprisePortalExtension } from "./enterprisePortalExtension";
import { ConnectLocalCliPage } from "./pages/ConnectLocalCliPage";
import { MyAgentsPage } from "./pages/MyAgentsPage";
import { EAP_PATHS } from "./paths";
import { usePortalContext } from "./portalContext";
import { EnterprisePortalProvider } from "./PortalProvider";
import { enterprisePortalTheme } from "./theme";

function PortalStateProbe() {
  const { roleView, setRoleView, isAdmin, meLoaded, me } = usePortalContext();
  return (
    <div data-testid="eap-portal-state-probe">
      <span data-testid="probe-role-view">{roleView}</span>
      <span data-testid="probe-is-admin">{String(isAdmin)}</span>
      <span data-testid="probe-me-loaded">{String(meLoaded)}</span>
      <span data-testid="probe-principal">{me?.principal_id ?? "none"}</span>
      <button type="button" data-testid="probe-try-admin" onClick={() => setRoleView("admin")}>
        Try Admin
      </button>
    </div>
  );
}

function renderWithPortal(entry: string, options?: { includeNav?: boolean; includeProbe?: boolean }) {
  const theme = resolveAppTheme([enterprisePortalTheme], "light");
  const navProps = { collapsed: false, isActive: false };
  return render(
    <ThemeProvider theme={theme}>
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={[entry]}>
          <EnterprisePortalProvider>
            {options?.includeNav ? (
              <nav data-testid="test-eap-nav">
                <MyAgentsNavItem {...navProps} />
                <AdminOverviewNavItem {...navProps} />
                <AdminInstancesNavItem {...navProps} />
                <AdminWorkspacesNavItem {...navProps} />
                <AdminExecutionsNavItem {...navProps} />
              </nav>
            ) : null}
            {options?.includeProbe ? <PortalStateProbe /> : null}
            <Routes>
              <Route path={EAP_PATHS.myAgents} element={<MyAgentsPage />} />
              <Route path={EAP_PATHS.connectLocal} element={<ConnectLocalCliPage />} />
            </Routes>
          </EnterprisePortalProvider>
        </MemoryRouter>
      </SWRConfig>
    </ThemeProvider>,
  );
}

describe("enterprisePortalExtension", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.environmentVariables;
    window.sessionStorage.clear();
  });

  it("validates cleanly against kagent core routes without collisions", () => {
    expect(() =>
      validateExtensionConfig(enterprisePortalExtension, reservedRoutePaths),
    ).not.toThrow();
    expect(() =>
      validateAppExtensions([enterprisePortalExtension], reservedRoutePaths),
    ).not.toThrow();
  });

  it("normalizes Go nil slices via asArray", () => {
    expect(asArray<string>(null)).toEqual([]);
    expect(asArray<string>(undefined)).toEqual([]);
    expect(asArray<string>({ not: "array" })).toEqual([]);
    expect(asArray<string>(["a", "b"])).toEqual(["a", "b"]);
  });

  it("enforces ADR-015 preventing Workspace mounts under /data", () => {
    expect(validateMountPathADR015("/data")).toMatch(/ADR-015/);
    expect(validateMountPathADR015("/data/hermes")).toMatch(/ADR-015/);
    expect(validateMountPathADR015("/workspace/../data")).toMatch(/\.\./);
    expect(validateMountPathADR015("workspace/repo")).toMatch(/absolute path/);
    expect(validateMountPathADR015("/")).toMatch(/cannot be root/);
    expect(validateMountPathADR015("/workspace/repo")).toBeNull();
  });

  it("replaces default purple palette with Deep Maritime Teal in light and dark modes", () => {
    const light = resolveAppTheme([enterprisePortalTheme], "light");
    const dark = resolveAppTheme([enterprisePortalTheme], "dark");

    expect(light.color.primary).toBe("#0D5C63");
    expect(light.color.bg).toBe("#F7F6F2");
    expect(dark.color.primaryText).toBe("#2DD4BF");
    expect(dark.color.primary).not.toBe("#6d28d9");
    expect(dark.color.primaryText).not.toBe("#a78bfa");
  });

  it("resolves same-origin proxy URLs cleanly", () => {
    expect(resolveEapApiUrl("/eap/api/v1/instances", "")).toBe("/eap/api/v1/instances");
    expect(resolveEapApiUrl("eap/api/v1/overview", "https://bff.example.com/")).toBe(
      "https://bff.example.com/eap/api/v1/overview",
    );
    expect(resolveHermesUrl("/", "/hermes/")).toBe("/hermes/");
    expect(resolveHermesUrl("desktop", "/hermes")).toBe("/hermes/desktop");
    expect(resolveDshUrl("/", "/dsh/")).toBe("/dsh/");
    expect(resolveDshUrl("", "/dsh")).toBe("/dsh/");
    expect(resolveWebIdeUrl(undefined, "/ide/")).toBe("/ide/");
    expect(resolveWebIdeUrl("claude-deepseek", "/ide")).toBe("/ide/?agent=claude-deepseek");
  });

  it("renders proxied Hermes launch link and links kagent agents directly to Web Chat", async () => {
    expect(getPortalConfig().enableWorkspaces).toBe(false);
    expect(getPortalConfig().enableWebIde).toBe(false);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithPortal(EAP_PATHS.myAgents);

    const hermesLink = await screen.findByTestId("eap-hermes-open-web");
    expect(hermesLink).toHaveAttribute("href", "/hermes/");

    const claudeChatBtn = await screen.findByTestId("eap-open-chat-claude-deepseek");
    const claudeAnchor = claudeChatBtn.closest("a");
    expect(claudeAnchor).toHaveAttribute("href", "/agents/kagent/claude-deepseek/new");
    expect(screen.queryByTestId("eap-open-web-ide-claude-deepseek")).not.toBeInTheDocument();

    const dshChatBtn = await screen.findByTestId("eap-open-chat-dsh-agent");
    expect(dshChatBtn.closest("a")).toHaveAttribute("href", "/agents/kagent/dsh-agent/new");
  });

  it("renders opt-in Web IDE launch link only when KAGENT_UI_EXTENSION_ENABLE_WEB_IDE=true", async () => {
    window.environmentVariables = {
      KAGENT_UI_EXTENSION_ENABLE_WEB_IDE: "true",
      KAGENT_UI_EXTENSION_WEB_IDE_URL: "/ide/",
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithPortal(EAP_PATHS.myAgents);

    const webIdeLink = await screen.findByTestId("eap-open-web-ide-claude-deepseek");
    expect(webIdeLink).toHaveAttribute("href", "/ide/?agent=claude-deepseek");
    expect(webIdeLink).toHaveAttribute("target", "_blank");
  });

  it("shows explicit error banner without falling back to fixtures when BFF fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return new Response(
        JSON.stringify({ error: "service_unavailable", message: "BFF backend offline" }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    });

    renderWithPortal(EAP_PATHS.myAgents);

    const errBanner = await screen.findByTestId("eap-instances-error");
    expect(errBanner).toHaveTextContent("BFF backend offline");
    expect(screen.queryByTestId("eap-agent-card-claude-deepseek")).not.toBeInTheDocument();
  });

  it("renders Local CLI & IDE gateway configs and copies via shared helper", async () => {
    window.environmentVariables = {
      KAGENT_UI_EXTENSION_GATEWAY_URL: "https://gw.internal.corp",
    };
    const copySpy = vi.spyOn(copyModule, "copyText").mockResolvedValue(true);

    renderWithPortal(`${EAP_PATHS.connectLocal}?tool=claude`);

    const envBox = await screen.findByTestId("eap-snippet-claude-env");
    expect(envBox).toHaveTextContent("https://gw.internal.corp/anthropic");

    fireEvent.click(screen.getByTestId("eap-copy-claude-env"));
    await waitFor(() => expect(copySpy).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("tab", { name: "Codex CLI" }));
    const codexBox = await screen.findByTestId("eap-snippet-codex-toml");
    expect(codexBox).toHaveTextContent("https://gw.internal.corp/openai/v1");
  });

  it("renders My DeepSeek Harness Web card with Open DSH Web link and Start action when unprovisioned", async () => {
    const postedPayloads: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/instances") && init?.method === "POST") {
        postedPayloads.push(JSON.parse(String(init.body)));
        return new Response(
          JSON.stringify({
            ...MOCK_INSTANCES[0],
            id: "inst-dsh-web-1",
            runtime_type: "dsh-web",
            actor_name: "dsh-web-default-dev-user-01",
            status: "PROVISIONING",
          }),
          { status: 201 },
        );
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithPortal(EAP_PATHS.myAgents);

    const dshCard = await screen.findByTestId("eap-dsh-hero-card");
    expect(dshCard).toHaveTextContent("My DeepSeek Harness Web");
    expect(dshCard).toHaveTextContent("Not Started");
    expect(screen.getByTestId("eap-dsh-open-web")).toHaveAttribute("href", "/dsh/");

    fireEvent.click(screen.getByTestId("eap-dsh-provision"));
    await waitFor(() => {
      expect(postedPayloads).toEqual([
        { runtime_type: "dsh-web", lifecycle_policy: "always_on" },
      ]);
    });
  });

  it("supports Wake on SUSPENDED and Restart on READY My DeepSeek Harness Web instance", async () => {
    const postedUrls: string[] = [];
    let currentStatus: "SUSPENDED" | "READY" = "SUSPENDED";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        postedUrls.push(url);
        if (url.includes("/wake")) {
          currentStatus = "READY";
        }
        return new Response(
          JSON.stringify({
            ...MOCK_INSTANCES[0],
            id: "inst-dsh-web-1",
            runtime_type: "dsh-web",
            actor_name: "dsh-web-default-dev-user-01",
            status: currentStatus,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(
          JSON.stringify([
            MOCK_INSTANCES[0],
            {
              ...MOCK_INSTANCES[0],
              id: "inst-dsh-web-1",
              runtime_type: "dsh-web",
              actor_name: "dsh-web-default-dev-user-01",
              status: currentStatus,
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithPortal(EAP_PATHS.myAgents);

    fireEvent.click(await screen.findByTestId("eap-dsh-wake"));
    await waitFor(() => {
      expect(postedUrls.some((u) => u.endsWith("/eap/api/v1/instances/inst-dsh-web-1/wake"))).toBe(
        true,
      );
      expect(screen.queryByTestId("eap-dsh-wake")).not.toBeInTheDocument();
    });

    const restartBtn = screen.getByTestId("eap-dsh-restart");
    await waitFor(() => {
      expect(restartBtn).not.toBeDisabled();
      expect(restartBtn).not.toHaveClass("ant-btn-loading");
    });
    fireEvent.click(restartBtn);
    await waitFor(() => {
      expect(
        postedUrls.some((u) => u.endsWith("/eap/api/v1/instances/inst-dsh-web-1/restart")),
      ).toBe(true);
    });
  });

  it("fetches /eap/api/v1/me and normalizes PortalMeResponse fields", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      requestedUrls.push(String(input));
      return new Response(
        JSON.stringify({
          tenant_id: "acme",
          principal_id: "sub-alice-001",
          is_admin: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const me = await fetchPortalMe("https://portal.example.com");
    expect(requestedUrls).toEqual(["https://portal.example.com/eap/api/v1/me"]);
    expect(me).toEqual({
      tenant_id: "acme",
      principal_id: "sub-alice-001",
      is_admin: true,
    });
  });

  it("omits scope by default and appends ?scope=tenant / &scope=tenant when requested", async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/overview")) {
        return new Response(JSON.stringify(MOCK_OVERVIEW), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    await fetchOverview();
    await fetchOverview("", "tenant");
    await fetchInstances();
    await fetchInstances("dsh-web");
    await fetchInstances(undefined, "", "tenant");
    await fetchInstances("dsh-web", "", "tenant");
    await fetchWorkspaces();
    await fetchWorkspaces("", "tenant");
    await fetchExecutions();
    await fetchExecutions("", "tenant");

    expect(requestedUrls).toEqual([
      "/eap/api/v1/overview",
      "/eap/api/v1/overview?scope=tenant",
      "/eap/api/v1/instances",
      "/eap/api/v1/instances?runtime_type=dsh-web",
      "/eap/api/v1/instances?scope=tenant",
      "/eap/api/v1/instances?runtime_type=dsh-web&scope=tenant",
      "/eap/api/v1/workspaces",
      "/eap/api/v1/workspaces?scope=tenant",
      "/eap/api/v1/executions",
      "/eap/api/v1/executions?scope=tenant",
    ]);
  });

  it("invokes host startReauthentication on 401 in live mode with 60s loop guard and skips on 403 or mockMode", async () => {
    const originalLocation = Object.getOwnPropertyDescriptor(window, "location");
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        pathname: "/eap/my-agents",
        search: "?tab=all",
        hash: "",
        replace,
      },
    });
    window.environmentVariables = { SSO_REDIRECT_PATH: "/oauth2/start" };

    try {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ error: "unauthorized", message: "token expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await expect(fetchPortalMe()).rejects.toMatchObject({
        name: "EapApiError",
        status: 401,
        code: "unauthorized",
        message: "token expired",
      } satisfies Partial<EapApiError>);
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith(
        "/oauth2/start?rd=%2Feap%2Fmy-agents%3Ftab%3Dall",
      );

      // A second 401 inside the 60s guard window must NOT redirect again.
      replace.mockClear();
      await expect(fetchInstances()).rejects.toThrow(EapApiError);
      expect(replace).not.toHaveBeenCalled();

      // Clearing the guard allows testing 403 (must not trigger re-auth) and mockMode (must not trigger re-auth).
      window.sessionStorage.clear();
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ error: "forbidden", message: "admin required" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }),
      );
      await expect(fetchOverview("", "tenant")).rejects.toMatchObject({ status: 403 });
      expect(replace).not.toHaveBeenCalled();

      window.environmentVariables = {
        SSO_REDIRECT_PATH: "/oauth2/start",
        ENABLE_MOCK_UI: "true",
      };
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ error: "unauthorized", message: "expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      );
      await expect(fetchPortalMe()).rejects.toMatchObject({ status: 401 });
      expect(replace).not.toHaveBeenCalled();
    } finally {
      if (originalLocation) {
        Object.defineProperty(window, "location", originalLocation);
      }
    }
  });

  it("locks non-admin users to end-user view, ignores sessionStorage, hides role switch and admin nav, and omits ?scope=tenant", async () => {
    window.sessionStorage.setItem("eap.portalRoleView", "admin");
    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/eap/api/v1/me")) {
        return new Response(
          JSON.stringify({
            tenant_id: "acme",
            principal_id: "sub-bob-002",
            is_admin: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/eap/api/v1/instances")) {
        return new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 });
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithPortal(EAP_PATHS.myAgents, { includeNav: true, includeProbe: true });

    await waitFor(() => {
      expect(screen.getByTestId("probe-me-loaded")).toHaveTextContent("true");
    });
    expect(screen.getByTestId("probe-is-admin")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");
    expect(screen.getByTestId("probe-principal")).toHaveTextContent("sub-bob-002");

    // Attempting to switch to admin programmatically must remain locked to end-user.
    fireEvent.click(screen.getByTestId("probe-try-admin"));
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");

    expect(screen.queryByTestId("eap-role-switch")).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-my-agents")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-instances")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-executions")).not.toBeInTheDocument();

    expect(requestedUrls.some((u) => u.endsWith("/eap/api/v1/me"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("scope=tenant"))).toBe(false);
  });

  it("fails closed to end-user view while /eap/api/v1/me is pending and when it fails", async () => {
    window.sessionStorage.setItem("eap.portalRoleView", "admin");
    let rejectMe!: (err: Error) => void;
    const pendingMe = new Promise<Response>((_resolve, reject) => {
      rejectMe = reject;
    });

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/eap/api/v1/me")) {
        return pendingMe;
      }
      if (url.includes("/eap/api/v1/instances")) {
        return Promise.resolve(new Response(JSON.stringify(MOCK_INSTANCES), { status: 200 }));
      }
      if (url.includes("/eap/api/v1/runtimes/kagent/agents")) {
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_KAGENT_DISCOVERY), { status: 200 }),
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });

    renderWithPortal(EAP_PATHS.myAgents, { includeNav: true, includeProbe: true });

    // While /me is pending: locked to end-user, role switch and admin nav hidden.
    expect(screen.getByTestId("probe-me-loaded")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-is-admin")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");
    expect(screen.queryByTestId("eap-role-switch")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("probe-try-admin"));
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");

    // Once /me fails: stays fail-closed to end-user with meLoaded=true.
    rejectMe(new Error("network offline"));
    await waitFor(() => {
      expect(screen.getByTestId("probe-me-loaded")).toHaveTextContent("true");
    });
    expect(screen.getByTestId("probe-is-admin")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-principal")).toHaveTextContent("none");
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");
    expect(screen.queryByTestId("eap-role-switch")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
  });

  it("skips /eap/api/v1/me in mockMode and preserves default end-user nav state", async () => {
    window.environmentVariables = {
      ENABLE_MOCK_UI: "true",
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    renderWithPortal(EAP_PATHS.myAgents, { includeNav: true, includeProbe: true });

    expect(await screen.findByTestId("eap-mock-banner")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("probe-me-loaded")).toHaveTextContent("true");
    expect(screen.getByTestId("probe-is-admin")).toHaveTextContent("true");
    expect(screen.getByTestId("probe-role-view")).toHaveTextContent("end-user");
    expect(screen.getByTestId("probe-principal")).toHaveTextContent("dev-user");
    expect(screen.getByTestId("eap-role-switch")).toBeInTheDocument();
    expect(screen.getByTestId("nav-eap-my-agents")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-instances")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-workspaces")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-eap-admin-executions")).not.toBeInTheDocument();
  });
});
