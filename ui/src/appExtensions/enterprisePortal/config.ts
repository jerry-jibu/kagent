import { readEnv } from "@/appExtensions";
import { envFlag, withBasePath } from "@/env";

export interface PortalConfig {
  /**
   * Empty string means same-origin reverse proxy (`/eap/api/v1/*`).
   * An explicit origin overrides it for standalone BFF testing.
   */
  readonly eapBaseUrl: string;
  /** Default `/hermes/` routes through same-origin portal-proxy to native Hermes Webapp (:9120). */
  readonly hermesUrl: string;
  /** Corporate agentgateway URL formatted in the Local CLI & IDE Connect Wizard. */
  readonly gatewayUrl: string;
  /** Decoupled feature flag gating AgentFS Workspaces (default false for P0 focus). */
  readonly enableWorkspaces: boolean;
  /** Optional Superagent orchestrator event feed base URL (unused until T6.3). */
  readonly superagentUrl: string;
  /** Portal title rendered in browser chrome. */
  readonly brandName: string;
  /** Only true when `ENABLE_MOCK_UI=true`; errors never fall back to fixtures silently. */
  readonly mockMode: boolean;
}

export function getPortalConfig(): PortalConfig {
  return {
    eapBaseUrl: readEnv("KAGENT_UI_EXTENSION_EAP_BASE_URL", "").replace(/\/+$/, ""),
    hermesUrl: readEnv("KAGENT_UI_EXTENSION_HERMES_URL", "/hermes/"),
    gatewayUrl: readEnv(
      "KAGENT_UI_EXTENSION_GATEWAY_URL",
      "https://gateway.company.internal",
    ).replace(/\/+$/, ""),
    enableWorkspaces: readEnv("KAGENT_UI_EXTENSION_ENABLE_WORKSPACES", "false")
      .toLowerCase()
      .includes("true"),
    superagentUrl: readEnv("KAGENT_UI_EXTENSION_SUPERAGENT_URL", "").replace(/\/+$/, ""),
    brandName: readEnv("KAGENT_UI_EXTENSION_EAP_BRAND_NAME", "Enterprise AI Workspace"),
    mockMode: envFlag("ENABLE_MOCK_UI"),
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
