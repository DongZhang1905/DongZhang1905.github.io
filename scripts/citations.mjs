const literatureUrl = "https://inspirehep.net/api/literature/";

export async function fetchLiterature(query, fetcher = fetch) {
  const url = new URL(literatureUrl);
  url.search = new URLSearchParams({
    q: query,
    fields: "earliest_date",
    size: "250",
  }).toString();
  const records = [];
  let next = url.href;
  while (next) {
    const response = await fetcher(next, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`INSPIRE returned HTTP ${response.status}`);
    const result = await response.json();
    records.push(...result.hits.hits);
    next = result.links?.next;
  }
  return records;
}

export function summarizeCitations(papers, citingByPaper, updated) {
  const annual = new Map();
  const counts = citingByPaper.map((records) => records.length).sort((a, b) => b - a);
  for (const records of citingByPaper) {
    for (const record of records) {
      const year = Number(record.metadata.earliest_date?.slice(0, 4));
      if (!year) throw new Error(`No citation year for INSPIRE record ${record.id}`);
      annual.set(year, (annual.get(year) ?? 0) + 1);
    }
  }
  const currentYear = Number(updated.slice(0, 4));
  const firstYear = Math.min(currentYear, ...papers.map((paper) => {
    const year = Number(paper.metadata.earliest_date?.slice(0, 4));
    if (!year) throw new Error(`No publication year for INSPIRE record ${paper.id}`);
    return year;
  }), ...annual.keys());
  return {
    updated,
    papers: papers.length,
    citations: counts.reduce((total, count) => total + count, 0),
    hIndex: counts.filter((count, index) => count >= index + 1).length,
    years: Array.from({ length: currentYear - firstYear + 1 }, (_, index) => {
      const year = firstYear + index;
      return { year, citations: annual.get(year) ?? 0 };
    }),
  };
}
