// The scripted model (GTM_AGENTS_MOCK_MODEL=1) calls the tool named in a "/tool" message.
export const toolMessage = (name: string, input: unknown = {}) => `/tool ${name} ${JSON.stringify(input)}`;

export const field = (value: unknown, key: string): unknown =>
  value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
