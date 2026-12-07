import { readEnv } from "@/appExtensions";
import { envFlag, envIsSet, withBasePath } from "@/env";

function resolvePortalMockMode(): boolean {
  if (envIsSet("ENABLE_MOCK_UI")) {
    return envFlag("ENABLE_MOCK_UI");
  }
  return import.meta.env.KAGENT_UI_VITE_API_MODE === "mock";
}

export interface PortalConfig {
  /**
   * Empty string means same-origin reverse proxy (`/eap/api/v1/*`).
   * An explicit origin overrides it for standalone BFF testing.
   */
  readonly eapBaseUrl: string;
  /** Default `/hermes/` routes through same-origin portal-proxy to native Hermes Webapp (:9120). */
  readonly hermesUrl: string;
  /** Default `/dsh/` routes through same-origin portal-proxy to native DeepSeek Harness Web UI (:3080). */
  readonly dshUrl: string;
  /** Corporate agentgateway URL formatted in the Local CLI & IDE Connect Wizard. */
  readonly gatewayUrl: string;
  /** Decoupled feature flag gating AgentFS Workspaces (default false for P0 focus). */
  readonly enableWorkspaces: boolean;
  /** P1 opt-in switch for per-user Web IDE (code-server) launch action (default false). */
  readonly enableWebIde: boolean;
  /** Same-origin reverse proxy prefix for opt-in code-server Web IDE (default `/ide/`). */
  readonly webIdeUrl: string;
  /** Optional Superagent orchestrator event feed base URL (unused until T6.3). */
  readonly superagentUrl: string;
  /** Portal title rendered in browser chrome. */
  readonly brandName: string;
  /**
   * True when `ENABLE_MOCK_UI=true`, or when `ENABLE_MOCK_UI` is unset in a
   * `KAGENT_UI_VITE_API_MODE=mock` build; errors never fall back to fixtures silently.
   */
  readonly mockMode: boolean;
}

export function getPortalConfig(): PortalConfig {
  return {
    eapBaseUrl: readEnv("KAGENT_UI_EXTENSION_EAP_BASE_URL", "").replace(/\/+$/, ""),
    hermesUrl: readEnv("KAGENT_UI_EXTENSION_HERMES_URL", "/hermes/"),
    dshUrl: readEnv("KAGENT_UI_EXTENSION_DSH_URL", "/dsh/"),
    gatewayUrl: readEnv(
      "KAGENT_UI_EXTENSION_GATEWAY_URL",
      "https://gateway.company.internal",
    ).replace(/\/+$/, ""),
    enableWorkspaces:
      readEnv("KAGENT_UI_EXTENSION_ENABLE_WORKSPACES", "false").trim().toLowerCase() === "true",
    enableWebIde:
      readEnv("KAGENT_UI_EXTENSION_ENABLE_WEB_IDE", "false").trim().toLowerCase() === "true",
    webIdeUrl: readEnv("KAGENT_UI_EXTENSION_WEB_IDE_URL", "/ide/"),
    superagentUrl: readEnv("KAGENT_UI_EXTENSION_SUPERAGENT_URL", "").replace(/\/+$/, ""),
    brandName: readEnv("KAGENT_UI_EXTENSION_EAP_BRAND_NAME", "Enterprise AI Workspace"),
    mockMode: resolvePortalMockMode(),
  };
}

/**
 * Resolves a control-plane BFF API path against `KAGENT_UI_EXTENSION_EAP_BASE_URL`.
 * When `eapBaseUrl` is empty, resolves against the current origin (honoring `BASE_PATH`).
 */
export function resolveEapApiUrl(apiPath: string, baseUrl = getPortalConfig().eapBaseUrl): string {
  const normalizedPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  if (baseUrl === "") {
    return withBasePath(normalizedPath);
  }
  return `${baseUrl.replace(/\/+$/, "")}${normalizedPath}`;
}

/**
 * Resolves a native Hermes Webapp URL (`/` or `/desktop`) from `KAGENT_UI_EXTENSION_HERMES_URL`.
 */
export function resolveHermesUrl(
  subpath = "",
  hermesBase = getPortalConfig().hermesUrl,
): string {
  const trimmed = hermesBase.trim() || "/hermes/";
  const withTrailingSlash = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  const cleanSubpath = subpath.replace(/^\/+/, "");
  const combined = `${withTrailingSlash}${cleanSubpath}`;
  return combined.startsWith("/") && !combined.startsWith("//")
    ? withBasePath(combined)
    : combined;
}

/**
 * Resolves a native DeepSeek Harness Web UI URL (`/`) from `KAGENT_UI_EXTENSION_DSH_URL`.
 */
export function resolveDshUrl(
  subpath = "",
  dshBase = getPortalConfig().dshUrl,
): string {
  const trimmed = dshBase.trim() || "/dsh/";
  const withTrailingSlash = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  const cleanSubpath = subpath.replace(/^\/+/, "");
  const combined = `${withTrailingSlash}${cleanSubpath}`;
  return combined.startsWith("/") && !combined.startsWith("//")
    ? withBasePath(combined)
    : combined;
}

/**
 * Resolves a per-user Web IDE (`code-server`) URL from `KAGENT_UI_EXTENSION_WEB_IDE_URL`.
 */
export function resolveWebIdeUrl(
  agentName?: string,
  ideBase = getPortalConfig().webIdeUrl,
): string {
  const trimmed = ideBase.trim() || "/ide/";
  const withTrailingSlash = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  const cleanAgent = agentName?.trim();
  const suffix = cleanAgent ? `?agent=${encodeURIComponent(cleanAgent)}` : "";
  const combined = `${withTrailingSlash}${suffix}`;
  return combined.startsWith("/") && !combined.startsWith("//")
    ? withBasePath(combined)
    : combined;
}
