import type {
  AgentFSHealth,
  AuditRecord,
  ExecutionRecord,
  InstanceView,
  KagentDiscoveryResponse,
  OverviewResponse,
  PortalMeResponse,
  QuotaLedgerEntry,
  QuotaSummary,
  Workspace,
  WorkspaceBinding,
} from "./types";

/**
 * Explicit in-memory fixtures, used ONLY when `ENABLE_MOCK_UI=true`.
 * Live mode (`ENABLE_MOCK_UI=false`) never falls back to these on HTTP failure.
 */
export const MOCK_ME: PortalMeResponse = {
  tenant_id: "default",
  principal_id: "dev-user",
  is_admin: true,
};

export const MOCK_OVERVIEW: OverviewResponse = {
  tenant_id: "default",
  quota: {
    tenant_id: "default",
    active_always_on: 1,
    max_always_on_instances: 10,
    total_input_tokens: 18420,
    total_output_tokens: 5190,
    total_cost_micro_usd: 420000,
    always_on_ledger_balance: 1,
  },
  instances_total: 2,
  instances_by_status: { READY: 2 },
  instances_by_runtime: { hermes: 1, claude: 1 },
  workspaces_total: 0,
  sessions_total: 3,
  executions_total: 2,
  executions_by_status: { SUCCEEDED: 2 },
  capabilities: [
    {
      runtime_type: "hermes",
      display_name: "Hermes Always-On Agent",
      always_on_supported: true,
      suspend_resume: false,
      native_web: true,
      native_desktop_remote: true,
      mcp_client: true,
      workspace_mount: true,
      default_lifecycle_policy: "always_on",
    },
    {
      runtime_type: "claude",
      display_name: "Claude Code (kagent)",
      always_on_supported: true,
      suspend_resume: true,
      native_web: false,
      native_desktop_remote: false,
      mcp_client: true,
      workspace_mount: true,
      default_lifecycle_policy: "idle_suspend",
    },
    {
      runtime_type: "codex",
      display_name: "Codex (kagent)",
      always_on_supported: true,
      suspend_resume: true,
      native_web: false,
      native_desktop_remote: false,
      mcp_client: true,
      workspace_mount: true,
      default_lifecycle_policy: "idle_suspend",
    },
    {
      runtime_type: "dsh-byo",
      display_name: "DeepSeek Harness BYO (kagent)",
      always_on_supported: true,
      suspend_resume: true,
      native_web: false,
      native_desktop_remote: false,
      mcp_client: true,
      workspace_mount: true,
      default_lifecycle_policy: "idle_suspend",
    },
  ],
};

export const MOCK_INSTANCES: InstanceView[] = [
  {
    id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
    tenant_id: "default",
    principal_id: "dev-user",
    runtime_type: "hermes",
    actor_name: "hermes-default-dev-user-670ca0bc",
    image_digest: "sha256:667a9dc77f303f6cd6e9ff62ce2c9580563597e09dde07fe5a224375988d6209",
    image_seq: 2,
    data_volume_claim: "hermes-data-default-dev-user",
    status: "READY",
    created_at: "2026-12-06T10:00:00Z",
    updated_at: "2026-12-06T12:18:10Z",
    lifecycle: {
      instance_id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
      lifecycle_policy: "always_on",
      idle_timeout_seconds: null,
      external_ref: "eap-hermes/hermes-default-dev-user-670ca0bc",
      endpoint_url: "/hermes/",
      last_activity_at: "2026-12-06T12:18:10Z",
      auto_heal_count: 0,
      updated_at: "2026-12-06T12:18:10Z",
    },
    connection: {
      runtime_type: "hermes",
      web_url: "/hermes/",
      desktop_remote_url: "/hermes/desktop",
      external_ref: "eap-hermes/hermes-default-dev-user-670ca0bc",
    },
    bindings: [],
  },
];

export const MOCK_KAGENT_DISCOVERY: KagentDiscoveryResponse = {
  namespace: "kagent",
  connected: true,
  harnesses: [
    { name: "claude", namespace: "kagent", worker_pool: "kagent-default" },
    { name: "codex", namespace: "kagent", worker_pool: "kagent-default" },
    { name: "dsh-byo", namespace: "kagent", worker_pool: "kagent-default" },
  ],
  agents: [
    {
      name: "claude-deepseek",
      namespace: "kagent",
      harness: "claude",
      status: "READY",
      ready: true,
      model_config: "deepseek-anthropic",
      managed_by_eap: false,
    },
    {
      name: "codex-deepseek",
      namespace: "kagent",
      harness: "codex",
      status: "READY",
      ready: true,
      model_config: "deepseek-openai",
      managed_by_eap: false,
    },
    {
      name: "dsh-agent",
      namespace: "kagent",
      harness: "dsh-byo",
      status: "READY",
      ready: true,
      model_config: "deepseek-openai",
      managed_by_eap: false,
    },
  ],
};

export const MOCK_EXECUTIONS: ExecutionRecord[] = [
  {
    id: "991c6e6c-34b8-4aec-a27e-3bc61f28d135",
    tenant_id: "default",
    principal_id: "dev-user",
    runtime_type: "claude",
    kind: "chat_turn",
    status: "SUCCEEDED",
    input_tokens: 12500,
    output_tokens: 3420,
    cost_micro_usd: 290000,
    artifact_refs: [],
    created_at: "2026-12-06T12:10:00Z",
    updated_at: "2026-12-06T12:16:49Z",
  },
  {
    id: "bd75c2bb-4adb-449e-836a-31a8be8ee615",
    tenant_id: "default",
    principal_id: "dev-user",
    runtime_type: "hermes",
    kind: "scheduled_digest",
    status: "SUCCEEDED",
    input_tokens: 5920,
    output_tokens: 1770,
    cost_micro_usd: 130000,
    artifact_refs: [],
    created_at: "2026-12-06T11:30:00Z",
    updated_at: "2026-12-06T11:41:33Z",
  },
];

export const MOCK_AGENTFS_HEALTH: AgentFSHealth = {
  backend: "agentfs",
  endpoint: "http://agentfs.kagent.svc:9765",
  reachable: true,
  status_code: 200,
  latency_ms: 4,
};

export const MOCK_WORKSPACES: Workspace[] = [
  {
    id: "8b90ce2d-1988-4012-b0de-5b787cf4a110",
    tenant_id: "default",
    owner_principal_id: "dev-user",
    name: "payment-service-refactor",
    storage_backend: "agentfs",
    storage_uri: "agentfs://default/payment-service-refactor",
    default_branch: "main",
    head_revision: "rev-0008",
    status: "ACTIVE",
    created_at: "2026-12-06T09:15:00Z",
    updated_at: "2026-12-06T12:15:00Z",
  },
];

export const MOCK_WORKSPACE_BINDINGS: WorkspaceBinding[] = [
  {
    id: "e5e07f80-d7e0-45aa-9567-2c64b0cd58fe",
    tenant_id: "default",
    workspace_id: "8b90ce2d-1988-4012-b0de-5b787cf4a110",
    runtime_instance_id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
    branch: "main",
    revision: "rev-0008",
    access_mode: "rw",
    consistency: "strong",
    mount_path: "/workspace/payment-service",
    lifecycle: "attached",
    created_at: "2026-12-06T09:20:00Z",
    updated_at: "2026-12-06T09:20:00Z",
  },
];

export const MOCK_AUDIT: AuditRecord[] = [
  {
    id: "40a1d06d-40fe-423b-b3d8-308f891b99a1",
    tenant_id: "default",
    principal_id: "dev-user",
    event_type: "ALWAYS_ON_AUTO_HEAL",
    resource_id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
    details: { runtime_type: "hermes", actor_name: "hermes-default-dev-user-670ca0bc" },
    created_at: "2026-12-06T12:05:00Z",
  },
  {
    id: "74285ea1-8a9a-4bf0-b6d4-c3123be9a0d2",
    tenant_id: "default",
    principal_id: "dev-user",
    event_type: "INSTANCE_CREATED",
    resource_id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
    details: { runtime_type: "hermes", lifecycle_policy: "always_on" },
    created_at: "2026-12-06T10:00:00Z",
  },
];

export const MOCK_QUOTA_LEDGER: { quota: QuotaSummary; entries: QuotaLedgerEntry[] } = {
  quota: MOCK_OVERVIEW.quota,
  entries: [
    {
      id: "1c738f1a-5377-4d76-a888-58fe39c59d45",
      tenant_id: "default",
      principal_id: "dev-user",
      resource_type: "input_tokens",
      delta: 12500,
      reference_id: "991c6e6c-34b8-4aec-a27e-3bc61f28d135",
      recorded_at: "2026-12-06T12:16:49Z",
    },
    {
      id: "e02bb594-5fd9-473f-9d9c-07fb203a4aa9",
      tenant_id: "default",
      principal_id: "dev-user",
      resource_type: "always_on_instances",
      delta: 1,
      reference_id: "670ca0bc-f520-4cfc-8de5-2c7025ac67fb",
      recorded_at: "2026-12-06T10:00:00Z",
    },
  ],
};
