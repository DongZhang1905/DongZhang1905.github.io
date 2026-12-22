const fields = "id,doi,cited_by_count,counts_by_year,referenced_works";
const normalize = value => value?.toLowerCase().replace(/\s+/g, " ").trim();

export async function fetchWorks(papers, fetcher = fetch) {
  const dois = papers.filter(p => p.arxiv).map(p => "10.48550/arxiv." + p.arxiv);
  if (new Set(dois).size !== dois.length) throw new Error("Duplicate arXiv ID");
  const works = [];
  for (const doi of dois) {
    const url = new URL("https://api.openalex.org/works/doi:" + doi);
    url.searchParams.set("select", fields);
    const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
    if (response.status === 404) continue; // New preprint awaiting indexing
    if (!response.ok) throw new Error(`OpenAlex returned HTTP ${response.status} for ${doi}`);
    const work = await response.json();
    if (work.doi?.toLowerCase() !== "https://doi.org/" + doi || works.some(w => w.id === work.id)) {
      throw new Error(`Unexpected OpenAlex record for ${doi}`);
    }
    works.push(work);
  }
  // Hexagon identifiers are not arXiv IDs. Match the title and byline until a DOI is available.
  for (const paper of papers.filter(p => p.hexagon && !p.arxiv)) {
    const url = new URL("https://api.openalex.org/works");
    url.searchParams.set("filter", "title.search:" + paper.title);
    url.searchParams.set("select", fields + ",title,authorships");
    const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`OpenAlex returned HTTP ${response.status} for Hexagon ${paper.hexagon}`);
    const { results } = await response.json();
    const matches = results.filter(w => normalize(w.title) === normalize(paper.title)
      && normalize(w.authorships.map(a => a.raw_author_name || a.author.display_name).join(", ")) === normalize(paper.authors));
    if (!matches.length) continue;
    if (matches.length > 1 || works.some(w => w.id === matches[0].id)) {
      throw new Error(`Ambiguous OpenAlex record for Hexagon ${paper.hexagon}`);
    }
    works.push({ ...matches[0], hexagon: paper.hexagon });
  }
  return works;
}

export function summarizeCitations(papers, works, updated) {
  if (!works.length) throw new Error("No OpenAlex records found");
  const annual = new Map();
  const credits = new Map();
  for (const work of works) {
    let total = 0;
    for (const { year, cited_by_count: count } of work.counts_by_year) {
      if (!Number.isInteger(year) || !Number.isInteger(count) || count < 0) {
        throw new Error(`Invalid annual citation data for ${work.id}`);
      }
      annual.set(year, (annual.get(year) ?? 0) + count);
      credits.set(`${work.id}/${year}`, count);
      total += count;
    }
    if (total !== work.cited_by_count) throw new Error(`Inconsistent annual counts for ${work.id}`);
  }
  const records = new Map(papers.map(p => [p, works.find(w => p.arxiv
    ? w.doi?.toLowerCase() === "https://doi.org/10.48550/arxiv." + p.arxiv
    : p.hexagon && w.hexagon === p.hexagon)]));
  const totals = new Map(papers.map(p => [p, records.get(p)?.cited_by_count ?? 0]));
  const supplementalSources = [];
  // The reference list can update before the cited paper's count. Each reported
  // citation can cover at most one verified reference to that paper in that year.
  const sources = papers.filter(p => p.selfCitations).sort((a, b) => a.date.localeCompare(b.date));
  for (const paper of sources) {
    const year = Number(paper.date.slice(0, 4));
    const source = records.get(paper);
    const { url, references } = paper.selfCitations;
    const missing = [];
    const seen = new Set();
    for (const [number, arxiv] of Object.entries(references)) {
      const target = papers.find(p => p.arxiv === arxiv);
      if (!target || seen.has(arxiv)) throw new Error(`Unknown or duplicate self-citation to ${arxiv}`);
      seen.add(arxiv);
      const id = records.get(target)?.id;
      const key = `${id}/${year}`;
      if (id && source?.referenced_works?.includes(id) && credits.get(key) > 0) {
        credits.set(key, credits.get(key) - 1);
        continue;
      }
      missing.push(number);
      totals.set(target, totals.get(target) + 1);
      annual.set(year, (annual.get(year) ?? 0) + 1);
    }
    if (missing.length) supplementalSources.push({ url, references: missing });
  }
  const counts = [...totals.values()].sort((a, b) => b - a);
  const firstYear = Math.min(...papers.map(p => Number(p.date.slice(0, 4))), ...annual.keys());
  const lastYear = Math.max(Number(updated.slice(0, 4)), ...annual.keys());
  return {
    updated,
    indexed: works.length,
    supplementalCitations: supplementalSources.reduce((n, source) => n + source.references.length, 0),
    supplementalSources,
    citations: counts.reduce((total, count) => total + count, 0),
    hIndex: counts.filter((count, index) => count >= index + 1).length,
    years: Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
      const year = firstYear + index;
      return { year, citations: annual.get(year) ?? 0 };
    }),
  };
}
