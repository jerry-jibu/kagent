import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  InputNumber,
  Modal,
  Segmented,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { TableColumnsType } from "antd";
import { css, useTheme } from "@emotion/react";
import { Copy, Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { copyText } from "@/components/common/copyText";
import { PageFrame } from "@/components/Structure/PageFrame";
import {
  ensureInstance,
  restartInstance,
  updateInstanceLifecycle,
  wakeInstance,
} from "../api/client";
import { useEapInstances } from "../api/hooks";
import type { InstanceView, LifecyclePolicy, PortalScope } from "../api/types";
import { PortalRoleSwitch } from "../components/PortalRoleSwitch";
import { usePortalContext } from "../portalContext";

const { Text } = Typography;

const RUNTIME_FILTER_OPTIONS = [
  { label: "All Runtimes", value: "ALL" },
  { label: "hermes", value: "hermes" },
  { label: "dsh-web", value: "dsh-web" },
  { label: "claude", value: "claude" },
  { label: "codex", value: "codex" },
  { label: "dsh-byo", value: "dsh-byo" },
];

const PROVISION_RUNTIME_OPTIONS = [
  { label: "hermes", value: "hermes" },
  { label: "dsh-web", value: "dsh-web" },
  { label: "claude", value: "claude" },
  { label: "codex", value: "codex" },
  { label: "dsh-byo", value: "dsh-byo" },
];

function statusTagColor(status: string): string {
  if (status === "READY") return "success";
  if (status === "PROVISIONING" || status === "SUSPENDED") return "warning";
  if (status === "DEGRADED_READONLY" || status === "FAILED") return "error";
  return "default";
}

function renderPolicyOptions(runtimeType: string) {
  const isHermes = runtimeType === "hermes";
  return [
    { label: "always_on", value: "always_on" as LifecyclePolicy },
    { label: "idle_suspend", value: "idle_suspend" as LifecyclePolicy, disabled: isHermes },
    { label: "ephemeral", value: "ephemeral" as LifecyclePolicy, disabled: isHermes },
  ];
}

export function InstancesPage() {
  const theme = useTheme();
  const { isAdmin, roleView } = usePortalContext();
  const scope: PortalScope | undefined = isAdmin && roleView === "admin" ? "tenant" : undefined;
  const [runtimeFilter, setRuntimeFilter] = useState<string>("ALL");
  const instancesQuery = useEapInstances(
    runtimeFilter === "ALL" ? undefined : runtimeFilter,
    true,
    scope,
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provisionRuntime, setProvisionRuntime] = useState<string>("hermes");
  const [provisionPolicy, setProvisionPolicy] = useState<LifecyclePolicy>("always_on");
  const [provisionIdleSeconds, setProvisionIdleSeconds] = useState<number>(1800);
  const [provisionSubmitting, setProvisionSubmitting] = useState(false);

  const [policyTarget, setPolicyTarget] = useState<InstanceView | null>(null);
  const [editPolicy, setEditPolicy] = useState<LifecyclePolicy>("idle_suspend");
  const [editIdleSeconds, setEditIdleSeconds] = useState<number>(1800);
  const [policySubmitting, setPolicySubmitting] = useState(false);

  const [detailTarget, setDetailTarget] = useState<InstanceView | null>(null);

  function openProvisionModal() {
    setMutationError(null);
    setProvisionRuntime("hermes");
    setProvisionPolicy("always_on");
    setProvisionIdleSeconds(1800);
    setProvisionOpen(true);
  }

  function handleProvisionRuntimeChange(nextRuntime: string) {
    setProvisionRuntime(nextRuntime);
    if (nextRuntime === "hermes" || nextRuntime === "dsh-web") {
      setProvisionPolicy("always_on");
    } else if (provisionPolicy === "always_on") {
      setProvisionPolicy("idle_suspend");
    }
  }

  async function handleProvisionSubmit() {
    setProvisionSubmitting(true);
    setMutationError(null);
    try {
      const effectivePolicy: LifecyclePolicy =
        provisionRuntime === "hermes" ? "always_on" : provisionPolicy;
      await ensureInstance({
        runtime_type: provisionRuntime,
        lifecycle_policy: effectivePolicy,
        ...(effectivePolicy !== "always_on" ? { idle_timeout_seconds: provisionIdleSeconds } : {}),
      });
      toast.success(`Provisioned ${provisionRuntime} runtime instance`);
      setProvisionOpen(false);
      await instancesQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to provision instance");
    } finally {
      setProvisionSubmitting(false);
    }
  }

  async function handleRestart(inst: InstanceView) {
    setBusyId(inst.id);
    setMutationError(null);
    try {
      const res = await restartInstance(inst.id);
      toast.success(`Restarted ${res.instance_id} (${res.status})`);
      await instancesQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to restart instance");
    } finally {
      setBusyId(null);
    }
  }

  async function handleWake(inst: InstanceView) {
    setBusyId(inst.id);
    setMutationError(null);
    try {
      const res = await wakeInstance(inst.id);
      toast.success(`Woke ${res.actor_name} (${res.status})`);
      await instancesQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to wake instance");
    } finally {
      setBusyId(null);
    }
  }

  function openPolicyModal(inst: InstanceView) {
    setMutationError(null);
    setPolicyTarget(inst);
    const currentPolicy =
      inst.runtime_type === "hermes"
        ? "always_on"
        : (inst.lifecycle?.lifecycle_policy ?? "idle_suspend");
    setEditPolicy(currentPolicy);
    setEditIdleSeconds(inst.lifecycle?.idle_timeout_seconds ?? 1800);
  }

  async function handlePolicySubmit() {
    if (!policyTarget) return;
    setPolicySubmitting(true);
    setMutationError(null);
    try {
      const effectivePolicy: LifecyclePolicy =
        policyTarget.runtime_type === "hermes" ? "always_on" : editPolicy;
      await updateInstanceLifecycle(policyTarget.id, {
        lifecycle_policy: effectivePolicy,
        ...(effectivePolicy !== "always_on" ? { idle_timeout_seconds: editIdleSeconds } : {}),
      });
      toast.success(`Updated lifecycle policy for ${policyTarget.actor_name}`);
      setPolicyTarget(null);
      await instancesQuery.mutate();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to update lifecycle policy");
    } finally {
      setPolicySubmitting(false);
    }
  }

  const columns: TableColumnsType<InstanceView> = [
    {
      title: "Actor / Instance",
      key: "actor_name",
      render: (_value, record) => (
        <div
          css={css`
            display: grid;
            gap: 2px;
          `}
        >
          <Text strong>{record.actor_name}</Text>
          <Text css={{ fontSize: 12, color: theme.color.textMuted, fontFamily: theme.font.mono }}>
            {record.id} · {record.principal_id}
          </Text>
        </div>
      ),
    },
    {
      title: "Runtime",
      key: "runtime_type",
      render: (_value, record) => (
        <Space size={4} wrap>
          <Tag>{record.runtime_type}</Tag>
          <Text css={{ fontSize: 12, color: theme.color.textMuted }}>v{record.image_seq}</Text>
        </Space>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => <Tag color={statusTagColor(status)}>{status}</Tag>,
    },
    {
      title: "Lifecycle Policy",
      key: "lifecycle",
      render: (_value, record) => {
        const policy = record.lifecycle?.lifecycle_policy ?? "—";
        const timeout = record.lifecycle?.idle_timeout_seconds;
        return (
          <Space size={6} wrap>
            <Tag color="processing">{policy}</Tag>
            {timeout ? (
              <Text css={{ fontSize: 12, color: theme.color.textMuted }}>{timeout}s idle</Text>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: "Auto-Heals",
      key: "auto_heal_count",
      render: (_value, record) => (
        <Text css={{ fontFamily: theme.font.mono }}>
          {record.lifecycle?.auto_heal_count ?? 0}
        </Text>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, record) => {
        const isDegraded = record.status === "DEGRADED_READONLY";
        const isSuspended = record.status === "SUSPENDED";
        const rowBusy = busyId === record.id;
        return (
          <Space size={6} wrap>
            {isSuspended ? (
              <Button
                size="small"
                type="primary"
                loading={rowBusy}
                onClick={() => void handleWake(record)}
                data-testid={`eap-instance-wake-${record.id}`}
              >
                Wake
              </Button>
            ) : null}
            <Tooltip
              title={
                isDegraded
                  ? "Restart disabled while instance is DEGRADED_READONLY"
                  : "Restart runtime instance"
              }
            >
              <Button
                size="small"
                disabled={isDegraded}
                loading={rowBusy && !isSuspended}
                onClick={() => void handleRestart(record)}
                data-testid={`eap-instance-restart-${record.id}`}
              >
                Restart
              </Button>
            </Tooltip>
            <Button
              size="small"
              onClick={() => openPolicyModal(record)}
              data-testid={`eap-instance-policy-${record.id}`}
            >
              Policy
            </Button>
            <Button
              size="small"
              onClick={() => setDetailTarget(record)}
              data-testid={`eap-instance-details-${record.id}`}
            >
              Details
            </Button>
          </Space>
        );
      },
    },
  ];

  return (
    <PageFrame
      title="Runtime Instances"
      description="Inspect and govern Hermes Always-On pods, suspended actors, lifecycle policies, and runtime connection metadata."
      actions={
        <Space size={8} wrap>
          <Button
            type="primary"
            icon={<Plus size={14} />}
            onClick={openProvisionModal}
            data-testid="eap-provision-instance-btn"
          >
            Provision Instance
          </Button>
          <PortalRoleSwitch />
        </Space>
      }
    >
      <div
        css={css`
          display: grid;
          gap: ${theme.space(5)};
        `}
        data-testid="eap-admin-instances-page"
      >
        {instancesQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load runtime instances"
            description={instancesQuery.error.message}
            action={
              <Button size="small" onClick={() => void instancesQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-instances-admin-error"
          />
        ) : null}

        {mutationError ? (
          <Alert
            type="error"
            showIcon
            closable
            onClose={() => setMutationError(null)}
            title="Instance operation failed"
            description={mutationError}
            data-testid="eap-instances-mutation-error"
          />
        ) : null}

        <Card size="small">
          <div
            css={css`
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: space-between;
              gap: ${theme.space(3)};
              margin-bottom: ${theme.space(4)};
            `}
          >
            <Segmented
              value={runtimeFilter}
              onChange={(val) => setRuntimeFilter(String(val))}
              options={RUNTIME_FILTER_OPTIONS}
              data-testid="eap-instances-runtime-filter"
            />
            <Button
              icon={<RefreshCw size={14} />}
              onClick={() => void instancesQuery.mutate()}
              data-testid="eap-instances-refresh"
            >
              Refresh
            </Button>
          </div>

          <Table<InstanceView>
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={instancesQuery.data ?? []}
            loading={instancesQuery.isLoading}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            data-testid="eap-instances-table"
          />
        </Card>
      </div>

      <Modal
        open={provisionOpen}
        title="Provision Runtime Instance"
        onCancel={() => setProvisionOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setProvisionOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={provisionSubmitting}
            onClick={() => void handleProvisionSubmit()}
            data-testid="eap-provision-submit-btn"
          >
            Provision
          </Button>,
        ]}
        data-testid="eap-provision-modal"
      >
        <div
          css={css`
            display: grid;
            gap: ${theme.space(4)};
          `}
        >
          <div>
            <Text strong css={{ display: "block", marginBottom: 6 }}>
              Runtime Type
            </Text>
            <Segmented
              value={provisionRuntime}
              onChange={(val) => handleProvisionRuntimeChange(String(val))}
              options={PROVISION_RUNTIME_OPTIONS}
              data-testid="eap-provision-runtime-select"
            />
          </div>

          {provisionRuntime === "hermes" ? (
            <Alert
              type="info"
              showIcon
              title="Hermes enforces Always-On lifecycle policy"
              description="Personal 24/7 Hermes assistants cannot use idle_suspend or ephemeral policies."
              data-testid="eap-provision-hermes-lock"
            />
          ) : null}

          <div>
            <Text strong css={{ display: "block", marginBottom: 6 }}>
              Lifecycle Policy
            </Text>
            <Segmented<LifecyclePolicy>
              value={provisionRuntime === "hermes" ? "always_on" : provisionPolicy}
              onChange={(val) => setProvisionPolicy(val)}
              options={renderPolicyOptions(provisionRuntime)}
              data-testid="eap-provision-policy-select"
            />
          </div>

          {provisionRuntime !== "hermes" && provisionPolicy !== "always_on" ? (
            <div>
              <Text strong css={{ display: "block", marginBottom: 6 }}>
                Idle Timeout (seconds)
              </Text>
              <InputNumber
                min={30}
                max={86400}
                value={provisionIdleSeconds}
                onChange={(val) => setProvisionIdleSeconds(val ?? 1800)}
                css={{ width: "100%" }}
                data-testid="eap-provision-idle-input"
              />
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={policyTarget !== null}
        title={policyTarget ? `Lifecycle Policy: ${policyTarget.actor_name}` : "Lifecycle Policy"}
        onCancel={() => setPolicyTarget(null)}
        footer={[
          <Button key="cancel" onClick={() => setPolicyTarget(null)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={policySubmitting}
            onClick={() => void handlePolicySubmit()}
            data-testid="eap-policy-submit-btn"
          >
            Save Policy
          </Button>,
        ]}
        data-testid="eap-policy-modal"
      >
        {policyTarget ? (
          <div
            css={css`
              display: grid;
              gap: ${theme.space(4)};
            `}
          >
            {policyTarget.runtime_type === "hermes" ? (
              <Alert
                type="info"
                showIcon
                title="Hermes enforces Always-On lifecycle policy"
                description="Non-always_on policies are locked out for hermes runtimes."
                data-testid="eap-hermes-policy-lock"
              />
            ) : null}

            <div>
              <Text strong css={{ display: "block", marginBottom: 6 }}>
                Policy
              </Text>
              <Segmented<LifecyclePolicy>
                value={policyTarget.runtime_type === "hermes" ? "always_on" : editPolicy}
                onChange={(val) => setEditPolicy(val)}
                options={renderPolicyOptions(policyTarget.runtime_type)}
                data-testid="eap-edit-policy-select"
              />
            </div>

            {policyTarget.runtime_type !== "hermes" && editPolicy !== "always_on" ? (
              <div>
                <Text strong css={{ display: "block", marginBottom: 6 }}>
                  Idle Timeout (seconds)
                </Text>
                <InputNumber
                  min={30}
                  max={86400}
                  value={editIdleSeconds}
                  onChange={(val) => setEditIdleSeconds(val ?? 1800)}
                  css={{ width: "100%" }}
                  data-testid="eap-edit-idle-input"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Drawer
        open={detailTarget !== null}
        title={detailTarget ? `Instance Details: ${detailTarget.actor_name}` : "Instance Details"}
        size="large"
        onClose={() => setDetailTarget(null)}
        data-testid="eap-instance-detail-drawer"
      >
        {detailTarget ? (
          <div
            css={css`
              display: grid;
              gap: ${theme.space(4)};
            `}
          >
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Instance ID">{detailTarget.id}</Descriptions.Item>
              <Descriptions.Item label="Tenant / Principal">
                {detailTarget.tenant_id} / {detailTarget.principal_id}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={statusTagColor(detailTarget.status)}>{detailTarget.status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Image Digest">
                <Text css={{ fontFamily: theme.font.mono }}>
                  {detailTarget.image_digest || "—"}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Data PVC">
                <Text css={{ fontFamily: theme.font.mono }}>{detailTarget.data_volume_claim}</Text>
              </Descriptions.Item>
              {detailTarget.workspace_claim ? (
                <Descriptions.Item label="Workspace Claim">
                  <Text css={{ fontFamily: theme.font.mono }}>{detailTarget.workspace_claim}</Text>
                </Descriptions.Item>
              ) : null}
              {detailTarget.connection?.web_url ? (
                <Descriptions.Item label="Web URL">
                  <Space size={6}>
                    <Text css={{ fontFamily: theme.font.mono }}>
                      {detailTarget.connection.web_url}
                    </Text>
                    <Button
                      size="small"
                      icon={<Copy size={12} />}
                      onClick={() =>
                        void copyText(detailTarget.connection?.web_url ?? "").then(() =>
                          toast.success("Copied Web URL"),
                        )
                      }
                    >
                      Copy
                    </Button>
                  </Space>
                </Descriptions.Item>
              ) : null}
              {detailTarget.connection?.a2a_url ? (
                <Descriptions.Item label="A2A URL">
                  <Text css={{ fontFamily: theme.font.mono }}>
                    {detailTarget.connection.a2a_url}
                  </Text>
                </Descriptions.Item>
              ) : null}
              {detailTarget.connection?.external_ref ? (
                <Descriptions.Item label="External Ref">
                  <Text css={{ fontFamily: theme.font.mono }}>
                    {detailTarget.connection.external_ref}
                  </Text>
                </Descriptions.Item>
              ) : null}
            </Descriptions>

            <Card size="small" title="Attached Workspace Bindings">
              {(detailTarget.bindings ?? []).length === 0 ? (
                <Text css={{ color: theme.color.textMuted }}>
                  No workspace bindings attached to this runtime instance.
                </Text>
              ) : (
                <Space size={6} wrap>
                  {(detailTarget.bindings ?? []).map((b) => (
                    <Tag key={b.id} color="processing">
                      {b.mount_path} ({b.access_mode} · {b.branch})
                    </Tag>
                  ))}
                </Space>
              )}
            </Card>
          </div>
        ) : null}
      </Drawer>
    </PageFrame>
  );
}
