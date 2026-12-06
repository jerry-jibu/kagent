import { useState } from "react";
import { Alert, Button, Card, Tabs, Typography } from "antd";
import { css, useTheme } from "@emotion/react";
import { Copy } from "lucide-react";
import toast from "react-hot-toast";
import { useSearchParams } from "react-router-dom";
import { PageFrame } from "@/components/Structure/PageFrame";
import { copyText } from "@/components/common/copyText";
import { usePortalContext } from "../portalContext";

const { Paragraph, Text } = Typography;

interface SnippetBlock {
  readonly id: string;
  readonly label: string;
  readonly code: string;
}

function SnippetCard({ snippet }: { snippet: SnippetBlock }) {
  const theme = useTheme();

  async function handleCopy() {
    const ok = await copyText(snippet.code);
    if (ok) {
      toast.success(`Copied ${snippet.label}`);
    } else {
      toast.error("Copy unavailable in this browser context");
    }
  }

  return (
    <Card
      size="small"
      title={snippet.label}
      extra={
        <Button
          size="small"
          icon={<Copy size={13} />}
          onClick={() => void handleCopy()}
          data-testid={`eap-copy-${snippet.id}`}
        >
          Copy
        </Button>
      }
      css={{ marginBottom: theme.space(4) }}
    >
      <pre
        data-testid={`eap-snippet-${snippet.id}`}
        css={css`
          margin: 0;
          padding: ${theme.space(3)};
          border-radius: ${theme.radius.sm};
          background: ${theme.color.bg};
          border: 1px solid ${theme.color.border};
          font-family: ${theme.font.mono};
          font-size: 12.5px;
          line-height: 1.55;
          overflow-x: auto;
        `}
      >
        {snippet.code}
      </pre>
    </Card>
  );
}

export function ConnectLocalCliPage() {
  const theme = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const { config, user } = usePortalContext();
  const initialTab = searchParams.get("tool") || "claude";
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  const gw = config.gatewayUrl;
  const principalLabel = user?.email ?? user?.displayName ?? "your-sso-principal";
  const tokenPlaceholder = "<YOUR_PERSONAL_GATEWAY_TOKEN>";

  const claudeSnippets: SnippetBlock[] = [
    {
      id: "claude-env",
      label: "Shell Environment & Corporate MCP Setup (macOS / Linux)",
      code: [
        `export ANTHROPIC_BASE_URL="${gw}/anthropic"`,
        `export ANTHROPIC_AUTH_TOKEN="${tokenPlaceholder}"`,
        `export ANTHROPIC_MODEL="deepseek-anthropic"`,
        "",
        "# Register managed enterprise knowledge base MCP:",
        `claude mcp add --transport http openviking-kb ${gw}/mcp/openviking`,
      ].join("\n"),
    },
    {
      id: "claude-settings",
      label: "Persistent ~/.claude/settings.json",
      code: JSON.stringify(
        {
          env: {
            ANTHROPIC_BASE_URL: `${gw}/anthropic`,
            ANTHROPIC_AUTH_TOKEN: tokenPlaceholder,
          },
          permissions: { defaultMode: "default" },
        },
        null,
        2,
      ),
    },
  ];

  const codexSnippets: SnippetBlock[] = [
    {
      id: "codex-toml",
      label: "Persistent ~/.codex/config.toml",
      code: [
        `model = "deepseek-openai"`,
        `model_provider = "enterprise_gateway"`,
        "",
        `[model_providers.enterprise_gateway]`,
        `name = "Enterprise AgentGateway"`,
        `base_url = "${gw}/openai/v1"`,
        `env_key = "EAP_GATEWAY_TOKEN"`,
        "",
        `[mcp_servers.openviking_kb]`,
        `url = "${gw}/mcp/openviking"`,
      ].join("\n"),
    },
    {
      id: "codex-run",
      label: "Launch Codex CLI against Enterprise AgentGateway",
      code: `export EAP_GATEWAY_TOKEN="${tokenPlaceholder}"\ncodex`,
    },
  ];

  const vscodeSnippets: SnippetBlock[] = [
    {
      id: "vscode-mcp",
      label: "VS Code / Cursor Workspace (.vscode/mcp.json)",
      code: JSON.stringify(
        {
          servers: {
            "openviking-kb": {
              type: "http",
              url: `${gw}/mcp/openviking`,
              headers: { Authorization: `Bearer ${tokenPlaceholder}` },
            },
            "github-enterprise": {
              type: "http",
              url: `${gw}/mcp/github`,
              headers: { Authorization: `Bearer ${tokenPlaceholder}` },
            },
          },
        },
        null,
        2,
      ),
    },
  ];

  const skillsSnippets: SnippetBlock[] = [
    {
      id: "skills-sync",
      label: "Sync Enterprise OCI Skills Locally (ToolHive CLI)",
      code: [
        `# Synchronize pinned skill packs matching cluster Digests:`,
        `thv registry list ${gw}/skills.json`,
        `thv install ghcr.io/company/eap-skills-pack@sha256:8f2e... --target ~/.claude/skills`,
      ].join("\n"),
    },
  ];

  function handleTabChange(nextKey: string) {
    setActiveTab(nextKey);
    setSearchParams({ tool: nextKey }, { replace: true });
  }

  return (
    <PageFrame
      title="Connect Local CLI & IDE"
      description="Point laptop Claude Code, Codex CLI, or IDE extensions at the managed corporate agentgateway without distributing raw vendor API keys."
    >
      <div
        css={{ display: "grid", gap: theme.space(4), width: "100%" }}
        data-testid="eap-connect-local-page"
      >
        <Alert
          type="info"
          showIcon
          title={`Configured Gateway: ${gw}`}
          description={
            <Paragraph css={{ margin: 0 }}>
              Signed in as <Text code>{principalLabel}</Text>. Exchange your corporate SSO session for a personal short-lived token, then paste the matching snippet below. Vendor keys stay sealed inside <Text code>agentgateway</Text>.
            </Paragraph>
          }
        />

        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: "claude",
              label: "Claude Code CLI",
              children: claudeSnippets.map((sn) => <SnippetCard key={sn.id} snippet={sn} />),
            },
            {
              key: "codex",
              label: "Codex CLI",
              children: codexSnippets.map((sn) => <SnippetCard key={sn.id} snippet={sn} />),
            },
            {
              key: "vscode",
              label: "VS Code / Cursor (MCP)",
              children: vscodeSnippets.map((sn) => <SnippetCard key={sn.id} snippet={sn} />),
            },
            {
              key: "skills",
              label: "Enterprise Skills",
              children: skillsSnippets.map((sn) => <SnippetCard key={sn.id} snippet={sn} />),
            },
          ]}
        />
      </div>
    </PageFrame>
  );
}
