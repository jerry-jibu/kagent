import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import type { TableColumnsType } from "antd";
import { css, useTheme } from "@emotion/react";
import { Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { PageFrame } from "@/components/Structure/PageFrame";
import {
  bindWorkspace,
  createWorkspace,
  detachWorkspaceBinding,
  validateMountPathADR015,
} from "../api/client";
import {
  useEapAgentFSHealth,
  useEapInstances,
  useEapWorkspaceBindings,
  useEapWorkspaces,
} from "../api/hooks";
import type { PortalScope, Workspace, WorkspaceBinding } from "../api/types";
import { PortalRoleSwitch } from "../components/PortalRoleSwitch";
import { usePortalContext } from "../portalContext";

const { Text } = Typography;

export function WorkspacesPage() {
  const theme = useTheme();
  const { workspacesEnabled, isAdmin, roleView } = usePortalContext();
  const scope: PortalScope | undefined = isAdmin && roleView === "admin" ? "tenant" : undefined;

  const healthQuery = useEapAgentFSHealth(workspacesEnabled);
  const workspacesQuery = useEapWorkspaces(workspacesEnabled, scope);
  const instancesQuery = useEapInstances(undefined, workspacesEnabled, scope);

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const effectiveWorkspaceId =
    selectedWorkspaceId ?? workspacesQuery.data?.[0]?.id ?? null;

  const bindingsQuery = useEapWorkspaceBindings(
    effectiveWorkspaceId,
    workspacesEnabled && Boolean(effectiveWorkspaceId),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsBackend, setWsBackend] = useState("agentfs");
  const [wsStorageUri, setWsStorageUri] = useState("");
  const [wsBranch, setWsBranch] = useState("main");
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const [bindOpen, setBindOpen] = useState(false);
  const [bindInstanceId, setBindInstanceId] = useState<string | undefined>(undefined);
  const [bindBranch, setBindBranch] = useState("main");
  const [bindAccessMode, setBindAccessMode] = useState<"rw" | "ro" | "cow">("rw");
  const [bindConsistency, setBindConsistency] = useState<"strong" | "snapshot" | "eventual">(
    "strong",
  );
  const [bindMountPath, setBindMountPath] = useState("/workspace");
  const [bindSubmitting, setBindSubmitting] = useState(false);

  const selectedWorkspace = (workspacesQuery.data ?? []).find(
    (ws) => ws.id === effectiveWorkspaceId,
  );

  const mountPathError = validateMountPathADR015(bindMountPath);

  async function handleCreateSubmit() {
    if (!wsName.trim()) {
      setMutationError("Workspace name is required.");
      return;
    }
    setCreateSubmitting(true);
    setMutationError(null);
    try {
      const created = await createWorkspace({
        name: wsName.trim(),
        storage_backend: wsBackend.trim() || "agentfs",
        storage_uri: wsStorageUri.trim() || undefined,
        default_branch: wsBranch.trim() || "main",
      });
      toast.success(`Created workspace ${created.name}`);
      setSelectedWorkspaceId(created.id);
      setCreateOpen(false);
      setWsName("");
      setWsStorageUri("");
      await workspacesQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to create workspace");
    } finally {
      setCreateSubmitting(false);
    }
  }

  function openBindModal() {
    setMutationError(null);
    setBindInstanceId(instancesQuery.data?.[0]?.id);
    setBindBranch(selectedWorkspace?.default_branch ?? "main");
    setBindAccessMode("rw");
    setBindConsistency("strong");
    setBindMountPath("/workspace");
    setBindOpen(true);
  }

  async function handleBindSubmit() {
    if (!effectiveWorkspaceId || !bindInstanceId) return;
    if (mountPathError) {
      setMutationError(mountPathError);
      return;
    }
    setBindSubmitting(true);
    setMutationError(null);
    try {
      await bindWorkspace(effectiveWorkspaceId, {
        runtime_instance_id: bindInstanceId,
        branch: bindBranch.trim() || "main",
        access_mode: bindAccessMode,
        consistency: bindConsistency,
        mount_path: bindMountPath.trim(),
      });
      toast.success(`Bound workspace to ${bindMountPath.trim()}`);
      setBindOpen(false);
      await bindingsQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to bind workspace");
    } finally {
      setBindSubmitting(false);
    }
  }

  async function handleDetach(bindingId: string) {
    if (!effectiveWorkspaceId) return;
    setMutationError(null);
    try {
      await detachWorkspaceBinding(effectiveWorkspaceId, bindingId);
      toast.success("Detached workspace binding");
      await bindingsQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to detach binding");
    }
  }

  const workspaceColumns: TableColumnsType<Workspace> = [
    {
      title: "Workspace",
      dataIndex: "name",
      key: "name",
      render: (value: string, record) => (
        <Space size={6} wrap>
          <Text strong>{value}</Text>
          {record.id === effectiveWorkspaceId ? <Tag color="processing">Selected</Tag> : null}
        </Space>
      ),
    },
    {
      title: "Backend",
      dataIndex: "storage_backend",
      key: "storage_backend",
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: "Default Branch",
      dataIndex: "default_branch",
      key: "default_branch",
      render: (value: string) => <Text code>{value}</Text>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (value: string) => (
        <Tag color={value === "READY" || value === "ACTIVE" ? "success" : "default"}>
          {value}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, record) => (
        <Button
          size="small"
          onClick={() => setSelectedWorkspaceId(record.id)}
          data-testid={`eap-manage-bindings-${record.id}`}
        >
          Manage Bindings
        </Button>
      ),
    },
  ];

  const bindingColumns: TableColumnsType<WorkspaceBinding> = [
    {
      title: "Runtime Instance",
      dataIndex: "runtime_instance_id",
      key: "runtime_instance_id",
      render: (value?: string | null) => (
        <Text css={{ fontFamily: theme.font.mono }}>{value || "—"}</Text>
      ),
    },
    {
      title: "Mount Path",
      dataIndex: "mount_path",
      key: "mount_path",
      render: (value: string) => <Text code>{value}</Text>,
    },
    {
      title: "Branch / Mode",
      key: "mode",
      render: (_value, record) => (
        <Space size={4} wrap>
          <Tag>{record.branch}</Tag>
          <Tag color="processing">{record.access_mode}</Tag>
          <Tag>{record.consistency}</Tag>
        </Space>
      ),
    },
    {
      title: "Lifecycle",
      dataIndex: "lifecycle",
      key: "lifecycle",
      render: (value: string) => (
        <Tag color={value === "attached" ? "success" : "default"}>{value}</Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, record) => (
        <Button
          size="small"
          danger
          onClick={() => void handleDetach(record.id)}
          data-testid={`eap-detach-binding-${record.id}`}
        >
          Detach
        </Button>
      ),
    },
  ];

  return (
    <PageFrame
      title="AgentFS Workspaces"
      description="P1 opt-in shared code workspace management with ADR-015 /data mount isolation."
      actions={
        <Space size={8} wrap>
          {workspacesEnabled ? (
            <Button
              type="primary"
              icon={<Plus size={14} />}
              onClick={() => {
                setMutationError(null);
                setCreateOpen(true);
              }}
              data-testid="eap-create-workspace-btn"
            >
              Create Workspace
            </Button>
          ) : null}
          <PortalRoleSwitch />
        </Space>
      }
    >
      {!workspacesEnabled ? (
        <Card size="small" data-testid="eap-workspaces-disabled">
          <Alert
            type="info"
            showIcon
            title="AgentFS Workspaces feature toggle is disabled (P1)"
            description="Workspaces are decoupled from P0 Core runtime integration. Set KAGENT_UI_EXTENSION_ENABLE_WORKSPACES=true to inspect AgentFS backend health and manage runtime mounts."
          />
        </Card>
      ) : (
        <div
          css={css`
            display: grid;
            gap: ${theme.space(5)};
          `}
          data-testid="eap-admin-workspaces-page"
        >
          {healthQuery.error ? (
            <Alert
              type="error"
              showIcon
              title="Could not check AgentFS backend health"
              description={healthQuery.error.message}
              action={
                <Button size="small" onClick={() => void healthQuery.mutate()}>
                  Retry
                </Button>
              }
            />
          ) : null}

          {workspacesQuery.error ? (
            <Alert
              type="error"
              showIcon
              title="Could not load workspaces"
              description={workspacesQuery.error.message}
              action={
                <Button size="small" onClick={() => void workspacesQuery.mutate()}>
                  Retry
                </Button>
              }
            />
          ) : null}

          {mutationError ? (
            <Alert
              type="error"
              showIcon
              closable
              onClose={() => setMutationError(null)}
              title="Workspace operation failed"
              description={mutationError}
              data-testid="eap-workspace-mutation-error"
            />
          ) : null}

          <Card
            size="small"
            title="AgentFS Backend Health"
            extra={
              <Button
                size="small"
                icon={<RefreshCw size={13} />}
                onClick={() => void healthQuery.mutate()}
              >
                Check Health
              </Button>
            }
            data-testid="eap-agentfs-health"
          >
            {healthQuery.data ? (
              <Space size={8} wrap>
                <Tag color={healthQuery.data.reachable ? "success" : "error"}>
                  {healthQuery.data.reachable ? "Healthy" : "Unreachable"}
                </Tag>
                <Tag>{healthQuery.data.backend}</Tag>
                <Text css={{ fontFamily: theme.font.mono }}>{healthQuery.data.endpoint}</Text>
                {healthQuery.data.latency_ms !== undefined ? (
                  <Text css={{ color: theme.color.textMuted }}>
                    {healthQuery.data.latency_ms}ms
                  </Text>
                ) : null}
                {healthQuery.data.error ? (
                  <Text type="danger">{healthQuery.data.error}</Text>
                ) : null}
              </Space>
            ) : (
              <Text css={{ color: theme.color.textMuted }}>Probing AgentFS backend…</Text>
            )}
          </Card>

          <Card size="small" title="Workspaces">
            <Table<Workspace>
              rowKey="id"
              size="small"
              columns={workspaceColumns}
              dataSource={workspacesQuery.data ?? []}
              loading={workspacesQuery.isLoading}
              pagination={{ pageSize: 8, hideOnSinglePage: true }}
              data-testid="eap-workspaces-table"
            />
          </Card>

          {selectedWorkspace ? (
            <Card
              size="small"
              title={`Bindings for ${selectedWorkspace.name}`}
              extra={
                <Button
                  size="small"
                  type="primary"
                  onClick={openBindModal}
                  data-testid="eap-bind-workspace-btn"
                >
                  Bind Runtime
                </Button>
              }
              data-testid="eap-workspace-bindings-card"
            >
              {bindingsQuery.error ? (
                <Alert
                  type="error"
                  showIcon
                  title="Could not load bindings"
                  description={bindingsQuery.error.message}
                  css={{ marginBottom: 12 }}
                />
              ) : null}
              <Table<WorkspaceBinding>
                rowKey="id"
                size="small"
                columns={bindingColumns}
                dataSource={bindingsQuery.data ?? []}
                loading={bindingsQuery.isLoading}
                pagination={false}
              />
            </Card>
          ) : null}
        </div>
      )}

      <Modal
        open={createOpen}
        title="Create AgentFS Workspace"
        onCancel={() => setCreateOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={createSubmitting}
            onClick={() => void handleCreateSubmit()}
            data-testid="eap-create-workspace-submit-btn"
          >
            Create
          </Button>,
        ]}
        data-testid="eap-create-workspace-modal"
      >
        <div
          css={css`
            display: grid;
            gap: ${theme.space(3)};
          `}
        >
          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Workspace Name
            </Text>
            <Input
              placeholder="e.g. monorepo-shared"
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              data-testid="eap-workspace-name-input"
            />
          </div>
          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Storage Backend
            </Text>
            <Input value={wsBackend} onChange={(e) => setWsBackend(e.target.value)} />
          </div>
          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Storage URI (optional)
            </Text>
            <Input
              placeholder="agentfs://default/monorepo"
              value={wsStorageUri}
              onChange={(e) => setWsStorageUri(e.target.value)}
            />
          </div>
          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Default Branch
            </Text>
            <Input value={wsBranch} onChange={(e) => setWsBranch(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={bindOpen}
        title={
          selectedWorkspace ? `Bind Runtime to ${selectedWorkspace.name}` : "Bind Workspace"
        }
        onCancel={() => setBindOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setBindOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={bindSubmitting}
            disabled={Boolean(mountPathError) || !bindInstanceId}
            onClick={() => void handleBindSubmit()}
            data-testid="eap-bind-submit-btn"
          >
            Bind Workspace
          </Button>,
        ]}
        data-testid="eap-bind-workspace-modal"
      >
        <div
          css={css`
            display: grid;
            gap: ${theme.space(3)};
          `}
        >
          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Runtime Instance
            </Text>
            <Select
              placeholder="Select runtime instance"
              value={bindInstanceId}
              onChange={(v) => setBindInstanceId(v)}
              options={(instancesQuery.data ?? []).map((inst) => ({
                label: `${inst.actor_name} (${inst.runtime_type})`,
                value: inst.id,
              }))}
              css={{ width: "100%" }}
              data-testid="eap-bind-instance-select"
            />
          </div>

          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Mount Path (ADR-015: never inside /data)
            </Text>
            <Input
              value={bindMountPath}
              onChange={(e) => setBindMountPath(e.target.value)}
              data-testid="eap-bind-mount-path-input"
            />
          </div>

          {mountPathError ? (
            <Alert
              type="error"
              showIcon
              title="ADR-015 Mount Path Policy"
              description={mountPathError}
              data-testid="eap-adr015-error"
            />
          ) : null}

          <div
            css={css`
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
              gap: ${theme.space(3)};
            `}
          >
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Access Mode
              </Text>
              <Segmented<"rw" | "ro" | "cow">
                value={bindAccessMode}
                onChange={(v) => setBindAccessMode(v)}
                options={[
                  { label: "rw", value: "rw" },
                  { label: "ro", value: "ro" },
                  { label: "cow", value: "cow" },
                ]}
              />
            </div>
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Consistency
              </Text>
              <Segmented<"strong" | "snapshot" | "eventual">
                value={bindConsistency}
                onChange={(v) => setBindConsistency(v)}
                options={[
                  { label: "strong", value: "strong" },
                  { label: "snapshot", value: "snapshot" },
                  { label: "eventual", value: "eventual" },
                ]}
              />
            </div>
          </div>

          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Branch
            </Text>
            <Input value={bindBranch} onChange={(e) => setBindBranch(e.target.value)} />
          </div>
        </div>
      </Modal>
    </PageFrame>
  );
}
