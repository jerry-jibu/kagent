import { startReauthentication } from "@/auth/reauthenticate";
import { getPortalConfig, resolveEapApiUrl } from "../config";
import { isLoginRoute } from "../paths";
import type {
  AgentFSHealth,
  AuditRecord,
  BindWorkspacePayload,
  CreateWorkspacePayload,
  EnsureInstancePayload,
  ExecutionRecord,
  InstanceView,
  KagentDiscoveryResponse,
  OverviewResponse,
  PortalMeResponse,
  PortalScope,
  QuotaLedgerEntry,
  QuotaSummary,
  RestartInstanceResponse,
  UpdateLifecyclePayload,
  UsageIngestPayload,
  UsageIngestResponse,
  Workspace,
  WorkspaceBinding,
} from "./types";

/**
 * Go's encoding/json serializes nil slices as `null`.
 * Always normalize every API slice before iterating or storing state.
 */
export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/**
 * Enforces ADR-015 client-side guard preventing Workspace mounts inside Hermes User Home (`/data`).
 */
export function validateMountPathADR015(mountPath: string): string | null {
  const trimmed = mountPath.trim();
  if (trimmed === "") return "mount_path is required.";
  if (!trimmed.startsWith("/")) {
    return "mount_path must be an absolute path (for example /workspace/project).";
  }
  if (trimmed === "/" || trimmed.includes("\\")) {
    return "mount_path cannot be root '/' or contain backslashes.";
  }
  if (trimmed.split("/").includes("..")) {
    return "mount_path cannot contain '..' path traversal segments.";
  }
  if (trimmed === "/data" || trimmed.startsWith("/data/")) {
    return "ADR-015 prohibits mounting a Workspace inside User Home '/data'. Use /workspace instead.";
  }
  return null;
}

export class EapApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "EapApiError";
    this.status = status;
    this.code = code;
  }
}

interface RawErrorBody {
  error?: string;
  message?: string;
}

function buildApiPath(
  path: string,
  query?: Record<string, string | undefined>,
): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      params.set(key, value);
    }
  }
  const encoded = params.toString();
  return encoded ? `${path}?${encoded}` : path;
}

async function requestJson<T>(
  apiPath: string,
  init: RequestInit = {},
  baseUrl?: string,
): Promise<T> {
  const url = resolveEapApiUrl(apiPath, baseUrl);
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: "same-origin",
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Network error";
    throw new EapApiError(0, "network_error", detail);
  }

  if (!response.ok) {
    let code = `http_${response.status}`;
    let message = response.statusText || `HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as RawErrorBody;
      if (payload.error) code = payload.error;
      if (payload.message) message = payload.message;
    } catch {
      // Non-JSON upstream errors (for example nginx 502 HTML) preserve status text.
    }
    if (response.status === 401 && !getPortalConfig().mockMode && !isLoginRoute()) {
      startReauthentication();
    }
    throw new EapApiError(response.status, code, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function normalizeInstance(raw: InstanceView): InstanceView {
  return {
    ...raw,
    bindings: asArray(raw.bindings),
  };
}

export async function fetchPortalMe(baseUrl?: string): Promise<PortalMeResponse> {
  const raw = await requestJson<unknown>("/eap/api/v1/me", {}, baseUrl);
  const data = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    tenant_id: typeof data.tenant_id === "string" ? data.tenant_id : "",
    principal_id: typeof data.principal_id === "string" ? data.principal_id : "",
    is_admin: data.is_admin === true,
  };
}

export async function fetchOverview(
  baseUrl?: string,
  scope?: PortalScope,
): Promise<OverviewResponse> {
  const data = await requestJson<OverviewResponse>(
    buildApiPath("/eap/api/v1/overview", { scope }),
    {},
    baseUrl,
  );
  return {
    ...data,
    capabilities: asArray(data.capabilities),
  };
}

export async function fetchInstances(
  runtimeType?: string,
  baseUrl?: string,
  scope?: PortalScope,
): Promise<InstanceView[]> {
  const data = await requestJson<InstanceView[] | null>(
    buildApiPath("/eap/api/v1/instances", { runtime_type: runtimeType, scope }),
    {},
    baseUrl,
  );
  return asArray<InstanceView>(data).map(normalizeInstance);
}

export async function ensureInstance(
  payload: EnsureInstancePayload,
  baseUrl?: string,
): Promise<InstanceView> {
  const data = await requestJson<InstanceView>(
    "/eap/api/v1/instances",
    { method: "POST", body: JSON.stringify(payload) },
    baseUrl,
  );
  return normalizeInstance(data);
}

export async function restartInstance(
  id: string,
  baseUrl?: string,
): Promise<RestartInstanceResponse> {
  return requestJson<RestartInstanceResponse>(
    `/eap/api/v1/instances/${encodeURIComponent(id)}/restart`,
    { method: "POST" },
    baseUrl,
  );
}

export async function wakeInstance(id: string, baseUrl?: string): Promise<InstanceView> {
  const data = await requestJson<InstanceView>(
    `/eap/api/v1/instances/${encodeURIComponent(id)}/wake`,
    { method: "POST" },
    baseUrl,
  );
  return normalizeInstance(data);
}

export async function updateInstanceLifecycle(
  id: string,
  payload: UpdateLifecyclePayload,
  baseUrl?: string,
): Promise<InstanceView> {
  const data = await requestJson<InstanceView>(
    `/eap/api/v1/instances/${encodeURIComponent(id)}/lifecycle`,
    { method: "PATCH", body: JSON.stringify(payload) },
    baseUrl,
  );
  return normalizeInstance(data);
}

export async function fetchKagentDiscovery(baseUrl?: string): Promise<KagentDiscoveryResponse> {
  const data = await requestJson<KagentDiscoveryResponse>(
    "/eap/api/v1/runtimes/kagent/agents",
    {},
    baseUrl,
  );
  return {
    ...data,
    harnesses: asArray(data.harnesses),
    agents: asArray(data.agents),
  };
}

export async function fetchAgentFSHealth(baseUrl?: string): Promise<AgentFSHealth> {
  return requestJson<AgentFSHealth>("/eap/api/v1/workspaces/backend-health", {}, baseUrl);
}

export async function fetchWorkspaces(
  baseUrl?: string,
  scope?: PortalScope,
): Promise<Workspace[]> {
  const data = await requestJson<Workspace[] | null>(
    buildApiPath("/eap/api/v1/workspaces", { scope }),
    {},
    baseUrl,
  );
  return asArray<Workspace>(data);
}

export async function createWorkspace(
  payload: CreateWorkspacePayload,
  baseUrl?: string,
): Promise<Workspace> {
  return requestJson<Workspace>(
    "/eap/api/v1/workspaces",
    { method: "POST", body: JSON.stringify(payload) },
    baseUrl,
  );
}

export async function fetchWorkspaceBindings(
  workspaceId: string,
  baseUrl?: string,
): Promise<WorkspaceBinding[]> {
  const data = await requestJson<WorkspaceBinding[] | null>(
    `/eap/api/v1/workspaces/${encodeURIComponent(workspaceId)}/bindings`,
    {},
    baseUrl,
  );
  return asArray<WorkspaceBinding>(data);
}

export async function bindWorkspace(
  workspaceId: string,
  payload: BindWorkspacePayload,
  baseUrl?: string,
): Promise<WorkspaceBinding> {
  const mountErr = validateMountPathADR015(payload.mount_path);
  if (mountErr) {
    throw new EapApiError(400, "invalid_mount_path", mountErr);
  }
  return requestJson<WorkspaceBinding>(
    `/eap/api/v1/workspaces/${encodeURIComponent(workspaceId)}/bindings`,
    { method: "POST", body: JSON.stringify(payload) },
    baseUrl,
  );
}

export async function detachWorkspaceBinding(
  workspaceId: string,
  bindingId: string,
  baseUrl?: string,
): Promise<{ status: string; binding_id: string }> {
  return requestJson<{ status: string; binding_id: string }>(
    `/eap/api/v1/workspaces/${encodeURIComponent(workspaceId)}/bindings/${encodeURIComponent(bindingId)}`,
    { method: "DELETE" },
    baseUrl,
  );
}

export async function fetchExecutions(
  baseUrl?: string,
  scope?: PortalScope,
): Promise<ExecutionRecord[]> {
  const data = await requestJson<ExecutionRecord[] | null>(
    buildApiPath("/eap/api/v1/executions", { scope }),
    {},
    baseUrl,
  );
  return asArray<ExecutionRecord>(data).map((item) => ({
    ...item,
    artifact_refs: asArray(item.artifact_refs),
  }));
}

export async function ingestUsage(
  payload: UsageIngestPayload,
  baseUrl?: string,
): Promise<UsageIngestResponse> {
  return requestJson<UsageIngestResponse>(
    "/eap/api/v1/usage/ingest",
    { method: "POST", body: JSON.stringify(payload) },
    baseUrl,
  );
}

export async function fetchAuditEvents(
  eventType = "",
  limit = 50,
  baseUrl?: string,
): Promise<AuditRecord[]> {
  const data = await requestJson<{ entries?: AuditRecord[] | null }>(
    buildApiPath("/eap/api/v1/audit", { limit: String(limit), event_type: eventType }),
    {},
    baseUrl,
  );
  return asArray<AuditRecord>(data.entries);
}

export async function fetchQuotaLedger(
  baseUrl?: string,
): Promise<{ quota: QuotaSummary; entries: QuotaLedgerEntry[] }> {
  const data = await requestJson<{
    summary?: QuotaSummary;
    quota?: QuotaSummary;
    entries?: QuotaLedgerEntry[] | null;
  }>("/eap/api/v1/quotas/ledger", {}, baseUrl);
  const quota = data.summary ?? data.quota;
  if (!quota) {
    throw new EapApiError(500, "invalid_response", "Quota ledger response missing summary");
  }
  return {
    quota,
    entries: asArray<QuotaLedgerEntry>(data.entries),
  };
}
