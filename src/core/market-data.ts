import { readFileSync } from "node:fs";
import { parseCsv, parseNumber, type Row } from "./csv.js";

// Turns a public market-data export into account records the scorer can read.
//
// Typical sources: an ads.txt / sellers.json crawl, a tech-install count export,
// a traffic ranking, an app-store chart, a public dataset on Kaggle or a vendor's
// free tier. Each one names its columns differently, so the scoring model
// carries a column map: { our_field: "Their Column Name" }.

export type Account = Record<string, string | number | boolean | undefined> & {
  domain?: string;
  name?: string;
};

export interface ColumnMap {
  [ourField: string]: string;
}

export function mapRow(row: Row, columns?: ColumnMap): Account {
  const out: Account = {};
  if (!columns || Object.keys(columns).length === 0) {
    for (const [k, v] of Object.entries(row)) out[k] = coerce(v);
    return out;
  }
  for (const [ours, theirs] of Object.entries(columns)) {
    if (theirs in row) out[ours] = coerce(row[theirs]);
  }
  return out;
}

function coerce(v: string): string | number | boolean | undefined {
  if (v === undefined) return undefined;
  const t = v.trim();
  if (t === "") return undefined;
  if (/^(true|yes|y)$/i.test(t)) return true;
  if (/^(false|no|n)$/i.test(t)) return false;
  const n = parseNumber(t);
  if (n !== undefined && /^[-$\d.,\s%kmbKMB]+$/.test(t)) return n;
  return t;
}

export function loadAccountsFromCsv(path: string, columns?: ColumnMap): Account[] {
  return parseCsv(readFileSync(path, "utf8")).map((r) => mapRow(r, columns));
}
