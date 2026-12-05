import { slackChannel } from "eve/channels/slack";

// Portable credentials: reads SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET from the environment.
// Point the Slack app's Event Subscriptions and Interactivity URLs at https://<your-deployment>/eve/v1/slack.
// Approvals for paid lookups and writes show up as buttons in the thread.
export default slackChannel();
