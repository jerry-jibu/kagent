import { useState } from "react";
import { Alert, Button, Card, Modal, Space, Tag, Typography } from "antd";
import { css, useTheme } from "@emotion/react";
import { Bot, ExternalLink, Monitor, Play, RefreshCw, Terminal } from "lucide-react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { PageFrame } from "@/components/Structure/PageFrame";
import { buildPath, paths } from "@/router/routes";
import {
  EapApiError,
  ensureInstance,
  restartInstance,
  wakeInstance,
} from "../api/client";
import { useEapInstances, useKagentDiscovery } from "../api/hooks";
import type { AgentSummary, InstanceView } from "../api/types";
import { resolveDshUrl, resolveHermesUrl, resolveWebIdeUrl } from "../config";
import { PortalRoleSwitch } from "../components/PortalRoleSwitch";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";

const { Paragraph, Text } = Typography;

function statusTagColor(status: string): string {
  if (status === "READY") return "success";
  if (status === "PROVISIONING" || status === "SUSPENDED") return "warning";
  if (status === "DEGRADED_READONLY" || status === "FAILED") return "error";
  return "default";
}

function localCliTargetForHarness(harness: string): string {
  return harness.toLowerCase().includes("codex") ? "codex" : "claude";
}

export function MyAgentsPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { config, webIdeEnabled } = usePortalContext();
  const instancesQuery = useEapInstances();
  const discoveryQuery = useKagentDiscovery();

  const [busyRuntime, setBusyRuntime] = useState<"hermes" | "dsh-web" | null>(null);
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hermesInstance: InstanceView | undefined = (instancesQuery.data ?? []).find(
    (inst) => inst.runtime_type === "hermes",
  );
  const dshInstance: InstanceView | undefined = (instancesQuery.data ?? []).find(
    (inst) => inst.runtime_type === "dsh-web",
  );
  const degradedInstance = [hermesInstance, dshInstance].find(
    (inst): inst is InstanceView => inst?.status === "DEGRADED_READONLY",
  );
  const hermesDirectUrl = resolveHermesUrl("/", config.hermesUrl);
  const hermesDesktopUrl = resolveHermesUrl("desktop", config.hermesUrl);
  const dshDirectUrl = resolveDshUrl("/", config.dshUrl);
  const discoveredAgents: AgentSummary[] = discoveryQuery.data?.agents ?? [];

  async function handleProvisionRuntime(runtime: "hermes" | "dsh-web") {
    const label = runtime === "hermes" ? "Hermes Always-On assistant" : "DeepSeek Harness Web";
    setBusyRuntime(runtime);
    setActionError(null);
    try {
      await ensureInstance(
        { runtime_type: runtime, lifecycle_policy: "always_on" },
        config.eapBaseUrl,
      );
      await instancesQuery.mutate();
      toast.success(`${label} ensured`);
    } catch (err) {
      const msg = err instanceof EapApiError ? err.message : `Failed to ensure ${label}`;
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyRuntime(null);
    }
  }

  async function handleRestartRuntime(instance: InstanceView, runtime: "hermes" | "dsh-web") {
    const label = runtime === "hermes" ? "Hermes Always-On assistant" : "DeepSeek Harness Web";
    setBusyRuntime(runtime);
    setActionError(null);
    try {
      await restartInstance(instance.id, config.eapBaseUrl);
      await instancesQuery.mutate();
      toast.success(`${label} restarted`);
    } catch (err) {
      const msg = err instanceof EapApiError ? err.message : `Failed to restart ${label}`;
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyRuntime(null);
    }
  }

  async function handleWakeRuntime(instance: InstanceView, runtime: "hermes" | "dsh-web") {
    const label = runtime === "hermes" ? "Hermes Always-On assistant" : "DeepSeek Harness Web";
    setBusyRuntime(runtime);
    setActionError(null);
    try {
      await wakeInstance(instance.id, config.eapBaseUrl);
      await instancesQuery.mutate();
      toast.success(`${label} waking`);
    } catch (err) {
      const msg = err instanceof EapApiError ? err.message : `Failed to wake ${label}`;
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyRuntime(null);
    }
  }

  return (
    <PageFrame
      title="My Agents"
      description="Open your 24/7 personal Hermes assistant or launch cloud coding conversations backed by kagent harnesses."
      actions={
        <Space size={8} wrap>
          <PortalRoleSwitch />
          <Button
            icon={<Terminal size={14} />}
            onClick={() => navigate(EAP_PATHS.connectLocal)}
            data-testid="eap-go-connect-local"
          >
            Connect Local CLI &amp; IDE
          </Button>
        </Space>
      }
    >
      <div
        css={css`
          display: grid;
          gap: ${theme.space(5)};
        `}
        data-testid="eap-my-agents-page"
      >
        {config.mockMode ? (
          <Alert
            type="info"
            showIcon
            data-testid="eap-mock-banner"
            title="Fixture Mode Active (ENABLE_MOCK_UI=true)"
            description="Displaying seeded Enterprise AI Workspace data. Disable mock mode to query the live Control-Plane BFF."
          />
        ) : null}

        {degradedInstance ? (
          <Alert
            type="warning"
            showIcon
            data-testid="eap-quarantine-banner"
            title="Rollback Protection Quarantine Active"
            description={`${degradedInstance.actor_name} is isolated in read-only mode because /data contains a newer watermark without a rollback snapshot.`}
          />
        ) : null}

        {instancesQuery.error ? (
          <Alert
            type="error"
            showIcon
            data-testid="eap-instances-error"
            title="Could not reach Control-Plane BFF (/eap/api/v1/instances)"
            description={instancesQuery.error.message}
            action={
              <Button size="small" onClick={() => void instancesQuery.mutate()}>
                Retry
              </Button>
            }
          />
        ) : null}

        {discoveryQuery.error ? (
          <Alert
            type="error"
            showIcon
            data-testid="eap-discovery-error"
            title="Could not query kagent coding agents (/eap/api/v1/runtimes/kagent/agents)"
            description={discoveryQuery.error.message}
            action={
              <Button size="small" onClick={() => void discoveryQuery.mutate()}>
                Retry
              </Button>
            }
          />
        ) : null}

        {actionError ? (
          <Alert
            type="error"
            showIcon
            closable
            onClose={() => setActionError(null)}
            title="Runtime action failed"
            description={actionError}
          />
        ) : null}

        <Card
          data-testid="eap-hermes-hero-card"
          css={{
            background: theme.color.surfaceCard,
            borderColor: theme.color.border,
          }}
        >
          <div
            css={css`
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: space-between;
              gap: ${theme.space(4)};
            `}
          >
            <div css={{ flex: "1 1 360px" }}>
              <Space size={8} wrap css={{ marginBottom: theme.space(2) }}>
                <Tag color={statusTagColor(hermesInstance?.status ?? "UNPROVISIONED")}>
                  {hermesInstance ? hermesInstance.status : "Not Started"}
                </Tag>
                <Tag color="cyan">Always-On (:9120)</Tag>
                <Tag>Same-Origin Proxy</Tag>
              </Space>

              <Typography.Title level={4} css={{ margin: `0 0 ${theme.space(1)} 0` }}>
                My Hermes Personal Assistant
              </Typography.Title>
              <Paragraph css={{ margin: 0, color: theme.color.textMuted }}>
                Dedicated 24/7 sandbox with persistent memory, files, scheduled reminders, and native Web UI at{" "}
                <Text code>{hermesDirectUrl}</Text>. Opens cleanly without double sidebars.
              </Paragraph>
            </div>

            <Space size={8} wrap>
              <Button
                type="primary"
                icon={<ExternalLink size={14} />}
                href={hermesDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="eap-hermes-open-web"
              >
                Open Hermes Web
              </Button>
              <Button
                onClick={() => navigate(EAP_PATHS.hermesEmbedded)}
                data-testid="eap-hermes-open-embedded"
              >
                Embedded View
              </Button>
              {hermesInstance?.status === "SUSPENDED" ? (
                <Button
                  icon={<Play size={14} />}
                  loading={busyRuntime === "hermes"}
                  onClick={() => void handleWakeRuntime(hermesInstance, "hermes")}
                  data-testid="eap-hermes-wake"
                >
                  Wake
                </Button>
              ) : null}
              {hermesInstance ? (
                <Button
                  icon={<RefreshCw size={14} />}
                  loading={busyRuntime === "hermes"}
                  disabled={hermesInstance.status === "DEGRADED_READONLY"}
                  onClick={() => void handleRestartRuntime(hermesInstance, "hermes")}
                  data-testid="eap-hermes-restart"
                >
                  Restart
                </Button>
              ) : !instancesQuery.error ? (
                <Button
                  icon={<Bot size={14} />}
                  loading={busyRuntime === "hermes"}
                  onClick={() => void handleProvisionRuntime("hermes")}
                  data-testid="eap-hermes-provision"
                >
                  Start Personal Hermes
                </Button>
              ) : null}
              <Button
                icon={<Monitor size={14} />}
                onClick={() => setDesktopModalOpen(true)}
                data-testid="eap-hermes-desktop-btn"
              >
                Desktop (Exp)
              </Button>
            </Space>
          </div>
        </Card>

        <Card
          data-testid="eap-dsh-hero-card"
          css={{
            background: theme.color.surfaceCard,
            borderColor: theme.color.border,
          }}
        >
          <div
            css={css`
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: space-between;
              gap: ${theme.space(4)};
            `}
          >
            <div css={{ flex: "1 1 360px" }}>
              <Space size={8} wrap css={{ marginBottom: theme.space(2) }}>
                <Tag color={statusTagColor(dshInstance?.status ?? "UNPROVISIONED")}>
                  {dshInstance ? dshInstance.status : "Not Started"}
                </Tag>
                <Tag color="geekblue">Always-On (:3080)</Tag>
                <Tag>Same-Origin Proxy</Tag>
              </Space>

              <Typography.Title level={4} css={{ margin: `0 0 ${theme.space(1)} 0` }}>
                My DeepSeek Harness Web
              </Typography.Title>
              <Paragraph css={{ margin: 0, color: theme.color.textMuted }}>
                Dedicated DeepSeek Harness Web UI pre-seeded with enterprise{" "}
                <Text code>deepseek-flash</Text> and proxied at <Text code>{dshDirectUrl}</Text>.
              </Paragraph>
            </div>

            <Space size={8} wrap>
              <Button
                type="primary"
                icon={<ExternalLink size={14} />}
                href={dshDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="eap-dsh-open-web"
              >
                Open DSH Web
              </Button>
              {dshInstance?.status === "SUSPENDED" ? (
                <Button
                  icon={<Play size={14} />}
                  loading={busyRuntime === "dsh-web"}
                  onClick={() => void handleWakeRuntime(dshInstance, "dsh-web")}
                  data-testid="eap-dsh-wake"
                >
                  Wake
                </Button>
              ) : null}
              {dshInstance ? (
                <Button
                  icon={<RefreshCw size={14} />}
                  loading={busyRuntime === "dsh-web"}
                  disabled={dshInstance.status === "DEGRADED_READONLY"}
                  onClick={() => void handleRestartRuntime(dshInstance, "dsh-web")}
                  data-testid="eap-dsh-restart"
                >
                  Restart
                </Button>
              ) : !instancesQuery.error ? (
                <Button
                  icon={<Bot size={14} />}
                  loading={busyRuntime === "dsh-web"}
                  onClick={() => void handleProvisionRuntime("dsh-web")}
                  data-testid="eap-dsh-provision"
                >
                  Start DeepSeek Harness Web
                </Button>
              ) : null}
            </Space>
          </div>
        </Card>

        <div>
          <Typography.Title level={4} css={{ margin: `0 0 ${theme.space(3)} 0` }}>
            Cloud Coding &amp; Chat Agents (kagent Native Web Chat)
          </Typography.Title>

          {discoveredAgents.length === 0 && !discoveryQuery.error ? (
            <Card>
              <Text css={{ color: theme.color.textMuted }}>
                No active coding agents discovered in kagent yet. Start a local CLI workflow via{" "}
                <Link to={EAP_PATHS.connectLocal}>Connect Local CLI &amp; IDE</Link>.
              </Text>
            </Card>
          ) : (
            <div
              css={css`
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
                gap: ${theme.space(4)};
              `}
            >
              {discoveredAgents.map((agent) => {
                const newChatUrl = buildPath(paths.agentNewChat, {
                  namespace: agent.namespace,
                  name: agent.name,
                });
                const cliTarget = localCliTargetForHarness(agent.harness);
                return (
                  <Card
                    key={`${agent.namespace}/${agent.name}`}
                    size="small"
                    data-testid={`eap-agent-card-${agent.name}`}
                    css={{
                      background: theme.color.surfaceCard,
                      borderColor: theme.color.border,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <Space
                        size={8}
                        css={{
                          width: "100%",
                          justifyContent: "space-between",
                          marginBottom: theme.space(2),
                        }}
                      >
                        <Text strong css={{ fontFamily: theme.font.mono }}>
                          {agent.name}
                        </Text>
                        <Tag color={agent.ready ? "success" : "warning"}>
                          {agent.status}
                        </Tag>
                      </Space>
                      <Paragraph css={{ color: theme.color.textMuted, fontSize: 13 }}>
                        Harness: <Text code>{agent.harness}</Text>
                        {agent.model_config ? (
                          <>
                            {" "}
                            · Model: <Text code>{agent.model_config}</Text>
                          </>
                        ) : null}
                      </Paragraph>
                    </div>

                    <Space size={8} wrap>
                      <Link to={newChatUrl}>
                        <Button type="primary" size="small" data-testid={`eap-open-chat-${agent.name}`}>
                          Open Web Chat
                        </Button>
                      </Link>
                      <Button
                        size="small"
                        onClick={() => navigate(`${EAP_PATHS.connectLocal}?tool=${cliTarget}`)}
                        data-testid={`eap-open-cli-${agent.name}`}
                      >
                        Use in Local CLI
                      </Button>
                      {webIdeEnabled ? (
                        <Button
                          size="small"
                          icon={<ExternalLink size={13} />}
                          href={resolveWebIdeUrl(agent.name, config.webIdeUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`eap-open-web-ide-${agent.name}`}
                        >
                          Open Web IDE
                        </Button>
                      ) : null}
                    </Space>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={desktopModalOpen}
        title="Hermes Desktop App (Experimental Pilot)"
        onCancel={() => setDesktopModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setDesktopModalOpen(false)}>
            Close
          </Button>,
        ]}
      >
        <Paragraph>
          Browser Webapp (<Text code>:9120</Text>) is the P0 guaranteed surface. Desktop remote access (
          <Text code>:9119</Text>) operates over the mux proxy at:
        </Paragraph>
        <pre
          css={css`
            padding: ${theme.space(3)};
            border-radius: ${theme.radius.sm};
            background: ${theme.color.bg};
            border: 1px solid ${theme.color.border};
            font-family: ${theme.font.mono};
            font-size: 12px;
            overflow-x: auto;
          `}
        >
          {`HERMES_PROXY_ENDPOINT=${hermesDesktopUrl}`}
        </pre>
      </Modal>
    </PageFrame>
  );
}
