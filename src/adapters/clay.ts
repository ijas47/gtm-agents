import { notConfigured, safeJson, type AdapterResult, type FetchLike } from "./types.js";

// Clay has no general read API. The dependable way in is a table whose source
// is "Webhook": POST rows to its URL, let Clay's own enrichments and waterfalls
// run in the table, then export or push results onward from there.

export class ClayClient {
  readonly source = "clay";
  private url?: string;
  private token?: string;
  private fetchImpl: FetchLike;

  constructor(opts: { webhookUrl?: string; token?: string; fetch?: FetchLike } = {}) {
    this.url = opts.webhookUrl ?? process.env.CLAY_WEBHOOK_URL ?? undefined;
    this.token = opts.token ?? process.env.CLAY_WEBHOOK_TOKEN ?? undefined;
    this.fetchImpl = opts.fetch ?? ((u, i) => fetch(u, i));
  }

  get configured() {
    return Boolean(this.url);
  }

  async pushRows(rows: Record<string, unknown>[], opts: { delayMs?: number } = {}): Promise<AdapterResult<{ sent: number; failed: number; errors: string[] }>> {
    if (!this.url) return notConfigured(this.source, "CLAY_WEBHOOK_URL");
    let sent = 0;
    const errors: string[] = [];
    for (const row of rows) {
      try {
        const res = await this.fetchImpl(this.url, {
          method: "POST",
          headers: { "content-type": "application/json", ...(this.token ? { "x-clay-webhook-auth": this.token } : {}) },
          body: JSON.stringify(row),
        });
        if (res.ok) sent++;
        else errors.push(`${res.status}: ${JSON.stringify(await safeJson(res)).slice(0, 200)}`);
      } catch (e) {
        errors.push(String(e));
      }
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    }
    return { ok: true, source: this.source, data: { sent, failed: rows.length - sent, errors: errors.slice(0, 10) } };
  }
}
