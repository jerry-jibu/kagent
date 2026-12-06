import { Button, Space } from "antd";
import { css, useTheme } from "@emotion/react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PageFrame } from "@/components/Structure/PageFrame";
import { resolveHermesUrl } from "../config";
import { EAP_PATHS } from "../paths";
import { usePortalContext } from "../portalContext";

/**
 * Optional same-origin iframe container for teams that want Hermes Webapp
 * embedded inside the portal shell instead of launching a full browser tab.
 */
export function HermesEmbeddedPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { config } = usePortalContext();
  const hermesUrl = resolveHermesUrl("/", config.hermesUrl);

  return (
    <PageFrame
      title="My Hermes Assistant (Embedded)"
      description={`Same-origin proxy view loading ${hermesUrl}. Pop out anytime for full-screen workspace.`}
      actions={
        <Space size={8} wrap>
          <Button
            icon={<ArrowLeft size={14} />}
            onClick={() => navigate(EAP_PATHS.myAgents)}
            data-testid="eap-embedded-back"
          >
            Back to My Agents
          </Button>
          <Button
            type="primary"
            icon={<ExternalLink size={14} />}
            href={hermesUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="eap-embedded-popout"
          >
            Open in Full Tab
          </Button>
        </Space>
      }
    >
      <div
        css={css`
          border: 1px solid ${theme.color.border};
          border-radius: ${theme.radius.lg};
          overflow: hidden;
          background: ${theme.color.bgElevated};
        `}
      >
        <iframe
          src={hermesUrl}
          title="Hermes Native Webapp"
          data-testid="eap-hermes-iframe"
          css={css`
            display: block;
            width: 100%;
            height: calc(100vh - 210px);
            min-height: 580px;
            border: 0;
          `}
        />
      </div>
    </PageFrame>
  );
}
