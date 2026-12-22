import assert from "node:assert/strict";
import test from "node:test";
import publications from "../app/publications.json" with { type: "json" };
import { fetchWorks, summarizeCitations } from "../scripts/citations.mjs";

const papers = [
  { date: "2023-01-01", arxiv: "2301.00001" },
  { date: "2024-01-01", arxiv: "2401.00002" },
];
const work = (paper, n) => ({
  id: paper.arxiv, doi: "https://doi.org/10.48550/arxiv." + paper.arxiv,
  cited_by_count: n, counts_by_year: [{ year: 2024, cited_by_count: n }],
});

test("sums per-paper citations, computes h-index and includes years with zero citations", () => {
  const works = [work(papers[0], 2), work(papers[1], 1)];
  works[0].counts_by_year.push({ year: 2026, cited_by_count: 1 });
  works[0].cited_by_count++;
  assert.deepEqual(summarizeCitations(papers, works, "2026-12-16"), {
    updated: "2026-12-16", indexed: 2, supplementalCitations: 0, supplementalSources: [], citations: 4, hIndex: 1,
    years: [{ year: 2023, citations: 0 }, { year: 2024, citations: 3 }, { year: 2025, citations: 0 }, { year: 2026, citations: 1 }],
  });
  works[1] = work(papers[1], 2);
  assert.equal(summarizeCitations(papers, works, "2026-12-16").hIndex, 2);
});

test("counts reference 74 once before and after OpenAlex indexes the citation", () => {
  const listed = ["2612.24697", "2612.20896", "2610.28526"].map(arxiv => publications.find(p => p.arxiv === arxiv));
  const [source, target, other] = listed.map((p, i) => ({
    ...work(p, i === 2 ? 7 : 0), counts_by_year: [{ year: 2026, cited_by_count: i === 2 ? 7 : 0 }],
    referenced_works: [],
  }));
  function check(works, supplement) {
    const result = summarizeCitations(listed, works, "2026-12-17");
    assert.equal(result.supplementalCitations, supplement);
    assert.equal(result.citations, 8);
    assert.equal(result.hIndex, 1);
    assert.deepEqual(result.years, [{ year: 2026, citations: 8 }]);
  }
  check([target, other], 1);
  check([source, target, other], 1);
  source.referenced_works.push(target.id);
  check([source, target, other], 1);
  target.cited_by_count = target.counts_by_year[0].cited_by_count = 1;
  check([source, target, other], 0);
});

test("counts Hexagon references 42 and 43 once during partial and complete indexing", async () => {
  const paper = publications.find(p => p.hexagon === "2612.05883v1");
  const regular = "2612.20896", queries = "2612.24697";
  const record = (arxiv, n, refs = []) => ({
    ...work({ arxiv }, n), referenced_works: refs, counts_by_year: [{ year: 2026, cited_by_count: n }],
  });
  const madStree = record("2610.28526", 7);
  const hexagon = {
    id: "W123", doi: null, title: paper.title, authorships: [{ author: { display_name: "Dong Zhang" } }],
    referenced_works: [regular, queries], counts_by_year: [], cited_by_count: 0,
  };
  const lookup = results => fetchWorks([paper], async url => {
    assert.equal(url.pathname, "/works");
    assert.equal(url.searchParams.get("filter"), "title.search:" + paper.title);
    return Response.json({ results });
  });
  assert.deepEqual(await lookup([{ ...hexagon, title: paper.title + " II" }, { ...hexagon, authorships: [] }]), []);
  await assert.rejects(lookup([hexagon, { ...hexagon, id: "W124" }]), /Ambiguous/);
  const indexed = await lookup([hexagon]);
  function check(extra, a, b, missing) {
    const works = [madStree, record(regular, a), record(queries, b, [regular]), ...extra];
    const result = summarizeCitations(publications, works, "2026-12-22");
    assert.equal(result.citations, 10);
    assert.equal(result.hIndex, 2);
    assert.deepEqual(result.years, [{ year: 2026, citations: 10 }]);
    assert.equal(result.supplementalCitations, missing.length);
    assert.deepEqual(result.supplementalSources, missing.length
      ? [{ url: "https://hexagonmath.org/pdf/2612.05883v1#page=46", references: missing }] : []);
  }
  check([], 1, 0, ["42", "43"]);
  check(indexed, 1, 0, ["42", "43"]);
  check(indexed, 2, 0, ["43"]);
  check(indexed, 1, 1, ["42"]);
  check(indexed, 2, 1, []);
});

test("OpenReview entries without an arXiv ID do not generate DOI requests", async () => {
  const urls = [];
  await fetchWorks([{ openreview: "al7TXa807t" }, ...papers], async url => {
    urls.push(url.pathname);
    return new Response(null, { status: 404 });
  });
  assert.deepEqual(urls, papers.map(p => "/works/doi:10.48550/arxiv." + p.arxiv));
});

test("a new preprint can be listed before its DOI is indexed", async () => {
  const works = await fetchWorks(papers, async url => url.pathname.endsWith(papers[0].arxiv)
    ? Response.json(work(papers[0], 7)) : new Response(null, { status: 404 }));
  const result = summarizeCitations(papers, works, "2026-12-16");
  assert.equal(result.indexed, 1);
  assert.equal(result.citations, 7);
});

test("rejects failed requests, duplicate DOIs, mismatches and invalid annual data", async () => {
  await assert.rejects(fetchWorks(papers, async () => new Response(null, { status: 429 })), /HTTP 429/);
  await assert.rejects(fetchWorks([papers[0], papers[0]]), /Duplicate/);
  await assert.rejects(fetchWorks(papers, async () => Response.json(work(papers[1], 1))), /Unexpected/);
  assert.throws(() => summarizeCitations(papers, [], "2026-12-16"), /No OpenAlex/);
  assert.throws(() => summarizeCitations(papers, [{ ...work(papers[0], 1), counts_by_year: [] }], "2026-12-16"), /Inconsistent/);
});
