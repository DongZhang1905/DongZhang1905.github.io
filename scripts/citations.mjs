export async function fetchWorks(papers, fetcher = fetch) {
  const dois = papers.filter(p => p.arxiv).map(p => "10.48550/arxiv." + p.arxiv);
  if (new Set(dois).size !== dois.length) throw new Error("Duplicate arXiv ID");
  const works = [];
  for (const doi of dois) {
    const url = new URL("https://api.openalex.org/works/doi:" + doi);
    url.searchParams.set("select", "id,doi,cited_by_count,counts_by_year,referenced_works");
    const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
    if (response.status === 404) continue; // New preprint awaiting indexing
    if (!response.ok) throw new Error(`OpenAlex returned HTTP ${response.status} for ${doi}`);
    const work = await response.json();
    if (work.doi?.toLowerCase() !== "https://doi.org/" + doi || works.some(w => w.id === work.id)) {
      throw new Error(`Unexpected OpenAlex record for ${doi}`);
    }
    works.push(work);
  }
  return works;
}

export function summarizeCitations(papers, works, updated) {
  if (!works.length) throw new Error("No OpenAlex records found");
  const annual = new Map();
  // Reference [74] of arXiv:2612.24697v1 cites arXiv:2612.20896.
  const source = works.find(w => w.doi === "https://doi.org/10.48550/arxiv.2612.24697");
  const target = works.find(w => w.doi === "https://doi.org/10.48550/arxiv.2612.20896");
  const supplement = target && (target.cited_by_count === 0 || !source?.referenced_works?.includes(target.id));
  const counts = works.map(work => work.cited_by_count + (supplement && work === target ? 1 : 0)).sort((a, b) => b - a);
  for (const work of works) {
    let total = 0;
    for (const { year, cited_by_count: count } of work.counts_by_year) {
      if (!Number.isInteger(year) || !Number.isInteger(count) || count < 0) {
        throw new Error(`Invalid annual citation data for ${work.id}`);
      }
      annual.set(year, (annual.get(year) ?? 0) + count);
      total += count;
    }
    if (total !== work.cited_by_count) throw new Error(`Inconsistent annual counts for ${work.id}`);
  }
  if (supplement) annual.set(2026, (annual.get(2026) ?? 0) + 1);
  const firstYear = Math.min(...papers.map(p => Number(p.date.slice(0, 4))), ...annual.keys());
  const lastYear = Math.max(Number(updated.slice(0, 4)), ...annual.keys());
  return {
    updated,
    indexed: works.length,
    supplementalCitations: supplement ? 1 : 0,
    citations: counts.reduce((total, count) => total + count, 0),
    hIndex: counts.filter((count, index) => count >= index + 1).length,
    years: Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
      const year = firstYear + index;
      return { year, citations: annual.get(year) ?? 0 };
    }),
  };
}
