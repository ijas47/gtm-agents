// Every adapter returns one of these instead of throwing, so a workflow can
// carry on with whatever sources are configured and say which ones were skipped.

export type AdapterResult<T> =
  | { ok: true; source: string; data: T; costUsd?: number; meta?: Record<string, unknown> }
  | { ok: false; source: string; reason: "not_configured" | "http_error" | "budget" | "bad_input" | "network"; detail: string; status?: number };

export interface CompanyProfile {
  name?: string;
  domain?: string;
  description?: string;
  industry?: string;
  employees?: string | number;
  location?: string;
  linkedin_url?: string;
  founded?: number;
}

export interface Person {
  full_name?: string;
  first_name?: string;
  last_name?: string;
  title?: string;
  company?: string;
  company_domain?: string;
  linkedin_url?: string;
  location?: string;
  email?: string;
  email_verified?: boolean;
  source: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function notConfigured(source: string, envVar: string): AdapterResult<never> {
  return { ok: false, source, reason: "not_configured", detail: `${envVar} is not set. Add it to .env to use ${source}.` };
}

export async function safeJson(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 2000) };
  }
}
