import { eveChannel } from "eve/channels/eve";
import { httpBasic, localDev, placeholderAuth, vercelOidc, type AuthFn } from "eve/channels/auth";

// Optional shared login for scripts and curl: set GTM_AGENT_USER and GTM_AGENT_PASSWORD.
const user = process.env.GTM_AGENT_USER;
const password = process.env.GTM_AGENT_PASSWORD;
const operator: AuthFn<Request>[] = user && password ? [httpBasic({ username: user, password }, { realm: "gtm-agents" })] : [];

export default eveChannel({
  auth: [
    // Lets the eve TUI and your other Vercel deployments reach the deployed agent.
    vercelOidc(),
    // Open on localhost for `eve dev`; ignored in production.
    localDev(),
    ...operator,
    // Rejects every other production request. Before people use the web chat in production,
    // replace this with your app's sign-in (see the README).
    placeholderAuth(),
  ],
});
