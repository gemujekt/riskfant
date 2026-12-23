/** Honor the reproducible-build epoch; ordinary builds keep their actual time. */
export function buildTimestamp(env = process.env) {
  if (env.SOURCE_DATE_EPOCH === undefined) return new Date().toISOString();
  const raw = env.SOURCE_DATE_EPOCH;
  const seconds = Number(raw);
  const date = new Date(seconds * 1000);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(seconds) || !Number.isFinite(date.getTime())) {
    throw new Error('SOURCE_DATE_EPOCH must be a non-negative integer Unix timestamp within the supported date range');
  }
  return date.toISOString();
}
