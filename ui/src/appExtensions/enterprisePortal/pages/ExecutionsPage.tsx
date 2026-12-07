import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Input,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import type { TableColumnsType } from "antd";
import { css, useTheme } from "@emotion/react";
import { Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { PageFrame } from "@/components/Structure/PageFrame";
import { StatTile } from "@/components/dashboard/StatTile";
import { ingestUsage } from "../api/client";
import {
  useEapAudit,
  useEapExecutions,
  useEapInstances,
  useEapQuotaLedger,
} from "../api/hooks";
import type { AuditRecord, ExecutionRecord, PortalScope, QuotaLedgerEntry } from "../api/types";
import { PortalRoleSwitch } from "../components/PortalRoleSwitch";
import { usePortalContext } from "../portalContext";

const { Text } = Typography;

const USAGE_RUNTIME_OPTIONS = [
  { label: "claude", value: "claude" },
  { label: "codex", value: "codex" },
  { label: "dsh-byo", value: "dsh-byo" },
  { label: "hermes", value: "hermes" },
];

function formatCostUsd(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(4)}`;
}

export function ExecutionsPage() {
  const theme = useTheme();
  const { isAdmin, roleView } = usePortalContext();
  const scope: PortalScope | undefined = isAdmin && roleView === "admin" ? "tenant" : undefined;
  const [auditFilterDraft, setAuditFilterDraft] = useState("");
  const [auditEventFilter, setAuditEventFilter] = useState("");

  const executionsQuery = useEapExecutions(true, scope);
  const ledgerQuery = useEapQuotaLedger();
  const auditQuery = useEapAudit(auditEventFilter, 50);
  const instancesQuery = useEapInstances(undefined, true, scope);

  const [usageOpen, setUsageOpen] = useState(false);
  const [usageRuntime, setUsageRuntime] = useState("claude");
  const [usageInstanceId, setUsageInstanceId] = useState<string | undefined>(undefined);
  const [usageKind, setUsageKind] = useState("chat_turn");
  const [usageModel, setUsageModel] = useState("");
  const [usageProvider, setUsageProvider] = useState("");
  const [usageInputTokens, setUsageInputTokens] = useState(1200);
  const [usageOutputTokens, setUsageOutputTokens] = useState(350);
  const [usageCostMicroUsd, setUsageCostMicroUsd] = useState(4500);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [usageSubmitting, setUsageSubmitting] = useState(false);

  const quota = ledgerQuery.data?.quota;

  function openUsageModal() {
    setUsageError(null);
    setUsageOpen(true);
  }

  async function handleUsageSubmit() {
    if (usageInputTokens + usageOutputTokens + usageCostMicroUsd <= 0) {
      setUsageError("At least one of input_tokens, output_tokens, or cost_micro_usd must be > 0.");
      return;
    }
    setUsageSubmitting(true);
    setUsageError(null);
    try {
      await ingestUsage({
        runtime_type: usageRuntime,
        runtime_instance_id: usageInstanceId || null,
        kind: usageKind.trim() || "chat_turn",
        model: usageModel.trim() || undefined,
        provider: usageProvider.trim() || undefined,
        input_tokens: usageInputTokens,
        output_tokens: usageOutputTokens,
        cost_micro_usd: usageCostMicroUsd,
      });
      toast.success("Usage ingested into ledger");
      setUsageOpen(false);
      await Promise.all([
        executionsQuery.mutate(),
        ledgerQuery.mutate(),
        auditQuery.mutate(),
      ]);
    } catch (err) {
      setUsageError(err instanceof Error ? err.message : "Failed to ingest usage");
    } finally {
      setUsageSubmitting(false);
    }
  }

  const executionColumns: TableColumnsType<ExecutionRecord> = [
    {
      title: "Runtime",
      dataIndex: "runtime_type",
      key: "runtime_type",
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: "Kind",
      dataIndex: "kind",
      key: "kind",
      render: (value: string) => <Text code>{value}</Text>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (value: string) => (
        <Tag color={value === "SUCCEEDED" ? "success" : value === "FAILED" ? "error" : "processing"}>
          {value}
        </Tag>
      ),
    },
    {
      title: "Tokens (In / Out)",
      key: "tokens",
      render: (_value, record) => (
        <Text css={{ fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums" }}>
          {record.input_tokens.toLocaleString()} / {record.output_tokens.toLocaleString()}
        </Text>
      ),
    },
    {
      title: "Cost",
      dataIndex: "cost_micro_usd",
      key: "cost_micro_usd",
      render: (value: number) => (
        <Text css={{ fontFamily: theme.font.mono }}>{formatCostUsd(value)}</Text>
      ),
    },
    {
      title: "Updated",
      dataIndex: "updated_at",
      key: "updated_at",
      render: (value: string) => (
        <Text css={{ color: theme.color.textMuted, fontFamily: theme.font.mono }}>
          {value ? value.slice(0, 19).replace("T", " ") : "—"}
        </Text>
      ),
    },
  ];

  const ledgerColumns: TableColumnsType<QuotaLedgerEntry> = [
    {
      title: "Resource",
      dataIndex: "resource_type",
      key: "resource_type",
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: "Delta",
      dataIndex: "delta",
      key: "delta",
      render: (delta: number) => (
        <Tag color={delta < 0 ? "error" : "success"}>
          {delta > 0 ? `+${delta}` : String(delta)}
        </Tag>
      ),
    },
    {
      title: "Reference",
      dataIndex: "reference_id",
      key: "reference_id",
      render: (value?: string) => (
        <Text css={{ fontFamily: theme.font.mono }}>{value || "—"}</Text>
      ),
    },
    {
      title: "Principal",
      dataIndex: "principal_id",
      key: "principal_id",
    },
    {
      title: "Recorded",
      dataIndex: "recorded_at",
      key: "recorded_at",
      render: (value: string) => (
        <Text css={{ color: theme.color.textMuted, fontFamily: theme.font.mono }}>
          {value ? value.slice(0, 19).replace("T", " ") : "—"}
        </Text>
      ),
    },
  ];

  const auditColumns: TableColumnsType<AuditRecord> = [
    {
      title: "Event Type",
      dataIndex: "event_type",
      key: "event_type",
      render: (value: string) => <Tag color="processing">{value}</Tag>,
    },
    {
      title: "Principal",
      dataIndex: "principal_id",
      key: "principal_id",
    },
    {
      title: "Resource",
      dataIndex: "resource_id",
      key: "resource_id",
      render: (value: string) => <Text css={{ fontFamily: theme.font.mono }}>{value}</Text>,
    },
    {
      title: "Timestamp",
      dataIndex: "created_at",
      key: "created_at",
      render: (value: string) => (
        <Text css={{ color: theme.color.textMuted, fontFamily: theme.font.mono }}>
          {value ? value.slice(0, 19).replace("T", " ") : "—"}
        </Text>
      ),
    },
  ];

  return (
    <PageFrame
      title="Executions, Quotas & Audit"
      description="Track metered agent executions, ingest token/cost usage, inspect Always-On quota ledger entries, and query audit events."
      actions={
        <Space size={8} wrap>
          <Button
            type="primary"
            icon={<Plus size={14} />}
            onClick={openUsageModal}
            data-testid="eap-record-usage-btn"
          >
            Record Usage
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
        data-testid="eap-admin-executions-page"
      >
        {executionsQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load executions"
            description={executionsQuery.error.message}
            action={
              <Button size="small" onClick={() => void executionsQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-executions-error"
          />
        ) : null}

        {ledgerQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load quota ledger"
            description={ledgerQuery.error.message}
            action={
              <Button size="small" onClick={() => void ledgerQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-quotas-error"
          />
        ) : null}

        {auditQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load audit trail"
            description={auditQuery.error.message}
            action={
              <Button size="small" onClick={() => void auditQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-audit-error"
          />
        ) : null}

        <div
          css={css`
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: ${theme.space(4)};
          `}
        >
          <StatTile
            label="Always-On Active / Max"
            value={
              quota
                ? `${quota.active_always_on} / ${quota.max_always_on_instances}`
                : undefined
            }
            isLoading={ledgerQuery.isLoading}
            hint="Tenant Always-On quota slots"
            testId="eap-exec-quota-slots"
          />
          <StatTile
            label="Ledger Balance"
            value={quota ? String(quota.always_on_ledger_balance) : undefined}
            isLoading={ledgerQuery.isLoading}
            hint="Remaining Always-On reservation credits"
            testId="eap-exec-ledger-balance"
          />
          <StatTile
            label="Total Spend (USD)"
            value={quota ? formatCostUsd(quota.total_cost_micro_usd) : undefined}
            isLoading={ledgerQuery.isLoading}
            hint="Cumulative usage ledger total"
            testId="eap-exec-total-cost"
          />
          <StatTile
            label="Tokens (In / Out)"
            value={
              quota
                ? `${quota.total_input_tokens.toLocaleString()} / ${quota.total_output_tokens.toLocaleString()}`
                : undefined
            }
            isLoading={ledgerQuery.isLoading}
            hint="Aggregated across metered runs"
            testId="eap-exec-tokens"
          />
        </div>

        <Card size="small">
          <Tabs
            defaultActiveKey="executions"
            items={[
              {
                key: "executions",
                label: `Executions (${(executionsQuery.data ?? []).length})`,
                children: (
                  <Table<ExecutionRecord>
                    rowKey="id"
                    size="small"
                    columns={executionColumns}
                    dataSource={executionsQuery.data ?? []}
                    loading={executionsQuery.isLoading}
                    pagination={{ pageSize: 10, hideOnSinglePage: true }}
                    data-testid="eap-executions-table"
                  />
                ),
              },
              {
                key: "ledger",
                label: `Quota Ledger (${(ledgerQuery.data?.entries ?? []).length})`,
                children: (
                  <Table<QuotaLedgerEntry>
                    rowKey="id"
                    size="small"
                    columns={ledgerColumns}
                    dataSource={ledgerQuery.data?.entries ?? []}
                    loading={ledgerQuery.isLoading}
                    pagination={{ pageSize: 10, hideOnSinglePage: true }}
                    data-testid="eap-ledger-table"
                  />
                ),
              },
              {
                key: "audit",
                label: `Audit Trail (${(auditQuery.data ?? []).length})`,
                children: (
                  <div
                    css={css`
                      display: grid;
                      gap: ${theme.space(3)};
                    `}
                  >
                    <Space size={8} wrap>
                      <Input
                        placeholder="Filter event_type (e.g. instance.woken)"
                        value={auditFilterDraft}
                        onChange={(e) => setAuditFilterDraft(e.target.value)}
                        onPressEnter={() => setAuditEventFilter(auditFilterDraft.trim())}
                        css={{ width: 280 }}
                        data-testid="eap-audit-filter-input"
                      />
                      <Button
                        type="primary"
                        onClick={() => setAuditEventFilter(auditFilterDraft.trim())}
                        data-testid="eap-audit-filter-apply"
                      >
                        Apply Filter
                      </Button>
                      <Button
                        icon={<RefreshCw size={14} />}
                        onClick={() => {
                          setAuditFilterDraft("");
                          setAuditEventFilter("");
                          void auditQuery.mutate();
                        }}
                      >
                        Reset
                      </Button>
                    </Space>
                    <Table<AuditRecord>
                      rowKey="id"
                      size="small"
                      columns={auditColumns}
                      dataSource={auditQuery.data ?? []}
                      loading={auditQuery.isLoading}
                      pagination={{ pageSize: 10, hideOnSinglePage: true }}
                      data-testid="eap-audit-table"
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>

      <Modal
        open={usageOpen}
        title="Record Metered Usage"
        onCancel={() => setUsageOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setUsageOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={usageSubmitting}
            onClick={() => void handleUsageSubmit()}
            data-testid="eap-usage-submit-btn"
          >
            Ingest Usage
          </Button>,
        ]}
        data-testid="eap-record-usage-modal"
      >
        <div
          css={css`
            display: grid;
            gap: ${theme.space(3)};
          `}
        >
          {usageError ? (
            <Alert
              type="error"
              showIcon
              title={usageError}
              data-testid="eap-usage-validation-error"
            />
          ) : null}

          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Runtime Type
            </Text>
            <Segmented
              value={usageRuntime}
              onChange={(val) => setUsageRuntime(String(val))}
              options={USAGE_RUNTIME_OPTIONS}
              data-testid="eap-usage-runtime-select"
            />
          </div>

          <div>
            <Text strong css={{ display: "block", marginBottom: 4 }}>
              Runtime Instance (optional)
            </Text>
            <Select
              allowClear
              placeholder="Associate with runtime instance"
              value={usageInstanceId}
              onChange={(val) => setUsageInstanceId(val)}
              options={(instancesQuery.data ?? []).map((inst) => ({
                label: `${inst.actor_name} (${inst.runtime_type})`,
                value: inst.id,
              }))}
              css={{ width: "100%" }}
            />
          </div>

          <div
            css={css`
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
              gap: ${theme.space(3)};
            `}
          >
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Kind
              </Text>
              <Input value={usageKind} onChange={(e) => setUsageKind(e.target.value)} />
            </div>
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Model (optional)
              </Text>
              <Input
                placeholder="e.g. deepseek-chat"
                value={usageModel}
                onChange={(e) => setUsageModel(e.target.value)}
              />
            </div>
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Provider (optional)
              </Text>
              <Input
                placeholder="e.g. deepseek"
                value={usageProvider}
                onChange={(e) => setUsageProvider(e.target.value)}
              />
            </div>
          </div>

          <div
            css={css`
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: ${theme.space(3)};
            `}
          >
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Input Tokens
              </Text>
              <InputNumber
                min={0}
                value={usageInputTokens}
                onChange={(v) => setUsageInputTokens(v ?? 0)}
                css={{ width: "100%" }}
                data-testid="eap-usage-input-tokens"
              />
            </div>
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Output Tokens
              </Text>
              <InputNumber
                min={0}
                value={usageOutputTokens}
                onChange={(v) => setUsageOutputTokens(v ?? 0)}
                css={{ width: "100%" }}
                data-testid="eap-usage-output-tokens"
              />
            </div>
            <div>
              <Text strong css={{ display: "block", marginBottom: 4 }}>
                Cost (micro-USD)
              </Text>
              <InputNumber
                min={0}
                value={usageCostMicroUsd}
                onChange={(v) => setUsageCostMicroUsd(v ?? 0)}
                css={{ width: "100%" }}
                data-testid="eap-usage-cost"
              />
            </div>
          </div>
        </div>
      </Modal>
    </PageFrame>
  );
}
