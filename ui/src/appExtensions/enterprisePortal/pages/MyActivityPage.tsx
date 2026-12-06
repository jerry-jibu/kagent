import { Alert, Button, Card, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { css, useTheme } from "@emotion/react";
import { PageFrame } from "@/components/Structure/PageFrame";
import { StatTile } from "@/components/dashboard/StatTile";
import { useEapExecutions, useEapOverview } from "../api/hooks";
import type { ExecutionRecord } from "../api/types";

const { Text } = Typography;

function formatCostUsd(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(4)}`;
}

export function MyActivityPage() {
  const theme = useTheme();
  const overviewQuery = useEapOverview();
  const executionsQuery = useEapExecutions();

  const columns: TableColumnsType<ExecutionRecord> = [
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
      title: "Input / Output Tokens",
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
        <Text css={{ fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums" }}>
          {formatCostUsd(value)}
        </Text>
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

  const quota = overviewQuery.data?.quota;

  return (
    <PageFrame
      title="My Sessions & Quota"
      description="Personal Always-On quota headroom and aggregated token usage across Hermes, kagent Web Chat, and Local CLI."
    >
      <div
        css={css`
          display: grid;
          gap: ${theme.space(5)};
        `}
        data-testid="eap-my-activity-page"
      >
        {overviewQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load personal quota summary"
            description={overviewQuery.error.message}
            action={
              <Button size="small" onClick={() => void overviewQuery.mutate()}>
                Retry
              </Button>
            }
          />
        ) : null}

        {executionsQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load recent executions"
            description={executionsQuery.error.message}
            action={
              <Button size="small" onClick={() => void executionsQuery.mutate()}>
                Retry
              </Button>
            }
          />
        ) : null}

        <div
          css={css`
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
            gap: ${theme.space(4)};
          `}
        >
          <StatTile
            label="Always-On Quota"
            value={
              quota
                ? `${quota.active_always_on} / ${quota.max_always_on_instances}`
                : undefined
            }
            isLoading={overviewQuery.isLoading}
            hint="Active Always-On assistants within tenant quota"
            testId="eap-my-quota-tile"
          />
          <StatTile
            label="Aggregated Spend"
            value={quota ? formatCostUsd(quota.total_cost_micro_usd) : undefined}
            isLoading={overviewQuery.isLoading}
            hint={
              quota
                ? `${quota.total_input_tokens.toLocaleString()} in / ${quota.total_output_tokens.toLocaleString()} out tokens`
                : "Token ledger summary"
            }
            testId="eap-my-cost-tile"
          />
        </div>

        <Card size="small" title="Recent Executions & Usage">
          <Table<ExecutionRecord>
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={executionsQuery.data ?? []}
            loading={executionsQuery.isLoading}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
          />
        </Card>
      </div>
    </PageFrame>
  );
}
