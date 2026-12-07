import { Alert, Button, Card, Space, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { css, useTheme } from "@emotion/react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { PageFrame } from "@/components/Structure/PageFrame";
import { StatTile } from "@/components/dashboard/StatTile";
import { buildPath, paths } from "@/router/routes";
import { useEapOverview, useKagentDiscovery } from "../api/hooks";
import type { AgentSummary, CapabilityDeclaration, PortalScope } from "../api/types";
import { PortalRoleSwitch } from "../components/PortalRoleSwitch";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";

const { Text } = Typography;

function formatCostUsd(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(4)}`;
}

function boolTag(supported: boolean) {
  return supported ? <Tag color="success">Supported</Tag> : <Tag>No</Tag>;
}

export function OverviewPage() {
  const theme = useTheme();
  const { workspacesEnabled, webIdeEnabled, isAdmin, roleView } = usePortalContext();
  const scope: PortalScope | undefined = isAdmin && roleView === "admin" ? "tenant" : undefined;
  const overviewQuery = useEapOverview(true, scope);
  const discoveryQuery = useKagentDiscovery();

  const overview = overviewQuery.data;
  const discovery = discoveryQuery.data;

  const capabilityColumns: TableColumnsType<CapabilityDeclaration> = [
    {
      title: "Runtime",
      key: "runtime_type",
      render: (_value, record) => (
        <Space size={6} wrap>
          <Text strong>{record.display_name}</Text>
          <Tag>{record.runtime_type}</Tag>
        </Space>
      ),
    },
    {
      title: "Default Policy",
      dataIndex: "default_lifecycle_policy",
      key: "default_lifecycle_policy",
      render: (value: string) => <Tag color="processing">{value}</Tag>,
    },
    {
      title: "Always-On",
      dataIndex: "always_on_supported",
      key: "always_on_supported",
      render: (value: boolean) => boolTag(value),
    },
    {
      title: "Suspend / Resume",
      dataIndex: "suspend_resume",
      key: "suspend_resume",
      render: (value: boolean) => boolTag(value),
    },
    {
      title: "Native Web",
      dataIndex: "native_web",
      key: "native_web",
      render: (value: boolean) => boolTag(value),
    },
    {
      title: "Desktop Remote",
      dataIndex: "native_desktop_remote",
      key: "native_desktop_remote",
      render: (value: boolean) => boolTag(value),
    },
    {
      title: "MCP Client",
      dataIndex: "mcp_client",
      key: "mcp_client",
      render: (value: boolean) => boolTag(value),
    },
    {
      title: "Workspace Mount",
      dataIndex: "workspace_mount",
      key: "workspace_mount",
      render: (value: boolean) => boolTag(value),
    },
  ];

  const agentColumns: TableColumnsType<AgentSummary> = [
    {
      title: "Agent",
      dataIndex: "name",
      key: "name",
      render: (value: string, record) => (
        <Link to={buildPath(paths.agentNewChat, { namespace: record.namespace, name: value })}>
          {value}
        </Link>
      ),
    },
    {
      title: "Harness",
      dataIndex: "harness",
      key: "harness",
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: "Status",
      key: "ready",
      render: (_value, record) => (
        <Tag color={record.ready ? "success" : "warning"}>{record.status || "Pending"}</Tag>
      ),
    },
    {
      title: "Management",
      dataIndex: "managed_by_eap",
      key: "managed_by_eap",
      render: (managed: boolean) =>
        managed ? <Tag color="cyan">EAP Managed</Tag> : <Tag>Discovered</Tag>,
    },
    {
      title: "Model Config",
      dataIndex: "model_config",
      key: "model_config",
      render: (value?: string) => (
        <Text css={{ fontFamily: theme.font.mono, color: theme.color.textMuted }}>
          {value || "default"}
        </Text>
      ),
    },
  ];

  const statusBreakdown = overview
    ? Object.entries(overview.instances_by_status)
        .map(([status, count]) => `${status}: ${count}`)
        .join(" · ")
    : "Control-plane instances across runtimes";

  return (
    <PageFrame
      title="Platform Overview"
      description="Admin control-plane health, runtime capability matrix, quota balance, and discovered kagent harnesses."
      actions={
        <Space size={8} wrap>
          <Button
            icon={<RefreshCw size={14} />}
            onClick={() => {
              void overviewQuery.mutate();
              void discoveryQuery.mutate();
            }}
            data-testid="eap-overview-refresh"
          >
            Refresh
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
        data-testid="eap-admin-overview-page"
      >
        {overviewQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load platform overview"
            description={overviewQuery.error.message}
            action={
              <Button size="small" onClick={() => void overviewQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-overview-error"
          />
        ) : null}

        {discoveryQuery.error ? (
          <Alert
            type="warning"
            showIcon
            title="Could not refresh kagent harness discovery"
            description={discoveryQuery.error.message}
            action={
              <Button size="small" onClick={() => void discoveryQuery.mutate()}>
                Retry
              </Button>
            }
            data-testid="eap-discovery-error"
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
            label="Runtime Instances"
            value={overview ? String(overview.instances_total) : undefined}
            isLoading={overviewQuery.isLoading}
            hint={statusBreakdown || "No provisioned instances yet"}
            testId="eap-kpi-instances"
          />
          <StatTile
            label="Always-On Quota"
            value={
              overview
                ? `${overview.quota.active_always_on} / ${overview.quota.max_always_on_instances}`
                : undefined
            }
            isLoading={overviewQuery.isLoading}
            hint={
              overview
                ? `Ledger balance: ${overview.quota.always_on_ledger_balance}`
                : "Tenant Always-On concurrency limit"
            }
            testId="eap-kpi-always-on"
          />
          <StatTile
            label="Executions"
            value={overview ? String(overview.executions_total) : undefined}
            isLoading={overviewQuery.isLoading}
            hint={
              overview
                ? `Spend ${formatCostUsd(overview.quota.total_cost_micro_usd)} · ${overview.sessions_total} sessions`
                : "Aggregated runs and metered usage"
            }
            testId="eap-kpi-executions"
          />
          <StatTile
            label="AgentFS Workspaces"
            value={
              !workspacesEnabled
                ? "Disabled (P1)"
                : overview
                  ? String(overview.workspaces_total)
                  : undefined
            }
            isLoading={workspacesEnabled ? overviewQuery.isLoading : false}
            hint={
              workspacesEnabled
                ? "Multi-agent COW / snapshot workspaces"
                : "Enable KAGENT_UI_EXTENSION_ENABLE_WORKSPACES=true to use AgentFS"
            }
            testId="eap-kpi-workspaces"
          />
        </div>

        <Card size="small" title="P1 Extension Feature Gates & Quick Navigation">
          <div
            css={css`
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: space-between;
              gap: ${theme.space(3)};
            `}
          >
            <Space size={8} wrap>
              <Tag color={workspacesEnabled ? "success" : "default"}>
                AgentFS Workspaces: {workspacesEnabled ? "Enabled" : "Disabled (Default P0)"}
              </Tag>
              <Tag color={webIdeEnabled ? "success" : "default"}>
                Web IDE (code-server): {webIdeEnabled ? "Enabled" : "Disabled (Default P0)"}
              </Tag>
              {overview ? <Tag color="processing">Tenant: {overview.tenant_id}</Tag> : null}
            </Space>
            <Space size={8} wrap>
              <Link to={EAP_PATHS.instances}>
                <Button size="small" icon={<ArrowRight size={13} />}>
                  Manage Instances
                </Button>
              </Link>
              <Link to={EAP_PATHS.executions}>
                <Button size="small" icon={<ArrowRight size={13} />}>
                  Executions &amp; Audit
                </Button>
              </Link>
              {workspacesEnabled ? (
                <Link to={EAP_PATHS.workspaces}>
                  <Button size="small" icon={<ArrowRight size={13} />}>
                    AgentFS Workspaces
                  </Button>
                </Link>
              ) : null}
            </Space>
          </div>
        </Card>

        <Card size="small" title="Runtime Capability Matrix" data-testid="eap-capabilities-card">
          <Table<CapabilityDeclaration>
            rowKey="runtime_type"
            size="small"
            columns={capabilityColumns}
            dataSource={overview?.capabilities ?? []}
            loading={overviewQuery.isLoading}
            pagination={false}
            scroll={{ x: true }}
          />
        </Card>

        <Card
          size="small"
          title="kagent Harness & Agent Discovery"
          extra={
            discovery ? (
              <Space size={6} wrap>
                <Tag color={discovery.connected ? "success" : "warning"}>
                  {discovery.connected ? `Connected (${discovery.namespace})` : "Disconnected"}
                </Tag>
                {discovery.harnesses.map((h) => (
                  <Tag key={`${h.namespace}/${h.name}`}>{h.name}</Tag>
                ))}
              </Space>
            ) : null
          }
          data-testid="eap-discovery-card"
        >
          <Table<AgentSummary>
            rowKey={(record) => `${record.namespace}/${record.name}`}
            size="small"
            columns={agentColumns}
            dataSource={discovery?.agents ?? []}
            loading={discoveryQuery.isLoading}
            pagination={{ pageSize: 8, hideOnSinglePage: true }}
          />
        </Card>
      </div>
    </PageFrame>
  );
}
