export async function fetchWorks(papers, fetcher = fetch) {
  const dois = papers.map(p => "10.48550/arxiv." + p.arxiv);
  if (new Set(dois).size !== dois.length) throw new Error("Duplicate arXiv ID");
  const works = [];
  for (const doi of dois) {
    const url = new URL("https://api.openalex.org/works/doi:" + doi);
    url.searchParams.set("select", "id,doi,cited_by_count,counts_by_year");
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
  const counts = works.map(work => work.cited_by_count).sort((a, b) => b - a);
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
  const firstYear = Math.min(...papers.map(p => Number(p.date.slice(0, 4))), ...annual.keys());
  const lastYear = Math.max(Number(updated.slice(0, 4)), ...annual.keys());
  return {
    updated,
    indexed: works.length,
    citations: counts.reduce((total, count) => total + count, 0),
    hIndex: counts.filter((count, index) => count >= index + 1).length,
    years: Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
      const year = firstYear + index;
      return { year, citations: annual.get(year) ?? 0 };
    }),
  };
}
