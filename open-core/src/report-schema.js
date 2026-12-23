import { readFileSync } from 'node:fs';

const REPORT_SCHEMA = JSON.parse(
  readFileSync(new URL('../schema/report.schema.json', import.meta.url), 'utf8'),
);

export function reportSchema() {
  return REPORT_SCHEMA;
}
