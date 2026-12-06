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
import { asArray, validateMountPathADR015 } from "./api/client";
import { MOCK_INSTANCES, MOCK_KAGENT_DISCOVERY } from "./api/fixtures";
import {
  getPortalConfig,
  resolveEapApiUrl,
  resolveHermesUrl,
  resolveWebIdeUrl,
} from "./config";
import { enterprisePortalExtension } from "./enterprisePortalExtension";
import { ConnectLocalCliPage } from "./pages/ConnectLocalCliPage";
import { MyAgentsPage } from "./pages/MyAgentsPage";
import { EAP_PATHS } from "./paths";
import { EnterprisePortalProvider } from "./PortalProvider";
import { enterprisePortalTheme } from "./theme";

function renderWithPortal(entry: string) {
  const theme = resolveAppTheme([enterprisePortalTheme], "light");
  return render(
    <ThemeProvider theme={theme}>
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={[entry]}>
          <EnterprisePortalProvider>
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
});
