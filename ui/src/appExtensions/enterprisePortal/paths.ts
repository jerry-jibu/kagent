/**
 * Route paths contributed by the Enterprise Agent Platform extension.
 * Kept distinct from kagent's core routes so `validateExtensionConfig`
 * accepts every entry cleanly without collisions.
 */
export const EAP_PATHS = {
  myAgents: "/eap/my-agents",
  hermesEmbedded: "/eap/hermes",
  connectLocal: "/eap/connect-local",
  myActivity: "/eap/my-activity",
  overview: "/eap/overview",
  instances: "/eap/instances",
  workspaces: "/eap/workspaces",
  executions: "/eap/executions",
  superagent: "/eap/superagent",
} as const;
