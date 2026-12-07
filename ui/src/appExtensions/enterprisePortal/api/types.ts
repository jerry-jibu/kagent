export type LifecyclePolicy = "always_on" | "idle_suspend" | "ephemeral";

export type PortalScope = "own" | "tenant";

export interface PortalMeResponse {
  tenant_id: string;
  principal_id: string;
  is_admin: boolean;
}

export type RuntimeStatus =
  | "PROVISIONING"
  | "READY"
  | "DEGRADED_READONLY"
  | "SUSPENDED"
  | "STOPPED"
  | "FAILED";

export type ExecutionStatus =
  | "PENDING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELED";

export interface QuotaSummary {
  tenant_id: string;
  active_always_on: number;
  max_always_on_instances: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cost_micro_usd: number;
  always_on_ledger_balance: number;
}

export interface CapabilityDeclaration {
  runtime_type: string;
  display_name: string;
  always_on_supported: boolean;
  suspend_resume: boolean;
  native_web: boolean;
  native_desktop_remote: boolean;
  mcp_client: boolean;
  workspace_mount: boolean;
  default_lifecycle_policy: LifecyclePolicy;
}

export interface ConnectionInfo {
  runtime_type: string;
  web_url?: string;
  desktop_remote_url?: string;
  a2a_url?: string;
  external_ref?: string;
  metadata?: Record<string, string>;
}

export interface InstanceLifecycle {
  instance_id: string;
  lifecycle_policy: LifecyclePolicy;
  idle_timeout_seconds?: number | null;
  external_ref?: string;
  endpoint_url?: string;
  last_activity_at?: string;
  auto_heal_count: number;
  last_healed_at?: string | null;
  updated_at: string;
}

export interface WorkspaceBinding {
  id: string;
  tenant_id: string;
  workspace_id: string;
  runtime_instance_id?: string | null;
  execution_id?: string | null;
  branch: string;
  revision?: string;
  access_mode: "ro" | "rw" | "cow";
  consistency: "strong" | "snapshot" | "eventual";
  mount_path: string;
  lifecycle: "attached" | "detached";
  created_at: string;
  updated_at: string;
}

export interface InstanceView {
  id: string;
  tenant_id: string;
  principal_id: string;
  runtime_type: string;
  actor_name: string;
  image_digest: string;
  image_seq: number;
  data_volume_claim: string;
  workspace_claim?: string | null;
  status: RuntimeStatus;
  created_at: string;
  updated_at: string;
  lifecycle?: InstanceLifecycle;
  connection?: ConnectionInfo;
  bindings?: WorkspaceBinding[];
}

export interface OverviewResponse {
  tenant_id: string;
  quota: QuotaSummary;
  instances_total: number;
  instances_by_status: Record<string, number>;
  instances_by_runtime: Record<string, number>;
  workspaces_total: number;
  sessions_total: number;
  executions_total: number;
  executions_by_status: Record<string, number>;
  capabilities: CapabilityDeclaration[];
}

export interface HarnessSummary {
  name: string;
  namespace: string;
  worker_pool?: string;
}

export interface AgentSummary {
  name: string;
  namespace: string;
  harness: string;
  status: string;
  ready: boolean;
  reason?: string;
  message?: string;
  model_config?: string;
  managed_by_eap: boolean;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  revision?: string;
  workload_image?: string;
}

export interface KagentDiscoveryResponse {
  namespace: string;
  connected: boolean;
  harnesses: HarnessSummary[];
  agents: AgentSummary[];
}

export interface AgentFSHealth {
  backend: string;
  endpoint: string;
  reachable: boolean;
  status_code?: number;
  latency_ms?: number;
  error?: string;
}

export interface AuditRecord {
  id: string;
  tenant_id: string;
  principal_id: string;
  event_type: string;
  resource_id: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface QuotaLedgerEntry {
  id: string;
  tenant_id: string;
  principal_id: string;
  resource_type: string;
  delta: number;
  reference_id?: string;
  recorded_at: string;
}

export interface ExecutionRecord {
  id: string;
  tenant_id: string;
  principal_id: string;
  runtime_instance_id?: string | null;
  session_id?: string | null;
  runtime_type: string;
  kind: string;
  status: ExecutionStatus;
  input_tokens: number;
  output_tokens: number;
  cost_micro_usd: number;
  error_message?: string;
  artifact_refs?: string[];
  started_at?: string | null;
  finished_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnsureInstancePayload {
  runtime_type: string;
  lifecycle_policy?: LifecyclePolicy;
  idle_timeout_seconds?: number | null;
}

export interface UpdateLifecyclePayload {
  lifecycle_policy: LifecyclePolicy;
  idle_timeout_seconds?: number | null;
}

export interface RestartInstanceResponse {
  status: string;
  instance_id: string;
  runtime_type: string;
}

export interface Workspace {
  id: string;
  tenant_id: string;
  owner_principal_id: string;
  name: string;
  storage_backend: string;
  storage_uri?: string;
  default_branch: string;
  head_revision?: string;
  status: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateWorkspacePayload {
  name: string;
  storage_backend?: string;
  storage_uri?: string;
  default_branch?: string;
  head_revision?: string;
}

export interface BindWorkspacePayload {
  runtime_instance_id?: string | null;
  execution_id?: string | null;
  branch?: string;
  revision?: string;
  access_mode: "ro" | "rw" | "cow";
  consistency: "strong" | "snapshot" | "eventual";
  mount_path: string;
}

export interface UsageIngestPayload {
  runtime_instance_id?: string | null;
  session_id?: string | null;
  execution_id?: string | null;
  runtime_type?: string;
  kind?: string;
  model?: string;
  provider?: string;
  input_tokens: number;
  output_tokens: number;
  cost_micro_usd: number;
  status?: ExecutionStatus;
}

export interface UsageIngestResponse {
  execution: ExecutionRecord;
  quota: QuotaSummary;
  model?: string;
  provider?: string;
}
