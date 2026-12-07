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

const LOGIN_PATH_RE = /\/login\/?$/i;

/**
 * Reports whether the browser is currently on the host `/login` route
 * (with optional `BASE_PATH` prefix or trailing slash).
 */
export function isLoginRoute(
  pathname: string = typeof window === "undefined" ? "" : window.location.pathname,
): boolean {
  return LOGIN_PATH_RE.test(pathname);
}
