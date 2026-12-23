/**
 * Head line of the portfolio. An older catalogue version is named only when there is one, so a first
 * visit does not raise a question that has no occasion.
 * @param {Array<{state: string, catalog: string}>} rows assessments of the portfolio
 * @param {(key: string, params: object) => string} t
 * @returns {string}
 */
export function portfolioSummary(rows, t) {
  const count = (test) => rows.filter(test).length;
  const outdated = count((row) => row.catalog === 'veraltet');
  const key = outdated ? 'v2.views.pf.summaryOutdated' : 'v2.views.pf.summary';
  return t(rows.length === 1 ? `${key}One` : key, {
    n: rows.length,
    done: count((row) => row.state === 'complete'),
    active: count((row) => row.state === 'active'),
    outdated,
  });
}
