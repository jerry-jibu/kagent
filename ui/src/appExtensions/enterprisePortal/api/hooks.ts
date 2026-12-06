import useSWR from "swr";
import { getPortalConfig } from "../config";
import {
  fetchExecutions,
  fetchInstances,
  fetchKagentDiscovery,
  fetchOverview,
} from "./client";
import {
  MOCK_EXECUTIONS,
  MOCK_INSTANCES,
  MOCK_KAGENT_DISCOVERY,
  MOCK_OVERVIEW,
} from "./fixtures";
import type {
  ExecutionRecord,
  InstanceView,
  KagentDiscoveryResponse,
  OverviewResponse,
} from "./types";

export function useEapOverview(enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<OverviewResponse, Error>(
    enabled ? ["eap/overview", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_OVERVIEW) : fetchOverview(eapBaseUrl)),
    { shouldRetryOnError: false },
  );
}

export function useEapInstances(runtimeType?: string, enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<InstanceView[], Error>(
    enabled ? ["eap/instances", runtimeType ?? "", eapBaseUrl, mockMode] : null,
    () =>
      mockMode
        ? Promise.resolve(
            MOCK_INSTANCES.filter((item) => !runtimeType || item.runtime_type === runtimeType),
          )
        : fetchInstances(runtimeType, eapBaseUrl),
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

export function useEapExecutions(enabled = true) {
  const { eapBaseUrl, mockMode } = getPortalConfig();
  return useSWR<ExecutionRecord[], Error>(
    enabled ? ["eap/executions", eapBaseUrl, mockMode] : null,
    () => (mockMode ? Promise.resolve(MOCK_EXECUTIONS) : fetchExecutions(eapBaseUrl)),
    { shouldRetryOnError: false },
  );
}
