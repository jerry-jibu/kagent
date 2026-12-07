import useSWR from "swr";
import { getPortalConfig } from "../config";
import {
  fetchAgentFSHealth,
  fetchAuditEvents,
  fetchExecutions,
  fetchInstances,
  fetchKagentDiscovery,
  fetchOverview,
  fetchQuotaLedger,
  fetchWorkspaceBindings,
  fetchWorkspaces,
} from "./client";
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
} from "./fixtures";
import type {
  AgentFSHealth,
  AuditRecord,
  ExecutionRecord,
  InstanceView,
  KagentDiscoveryResponse,
  OverviewResponse,
  PortalScope,
  QuotaLedgerEntry,
  QuotaSummary,
  Workspace,
  WorkspaceBinding,
} from "./types";

export function useEapOverview(enabled = true, scope?: PortalScope) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<OverviewResponse, Error>(
    enabled ? ["eap/overview", scope ?? "own", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_OVERVIEW) : fetchOverview(eapBaseUrl, scope)),
    { shouldRetryOnError: false },
  );
}

export function useEapInstances(runtimeType?: string, enabled = true, scope?: PortalScope) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<InstanceView[], Error>(
    enabled ? ["eap/instances", runtimeType ?? "", scope ?? "own", eapBaseUrl, mockMode] : null,
    () =>
      mockMode
        ? Promise.resolve(
            MOCK_INSTANCES.filter((item) => !runtimeType || item.runtime_type === runtimeType),
          )
        : fetchInstances(runtimeType, eapBaseUrl, scope),
    { shouldRetryOnError: false },
  );
}

export function useKagentDiscovery(enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<KagentDiscoveryResponse, Error>(
    enabled ? ["eap/kagent-agents", eapBaseUrl, mockMode] : null,
    () =>
      mockMode
        ? Promise.resolve(MOCK_KAGENT_DISCOVERY)
        : fetchKagentDiscovery(eapBaseUrl),
    { shouldRetryOnError: false },
  );
}

export function useEapExecutions(enabled = true, scope?: PortalScope) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<ExecutionRecord[], Error>(
    enabled ? ["eap/executions", scope ?? "own", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_EXECUTIONS) : fetchExecutions(eapBaseUrl, scope)),
    { shouldRetryOnError: false },
  );
}

export function useEapAgentFSHealth(enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<AgentFSHealth, Error>(
    enabled ? ["eap/agentfs-health", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_AGENTFS_HEALTH) : fetchAgentFSHealth(eapBaseUrl)),
    { shouldRetryOnError: false },
  );
}

export function useEapWorkspaces(enabled = true, scope?: PortalScope) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<Workspace[], Error>(
    enabled ? ["eap/workspaces", scope ?? "own", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_WORKSPACES) : fetchWorkspaces(eapBaseUrl, scope)),
    { shouldRetryOnError: false },
  );
}

export function useEapWorkspaceBindings(workspaceId: string | null, enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<WorkspaceBinding[], Error>(
    enabled && workspaceId ? ["eap/workspace-bindings", workspaceId, eapBaseUrl, mockMode] : null,
    () =>
      mockMode
        ? Promise.resolve(
            MOCK_WORKSPACE_BINDINGS.filter((binding) => binding.workspace_id === workspaceId),
          )
        : fetchWorkspaceBindings(workspaceId as string, eapBaseUrl),
    { shouldRetryOnError: false },
  );
}

export function useEapAudit(eventType = "", limit = 50, enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<AuditRecord[], Error>(
    enabled ? ["eap/audit", eventType, limit, eapBaseUrl, mockMode] : null,
    () =>
      mockMode
        ? Promise.resolve(
            MOCK_AUDIT.filter((ev) => !eventType || ev.event_type === eventType).slice(0, limit),
          )
        : fetchAuditEvents(eventType, limit, eapBaseUrl),
    { shouldRetryOnError: false },
  );
}

export function useEapQuotaLedger(enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<{ quota: QuotaSummary; entries: QuotaLedgerEntry[] }, Error>(
    enabled ? ["eap/quotas-ledger", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_QUOTA_LEDGER) : fetchQuotaLedger(eapBaseUrl)),
    { shouldRetryOnError: false },
  );
}
